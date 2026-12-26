import asyncio
import json
from datetime import timedelta
from uuid import uuid4

import httpx2
import pytest
from langchain_core.exceptions import ModelInvalidRequestError, ModelRateLimitError
from langchain_core.messages import AIMessage, ToolMessage
from langgraph.checkpoint.memory import InMemorySaver
from sqlalchemy import func, select, update

from app import cart
from app.db import get_db
from app.genie import llm
from app.genie.graph import build_graph
from app.genie.llm import Models, get_models
from app.genie.memory import open_saver
from app.genie.prompt import Profile
from app.genie.record import TurnRecord
from app.genie.turn import run_turn
from app.genie.twiggy import Twiggy
from app.main import app
from app.models import Confirmation, Dish, Order, Restaurant, get_now
from app.routes.chat import get_graph
from app.security import create_token


class FakeModel:
    def __init__(self, *answers):
        self.answers = list(answers)
        self.offered = []
        self.prompts = []

    def bind_tools(self, tools):
        self.offered.append({tool["name"] for tool in tools})
        return self

    async def ainvoke(self, messages):
        self.prompts.append(messages)
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        if callable(answer):
            return await answer()
        return AIMessage(answer) if isinstance(answer, str) else answer


def use(*calls):
    tool_calls = [{"name": name, "args": args, "id": uuid4().hex} for name, args in calls]
    return AIMessage("", tool_calls=tool_calls)


@pytest.fixture(autouse=True)
def genie(url, mcp_uses_test_db, db, monkeypatch):
    monkeypatch.setattr("app.config.MCP_URL", url)
    monkeypatch.setattr(llm, "RETRY_DELAYS", (0, 0))
    graph = build_graph(InMemorySaver())
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_graph] = lambda: graph
    yield graph
    app.dependency_overrides.clear()


@pytest.fixture
def start_chat(url):
    def start(user, *answers, conversation_id="c1"):
        model = FakeModel(*answers)
        headers = {"Authorization": f"Bearer {create_token(user.id)}"}

        def send(message, shown=None):
            app.dependency_overrides[get_models] = lambda: Models([model])
            body = {"conversation_id": conversation_id, "message": message}
            if shown:
                names = ("confirmation_id", "confirmations_received")
                body["shown_preview"] = {name: shown[name] for name in names}
            address = url.replace("/mcp", "/api/chat")
            reply = httpx2.post(address, json=body, headers=headers, timeout=60)
            assert reply.status_code == 200, reply.text
            assert reply.headers["content-type"].startswith("text/event-stream")
            events = read_stream(reply.text)
            assert events[-1][0] == "done"
            return events

        send.model = model
        return send

    return start


def read_stream(text):
    events = []
    for block in text.strip().split("\n\n"):
        name, data = block.split("\n")
        events.append((name.removeprefix("event: "), json.loads(data.removeprefix("data: "))))
    return events


def get_names(events):
    return [name for name, _ in events]


def get_event(events, wanted):
    return next(data for name, data in events if name == wanted)


def get_text(events):
    return "".join(data["text"] for name, data in events if name == "text_delta")


def count_orders(db, user):
    return db.scalar(select(func.count()).select_from(Order).where(Order.user_id == user.id))


def find_dish(db, *where):
    query = select(Dish).join(Restaurant)
    query = query.where(Restaurant.city == "Bengaluru", Restaurant.is_open, *where)
    return db.scalars(query.order_by(Dish.id)).first()


def add_and_preview(dish, quantity=1, **preview):
    add = {"dish_id": dish.id, "quantity": quantity}
    return use(("add_to_cart", add), ("preview_order", preview))


def test_act_then_yes(db, make_user, menu, start_chat):
    user, dish = make_user(), menu[0]
    search = use(("search_restaurants", {"query": dish.name, "max_price": 900}))
    send = start_chat(user, search, add_and_preview(dish, budget=900))
    events = send(f"{dish.name} under 900")
    assert get_names(events) == [
        *("tool_start", "tool_end"),
        *("tool_start", "tool_end", "cart"),
        *("tool_start", "tool_end", "cart", "preview"),
        *("text_delta", "done"),
    ]
    preview = get_event(events, "preview")
    last_cart = [data["cart"] for name, data in events if name == "cart"][-1]
    assert last_cart["version"] == preview["cart_version"]
    assert last_cart["budget"] == 900
    assert len(preview["checks"]) == 5
    assert count_orders(db, user) == 0

    requests = len(send.model.prompts)
    events = send("yes", preview)
    assert len(send.model.prompts) == requests
    assert get_names(events) == [*("tool_start", "order", "tool_end", "cart", "text_delta", "done")]
    order = get_event(events, "order")
    assert order["placed"] is True
    assert order["order"]["confirmation_id"] == preview["confirmation_id"]
    assert get_event(events, "cart")["cart"]["items"] == []
    assert count_orders(db, user) == 1

    events = send("haan", preview)
    assert count_orders(db, user) == 1
    assert "order" not in get_names(events)


def test_no_closes_the_preview(db, make_user, menu, start_chat):
    user = make_user()
    send = start_chat(user, add_and_preview(menu[0]))
    preview = get_event(send("the cheapest dish"), "preview")
    events = send("no thanks", preview)
    assert get_names(events) == ["preview_closed", "text_delta", "done"]
    assert get_event(events, "preview_closed")["confirmation_id"] == preview["confirmation_id"]
    assert "no order waiting" in get_text(send("yes", preview))
    assert count_orders(db, user) == 0


def test_yes_but_is_a_new_request(db, make_user, menu, start_chat):
    user, dish = make_user(), menu[0]
    change = use(("update_cart_item", {"dish_id": dish.id, "quantity": 3}), ("preview_order", {}))
    send = start_chat(user, add_and_preview(dish), change)
    first = get_event(send("the cheapest dish"), "preview")
    second = get_event(send("yes but make it 3", first), "preview")
    assert second["items"][0]["quantity"] == 3
    assert count_orders(db, user) == 0
    assert "no order waiting" in get_text(send("yes", first))
    assert count_orders(db, user) == 0
    send("yes", second)
    assert count_orders(db, user) == 1


def test_second_yes(db, make_user, menu, start_chat):
    user, dish = make_user(), menu[0]
    send = start_chat(user, add_and_preview(dish, 2000 // dish.price + 1))
    first = get_event(send("lots of the cheapest dish"), "preview")
    events = send("yes", first)
    second = get_event(events, "preview")
    assert second["confirmations_received"] == 1
    assert second["confirmation_id"] != first["confirmation_id"]
    assert f"{second['total']:,}" in get_text(events)
    assert count_orders(db, user) == 0

    halfway = {**second, "confirmations_received": 0}
    for wrong in (first, halfway):
        assert "no order waiting" in get_text(send("yes", wrong))
    assert count_orders(db, user) == 0
    assert get_event(send("yes", second), "order")["placed"] is True
    assert count_orders(db, user) == 1


def test_yes_needs_the_shown_preview(db, make_user, menu, start_chat):
    user = make_user()
    send = start_chat(user, add_and_preview(menu[0]))
    preview = get_event(send("the cheapest dish"), "preview")
    for shown in (None, {**preview, "confirmation_id": "another"}):
        events = send("yes", shown)
        assert get_names(events) == ["text_delta", "done"]
        assert "no order waiting" in get_text(events)
    assert count_orders(db, user) == 0


@pytest.mark.parametrize("problem", ["preview_expired", "preview_void", "closed"])
def test_a_preview_that_stopped_being_valid(db, make_user, menu, start_chat, problem):
    user = make_user()
    send = start_chat(user, add_and_preview(menu[0]))
    preview = get_event(send("the cheapest dish"), "preview")
    if problem == "preview_expired":
        db.execute(
            update(Confirmation)
            .where(Confirmation.id == preview["confirmation_id"])
            .values(expires_at=get_now() - timedelta(seconds=1))
        )
        db.commit()
    elif problem == "preview_void":
        cart.set_quantity(db, user, menu[0].id, 2)
    else:
        place = Restaurant.id == menu[0].restaurant_id
        db.execute(update(Restaurant).where(place).values(is_open=False))
        db.commit()
    events = send("yes", preview)
    error = get_event(events, "error")
    assert error["code"] == ("preview_void" if problem == "closed" else problem)
    assert ("closed right now" in error["message"]) is (problem == "closed")
    assert "order" not in get_names(events)
    assert count_orders(db, user) == 0


def test_clarify_ends_the_turn(make_user, start_chat):
    question = {"question": "What are you in the mood for?", "options": ["Dosa", "Biryani"]}
    send = start_chat(make_user(), use(("ask_user", question), ("view_cart", {})), "Dosa it is.")
    events = send("something nice")
    assert events[0] == ("clarify", question)
    assert get_names(events) == ["clarify", "done"]
    assert get_names(send("Dosa")) == ["text_delta", "done"]
    history = send.model.prompts[-1]
    answered = {it.tool_call_id for it in history if isinstance(it, ToolMessage)}
    asked = {call["id"] for it in history if isinstance(it, AIMessage) for call in it.tool_calls}
    assert asked == answered


def test_a_yes_to_a_question_goes_to_the_model(make_user, start_chat):
    send = start_chat(make_user(), "Shall I look for dosas?", "Looking for dosas.")
    send("hello")
    assert get_text(send("yes")) == "Looking for dosas."


def test_a_refusal_is_explained_and_never_retried(db, make_user, start_chat):
    dish = find_dish(db, Dish.allergens.contains(["peanut"]))
    add = ("add_to_cart", {"dish_id": dish.id})
    again = ("add_to_cart", {"dish_id": dish.id, "quantity": 2, "start_new_cart": True})
    search = use(("search_restaurants", {"cuisine": "South Indian"}))
    send = start_chat(make_user(allergens=["peanut"]), use(add), use(again), search, "Not safe.")
    events = send(f"add {dish.name}")
    ends = [data for name, data in events if name == "tool_end"]
    assert [end["ok"] for end in ends] == [False, True]
    assert "Contains peanut" in ends[0]["summary"]
    assert "already refused" in send.model.prompts[2][-1].text
    assert "cart" not in get_names(events)
    offered = get_event(events, "dishes")["dishes"]
    assert 0 < len(offered) <= 8
    assert not any("peanut" in it["allergens"] for it in offered)


def test_chat_allergies_are_enforced_in_code(db, make_user, start_chat):
    unsafe = find_dish(db, Dish.allergens.contains(["peanut"]))
    search = ("search_restaurants", {"query": unsafe.name})
    send = start_chat(
        make_user(),
        use(search),
        "Here it is.",
        use(("search_restaurants", {}), ("add_to_cart", {"dish_id": unsafe.id})),
        "Not safe for you.",
        use(("remember_allergies", {"allergens": ["egg"]}), ("search_restaurants", {})),
        "Noted.",
    )
    send(f"show me {unsafe.name}")
    events = send("by the way, I'm allergic to peanuts")
    starts = [data for name, data in events if name == "tool_start"]
    ends = [data for name, data in events if name == "tool_end"]
    assert starts[0]["input"]["exclude_allergens"] == ["peanut"]
    assert not ends[1]["ok"] and "contains peanut" in ends[1]["summary"]
    assert "cart" not in get_names(events)

    events = send("I can't have egg either")
    searches = [
        data
        for name, data in events
        if name == "tool_start" and data["name"] == "search_restaurants"
    ]
    assert searches[0]["input"]["exclude_allergens"] == ["egg", "peanut"]


def test_a_new_allergy_closes_the_preview_and_blocks_the_cart(db, make_user, start_chat):
    user = make_user()
    unsafe = find_dish(db, Dish.allergens.contains(["peanut"]))
    send = start_chat(user, add_and_preview(unsafe), use(("preview_order", {})), "Remove it first.")
    preview = get_event(send(unsafe.name), "preview")
    events = send("wait, I'm allergic to peanuts", preview)
    assert "preview_closed" in get_names(events) and "preview" not in get_names(events)
    assert "contains peanut" in get_event(events, "tool_end")["summary"]
    assert "no order waiting" in get_text(send("yes", preview))
    assert count_orders(db, user) == 0


def test_two_users_with_the_same_conversation_id(db, make_user, menu, start_chat):
    first, second = make_user(), make_user()
    send = start_chat(first, add_and_preview(menu[0]))
    send_other = start_chat(second, "Hello.")
    preview = get_event(send("the cheapest dish, secret word"), "preview")
    assert "no order waiting" in get_text(send_other("yes", preview))
    send_other("hello")
    assert "secret word" not in str(send_other.model.prompts)
    assert count_orders(db, first) == count_orders(db, second) == 0
    assert get_event(send("yes", preview), "order")["placed"] is True


def test_tool_limit(make_user, start_chat):
    many = use(*[("view_cart", {})] * 6)
    send = start_chat(make_user(), many, many, "That's all I could check.")
    events = send("keep looking")
    assert get_names(events).count("tool_start") == 8
    assert get_text(events) == "That's all I could check."
    assert len(send.model.offered) == 2


def test_place_order_is_never_offered_or_run(db, make_user, menu, start_chat):
    user = make_user()
    cart.add_item(db, user, menu[0].id, 1)
    sneaky = use(("place_order", {"confirmation_id": "c-1"}))
    send = start_chat(user, use(("preview_order", {})), sneaky, "Your order has been placed!")
    events = send("can you preview my order?")
    for offered in send.model.offered:
        assert "place_order" not in offered
        assert {"search_restaurants", "add_to_cart", "ask_user"} <= offered
    assert "no such tool" in send.model.prompts[-1][-1].text
    assert "Nothing has been ordered yet" in get_text(events)
    assert count_orders(db, user) == 0


def test_the_model_sees_only_what_it_needs(db, make_user, menu, start_chat):
    search = use(("search_restaurants", {}))
    send = start_chat(make_user(), search, add_and_preview(menu[0]), "Mild. Say yes.")
    events = send("the cheapest dish, is it spicy?")
    assert get_text(events) == "Mild. Say yes."
    preview = get_event(events, "preview")
    seen = str(send.model.prompts[-1])
    assert preview["confirmation_id"] not in seen and "expires_at" not in seen
    result = next(it for it in send.model.prompts[1] if isinstance(it, ToolMessage))
    assert len(json.loads(result.text)["dishes"]) == 8


def test_model_failures(make_user, genie):
    user, busy = make_user(), ModelRateLimitError("429")

    async def ask(*models):
        profile, record = Profile(user.id, user.city, user.diet, [], None), TurnRecord()
        events = run_turn(
            genie, Models(models), profile, create_token(user.id), uuid4().hex, "hi", record=record
        )
        return [event async for event in events], record

    async def ask_all():
        counted = AIMessage(
            "Hi.", usage_metadata={"input_tokens": 7, "output_tokens": 2, "total_tokens": 9}
        )
        return [
            await ask(FakeModel(busy, busy, counted)),
            await ask(FakeModel(busy, busy, busy), FakeModel("Hi from the fallback.")),
            await ask(FakeModel(ModelInvalidRequestError("400")), FakeModel(busy, busy, busy)),
            await ask(),
        ]

    retried, fell_back, failed, unset = asyncio.run(ask_all())
    assert retried[0][0]["text"] == "Hi."
    record = retried[1]
    assert (record.llm_requests, record.input_tokens, record.output_tokens) == (3, 7, 2)
    assert record.duration_ms > 0
    assert fell_back[0][0]["text"] == "Hi from the fallback."
    assert (failed[0][0]["code"], failed[1].llm_requests) == ("genie_busy", 4)
    assert unset[0][0]["code"] == "genie_not_configured"
    assert all(events[-1]["type"] == "done" for events, _ in (retried, fell_back, failed, unset))


def test_a_clean_preview_needs_no_second_opinion(db, make_user, menu, start_chat):
    dish = menu[-1]
    send = start_chat(make_user(), add_and_preview(dish, 2, budget=dish.price * 2 - 1))
    events = send("do plate sabse mehnga wala chahiye")
    text = get_text(events)
    assert len(send.model.prompts) == 1
    assert f"2 × {dish.name}" in text and f"{dish.price * 2:,}" in text
    assert "budget se zyada" in text and "haan boliye" in text
    swap = get_event(events, "preview")["alternatives"][0]
    assert swap["name"] in text


def test_a_second_search_is_explained_by_the_model(make_user, menu, start_chat):
    dish = menu[0]
    searches = [use(("search_restaurants", {"query": query})) for query in ("pizza", dish.name)]
    send = start_chat(make_user(), *searches, add_and_preview(dish), "No pizza, but this fits.")
    assert get_text(send("pizza")) == "No pizza, but this fits."


def test_usage_is_only_for_users_without_an_email(make_user, start_chat):
    def answer():
        usage = {"input_tokens": 7, "output_tokens": 2, "total_tokens": 9}
        return AIMessage("Hi.", usage_metadata=usage)

    usage = get_event(start_chat(make_user(), answer())("hello"), "done")["usage"]
    assert usage["tokens_by_model"] == {"unknown": {"input": 7, "cached_input": 0, "output": 2}}
    assert (usage["llm_requests"], usage["tool_calls"]) == (1, 0)
    assert usage["duration_ms"] > 0
    known = make_user(email="usage@example.invalid", address="1 Rd")
    assert get_event(start_chat(known, answer())("hello"), "done") == {}


def test_time_limit(make_user, start_chat, monkeypatch):
    monkeypatch.setattr("app.genie.turn.TURN_SECONDS", 3)
    send = start_chat(make_user(), lambda: asyncio.sleep(30))
    assert get_event(send("hello"), "error")["code"] == "genie_timeout"


def test_an_order_that_cannot_be_confirmed(db, make_user, menu, start_chat, monkeypatch):
    user, call = make_user(), Twiggy.call
    send = start_chat(user, add_and_preview(menu[0]))
    preview = get_event(send("the cheapest dish"), "preview")

    async def lose_the_reply(self, name, values):
        reply = await call(self, name, values)
        if name == "place_order":
            raise ConnectionError
        return reply

    with monkeypatch.context() as patch:
        patch.setattr(Twiggy, "call", lose_the_reply)
        assert get_event(send("yes", preview), "error")["code"] == "order_unknown"
    events = send("yes", preview)
    assert get_event(events, "order")["placed"] is False
    assert "already placed" in get_text(events)
    assert count_orders(db, user) == 1


def test_a_browser_that_left_gets_no_order(db, make_user, menu, start_chat, genie):
    user = make_user()
    send = start_chat(user, add_and_preview(menu[0]))
    preview = get_event(send("the cheapest dish"), "preview")

    async def has_left():
        return True

    async def say_yes():
        profile = Profile(user.id, user.city, user.diet, [], None)
        events = run_turn(
            *(genie, Models([]), profile, create_token(user.id), "c1", "yes", preview, has_left)
        )
        return [event["type"] async for event in events]

    assert "order" not in asyncio.run(say_yes())
    assert count_orders(db, user) == 0


def test_postgres_memory_survives_a_cut_off_reply(make_user):
    user, conversation_id = make_user(), uuid4().hex
    profile, token = Profile(user.id, user.city, user.diet, [], None), create_token(user.id)

    async def talk(saver):
        is_thinking = asyncio.Event()

        async def hang():
            is_thinking.set()
            await asyncio.sleep(60)

        cut_off = run_turn(
            *(build_graph(saver), Models([FakeModel(hang)]), profile, token, conversation_id),
            "I'm allergic to peanuts, something spicy please",
        )
        reading = asyncio.create_task(anext(cut_off))
        await asyncio.wait_for(is_thinking.wait(), 30)
        reading.cancel()
        await asyncio.gather(reading, return_exceptions=True)
        await cut_off.aclose()

        model = FakeModel(use(("search_restaurants", {})), "Here.")
        events = run_turn(
            build_graph(saver), Models([model]), profile, token, conversation_id, "show me food"
        )
        return [event async for event in events]

    with open_saver() as saver:
        try:
            events = asyncio.run(talk(saver))
        finally:
            saver.delete_thread(f"{user.id}:{conversation_id}")
    assert events[0]["input"]["exclude_allergens"] == ["peanut"]
    assert events[-1] == {"type": "done"}


@pytest.mark.parametrize(
    "change",
    [{"message": " "}, {"message": "x" * 1001}, {"conversation_id": "a:b"}, {"shown_preview": 1}],
)
def test_bad_requests(make_user, url, change):
    body = {"conversation_id": "c1", "message": "hi", **change}
    headers = {"Authorization": f"Bearer {create_token(make_user().id)}"}
    address = url.replace("/mcp", "/api/chat")
    assert httpx2.post(address, json=body, headers=headers).status_code == 422
    assert httpx2.post(address, json=body).json()["code"] == "signed_out"
