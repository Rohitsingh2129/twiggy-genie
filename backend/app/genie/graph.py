from typing import Literal, TypedDict

from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, SystemMessage, ToolMessage
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.runtime import Runtime
from langgraph.types import Command

from app.genie.consent import asks_something_else, names_the_order
from app.genie.language import get_language
from app.genie.memory import Memory, copy_memory, is_preview_waiting, keep_recent
from app.genie.prompt import build_prompt
from app.genie.reply import fix_language, fix_question
from app.genie.rules import (
    close_preview,
    describe_request,
    get_cart_names,
    read_request,
    show_options,
)
from app.genie.state import Outcome, Turn, refuse
from app.genie.tools import (
    MAX_TOOL_CALLS,
    PREVIEW,
    list_llm_tools,
    read_placed,
    run_tool,
    says_enough,
    use_tool,
)
from app.genie.vague import QUESTIONS, is_vague, is_vague_question
from app.genie.wording import (
    REASONS,
    TEXTS,
    add_reason,
    asks_for_preview,
    claims_an_order,
    correct_saved_allergy,
    describe_preview,
    needs_an_answer,
    read_reply,
    remove_markdown,
)


class State(TypedDict, total=False):
    text: str
    messages: list[AnyMessage]
    memory: Memory


async def confirm_order(turn: Turn, memory: Memory, language: str) -> str:
    """Places the order the user said yes to, and returns what to tell them."""
    texts = TEXTS[language]
    if await turn.is_disconnected():
        return texts["nothing_placed"]
    confirmation_id = memory["preview"]["confirmation_id"]
    values = {"confirmation_id": confirmation_id}
    result: dict = {}

    async def place() -> Outcome:
        turn.is_placing = True
        reply = await turn.twiggy.call("place_order", values)
        turn.is_placing = False
        if not reply.ok:
            return refuse(reply.code, reply.message)
        result.update(reply.data)
        return await read_placed(turn, memory, values, reply.data)

    outcome = await run_tool(turn, "place_order", values, place)
    if not outcome.ok:
        return await explain_refusal(turn, memory, outcome.output, language)
    if result["status"] == "placed":
        order = result["order"]
        return texts["placed"].format(restaurant=order["restaurant_name"], eta=order["eta_minutes"])
    preview = result["preview"]
    reasons = ", ".join(REASONS[language][it] for it in preview["extra_reasons"])
    return texts["ask_again"].format(
        question=result["question"], reasons=reasons, total=f"{preview['total']:,}"
    )


async def explain_refusal(turn: Turn, memory: Memory, refusal: dict, language: str) -> str:
    confirmation_id = memory["preview"]["confirmation_id"]
    if refusal["code"] == "preview_used":
        latest = await turn.twiggy.call("track_order", {})
        if latest.ok and latest.data["confirmation_id"] == confirmation_id:
            turn.emit({"type": "order", "order": latest.data, "placed": False})
            for event in close_preview(memory):
                turn.emit(event)
            memory["has_ordered"] = True
            return TEXTS[language]["already_placed"]
    memory["preview"] = None
    code = refusal["code"] if refusal["code"].startswith("preview_") else "preview_void"
    turn.emit({"type": "error", "code": code, "message": refusal["refused"]})
    turn.record.error = code
    return ""


async def check_reply(state: State, runtime: Runtime[Turn]) -> Command[Literal["think", "__end__"]]:
    turn = runtime.context
    memory = copy_memory(state.get("memory"))
    before = keep_recent(state.get("messages") or [])
    messages = [*before, HumanMessage(state["text"])]
    language = get_language(messages)
    reply = read_reply(state["text"])
    preview = memory["preview"]
    shown = turn.shown_preview
    is_match = bool(preview and shown) and all(
        preview[name] == shown[name] for name in ("confirmation_id", "confirmations_received")
    )
    is_waiting = is_match or is_preview_waiting(memory)
    has_other_question = memory["has_other_question"] and not names_the_order(state["text"])
    memory["has_other_question"] = False
    turn.said = [message.text for message in messages if isinstance(message, HumanMessage)]
    turn.last_reply = before[-1].text if before else ""

    if reply == "yes" and is_match and has_other_question:
        answer = TEXTS[language]["which_yes"].format(
            restaurant=preview["restaurant_name"], total=f"{preview['total']:,}"
        )
    elif reply == "yes" and is_match:
        answer = await confirm_order(turn, memory, language)
    elif reply == "yes" and (shown or is_waiting):
        answer = TEXTS[language]["no_preview"]
    elif reply == "no" and is_waiting:
        for event in close_preview(memory):
            turn.emit(event)
        answer = TEXTS[language]["closed"]
    else:
        for event in read_request(turn, memory, state["text"]):
            turn.emit(event)
        if asks_for_preview(state["text"]):
            await use_tool(turn, memory, PREVIEW, {})
        has_context = bool(memory["options"]) or is_waiting
        if not turn.picked and is_vague(state["text"], has_context):
            last = before[-1].text if before else ""
            turn.is_still_vague = is_vague_question(last)
            is_an_answer = last.rstrip().endswith("?")
            if not is_an_answer:
                for event in close_preview(memory):
                    turn.emit(event)
                turn.emit({"type": "clarify", **QUESTIONS[language]})
                messages.append(AIMessage(QUESTIONS[language]["question"]))
                return Command(goto=END, update={"messages": messages, "memory": memory})
        if not turn.preview:
            turn.refused.clear()
            return Command(goto="think", update={"messages": messages, "memory": memory})
        answer = describe_preview(turn.preview, language)

    if answer:
        turn.emit({"type": "text_delta", "text": answer})
    messages.append(AIMessage(answer or "Nothing was ordered, because the preview was not valid."))
    return Command(goto=END, update={"messages": messages, "memory": memory})


async def think(state: State, runtime: Runtime[Turn]) -> Command[Literal["use_tools", "__end__"]]:
    turn, memory = runtime.context, copy_memory(state["memory"])
    is_waiting, language = is_preview_waiting(memory), get_language(state["messages"])
    notes = describe_request(turn, memory)
    prompt = build_prompt(turn.profile, memory, notes, is_waiting, language)
    is_limited = turn.steps >= MAX_TOOL_CALLS
    tools = [] if is_limited else list_llm_tools(turn, is_waiting)
    answer = await turn.models.ask([SystemMessage(prompt), *state["messages"]], tools, turn.record)
    if answer.tool_calls and tools:
        return Command(goto="use_tools", update={"messages": [*state["messages"], answer]})

    text = remove_markdown(answer.text) or TEXTS[language]["no_answer"]
    if claims_an_order(text) and not memory["has_ordered"] and not has_read_order(turn):
        text = TEXTS[language]["nothing_placed"]
    text = fix_language(turn, memory, text, language)
    if not set(memory["allergens"]) <= set(turn.profile.allergens):
        text = correct_saved_allergy(text, language)
    if turn.nothing_found:
        text = add_reason(text, turn.nothing_found, language, has_only_searched(turn))
    if turn.chosen and turn.has_added and turn.chosen["reason"] not in text:
        text += TEXTS[language]["my_pick"].format(reason=turn.chosen["reason"])
    turn.emit({"type": "text_delta", "text": text})
    for event in show_options(turn, memory):
        turn.emit(event)
    note_question(memory, text)
    update = {"messages": [*state["messages"], AIMessage(text)], "memory": memory}
    return Command(goto=END, update=update)


def note_question(memory: Memory, reply: str) -> None:
    """The LLM may ask anything while a preview waits, so the next yes may not be for the order."""
    if is_preview_waiting(memory):
        names = [*get_cart_names(memory).values(), memory["preview"]["restaurant_name"]]
        memory["has_other_question"] = asks_something_else(reply, names)


def has_read_order(turn: Turn) -> bool:
    return any(it["ok"] and it["name"] == "track_order" for it in turn.record.tool_calls)


def has_only_searched(turn: Turn) -> bool:
    """Whether the turn found nothing at all, and nothing else happened in it."""
    calls = turn.record.tool_calls
    only_searches = all(it["ok"] and it["name"] == "search_restaurants" for it in calls)
    return only_searches and not turn.found_dishes and not turn.refused


def order_calls(calls: list[dict]) -> list[dict]:
    """Additions before removals, so that a swap never loses the old dish."""

    def is_removal(call: dict) -> bool:
        return call["name"] == "update_cart_item" and call["args"].get("quantity") == 0

    previews = [call for call in calls if call["name"] == PREVIEW]
    others = [call for call in calls if call["name"] != PREVIEW]
    return [*sorted(others, key=is_removal), *previews]


def ask(turn: Turn, memory: Memory, values: dict, language: str) -> str:
    """Asks the LLM's question. When it is about found dishes, the options are those dishes."""
    question = str(values.get("question") or TEXTS[language]["no_answer"])
    options = [str(option) for option in values.get("options") or []][:4]
    question, options = fix_question(turn, memory, question, options, language)
    events = [] if turn.refused else show_options(turn, memory)
    if events:
        turn.emit({"type": "text_delta", "text": question})
        for event in events:
            turn.emit(event)
    else:
        turn.emit({"type": "clarify", "question": question, "options": options})
    note_question(memory, question)
    return question


async def use_tools(state: State, runtime: Runtime[Turn]) -> Command[Literal["think", "__end__"]]:
    turn, memory = runtime.context, copy_memory(state["memory"])
    messages, language = list(state["messages"]), get_language(state["messages"])
    question, contents = None, {}
    calls = messages[-1].tool_calls
    for call in order_calls(calls):
        if question:
            content = "Skipped, because the user was asked a question."
        elif call["name"] == "ask_user":
            question = ask(turn, memory, call["args"], language)
            content = "Asked. The answer is the user's next message."
        else:
            content = await use_tool(turn, memory, call["name"], call["args"])
        contents[call["id"]] = content
    messages += [
        ToolMessage(contents[call["id"]], tool_call_id=call["id"], name=call["name"])
        for call in calls
    ]
    answer = question
    if not question and says_enough(turn) and not needs_an_answer(state["text"]):
        reason = turn.chosen and turn.chosen["reason"]
        answer = describe_preview(turn.preview, language, reason)
        turn.emit({"type": "text_delta", "text": answer})
    if answer:
        messages.append(AIMessage(answer))
    update = {"messages": messages, "memory": memory}
    return Command(goto=END if answer else "think", update=update)


def build_graph(saver: BaseCheckpointSaver) -> CompiledStateGraph:
    graph = StateGraph(State, context_schema=Turn)
    graph.add_node("check_reply", check_reply)
    graph.add_node("think", think)
    graph.add_node("use_tools", use_tools)
    graph.add_edge(START, "check_reply")
    return graph.compile(checkpointer=saver)
