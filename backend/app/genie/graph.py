from typing import Literal, TypedDict

from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, SystemMessage, ToolMessage
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.runtime import Runtime
from langgraph.types import Command

from app.genie.memory import Memory, copy_memory, is_preview_waiting, keep_recent
from app.genie.prompt import build_prompt
from app.genie.tools import (
    MAX_TOOL_CALLS,
    Outcome,
    Turn,
    close_preview,
    list_llm_tools,
    read_placed,
    refuse,
    remember_allergens,
    run_tool,
    says_enough,
    use_tool,
)
from app.genie.wording import (
    REASONS,
    TEXTS,
    claims_an_order,
    describe_preview,
    find_allergens,
    get_language,
    needs_an_answer,
    read_reply,
    remove_markdown,
)

NO_ANSWER = "Sorry, I couldn't finish that. Could you say it in other words?"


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
    messages = [*keep_recent(state.get("messages") or []), HumanMessage(state["text"])]
    language = get_language(messages)
    reply = read_reply(state["text"])
    preview = memory["preview"]
    shown = turn.shown_preview
    is_match = bool(preview and shown) and all(
        preview[name] == shown[name] for name in ("confirmation_id", "confirmations_received")
    )
    is_waiting = is_match or is_preview_waiting(memory)

    if reply == "yes" and is_match:
        answer = await confirm_order(turn, memory, language)
    elif reply == "yes" and (shown or is_waiting):
        answer = TEXTS[language]["no_preview"]
    elif reply == "no" and is_waiting:
        for event in close_preview(memory):
            turn.emit(event)
        answer = TEXTS[language]["closed"]
    else:
        for event in remember_allergens(memory, find_allergens(state["text"])):
            turn.emit(event)
        return Command(goto="think", update={"messages": messages, "memory": memory})

    if answer:
        turn.emit({"type": "text_delta", "text": answer})
    messages.append(AIMessage(answer or "Nothing was ordered, because the preview was not valid."))
    return Command(goto=END, update={"messages": messages, "memory": memory})


async def think(state: State, runtime: Runtime[Turn]) -> Command[Literal["use_tools", "__end__"]]:
    turn, memory = runtime.context, state["memory"]
    is_waiting = is_preview_waiting(memory)
    prompt = build_prompt(turn.profile, memory["allergens"], is_waiting)
    is_limited = len(turn.record.tool_calls) >= MAX_TOOL_CALLS
    tools = [] if is_limited else list_llm_tools(turn.tools, is_waiting)
    answer = await turn.models.ask([SystemMessage(prompt), *state["messages"]], tools, turn.record)
    if answer.tool_calls and tools:
        return Command(goto="use_tools", update={"messages": [*state["messages"], answer]})

    text = remove_markdown(answer.text) or NO_ANSWER
    if claims_an_order(text) and not memory["has_ordered"] and not has_read_order(turn):
        text = TEXTS[get_language(state["messages"])]["nothing_placed"]
    turn.emit({"type": "text_delta", "text": text})
    if turn.found_dishes and not turn.has_changed_cart:
        turn.emit({"type": "dishes", "dishes": turn.found_dishes})
    return Command(goto=END, update={"messages": [*state["messages"], AIMessage(text)]})


def has_read_order(turn: Turn) -> bool:
    return any(it["ok"] and it["name"] == "track_order" for it in turn.record.tool_calls)


async def use_tools(state: State, runtime: Runtime[Turn]) -> Command[Literal["think", "__end__"]]:
    turn, memory = runtime.context, copy_memory(state["memory"])
    messages = list(state["messages"])
    question = None
    for call in messages[-1].tool_calls:
        if question:
            content = "Skipped, because the user was asked a question."
        elif call["name"] == "ask_user":
            question = str(call["args"].get("question") or NO_ANSWER)
            options = [str(option) for option in call["args"].get("options") or []][:4]
            turn.emit({"type": "clarify", "question": question, "options": options})
            content = "Asked. The answer is the user's next message."
        else:
            content = await use_tool(turn, memory, call["name"], call["args"])
        messages.append(ToolMessage(content, tool_call_id=call["id"], name=call["name"]))
    answer = question
    if not question and says_enough(turn) and not needs_an_answer(state["text"]):
        answer = describe_preview(turn.preview, get_language(messages))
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
