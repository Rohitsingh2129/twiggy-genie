import asyncio
import json
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from decimal import Decimal
from threading import Event
from types import SimpleNamespace
from uuid import uuid4

import httpx2
import pytest
from genie_chat import FakeModel, get_event, get_names, get_text, use
from langchain_core.exceptions import ModelInvalidRequestError
from langchain_core.messages import AIMessage
from sqlalchemy import inspect, select, update

from app import config
from app.genie import turn_log
from app.genie.llm import Models, get_models
from app.genie.prompt import Profile
from app.genie.record import TurnRecord
from app.genie.tools import run_tool
from app.genie.turn import run_turn
from app.main import app
from app.models import Confirmation, GenieTurn, get_now
from app.security import create_token

pytestmark = pytest.mark.usefixtures("genie")

FLASH = "gemini-3.5-flash-lite"


@pytest.fixture
def logs():
    records = []
    handler = logging.Handler()
    handler.emit = records.append
    logger = logging.getLogger("genie")
    logger.addHandler(handler)
    yield records
    logger.removeHandler(handler)


def read_turn_lines(logs):
    lines = [it.getMessage() for it in logs]
    return [json.loads(line.removeprefix("turn ")) for line in lines if line.startswith("turn {")]


def get_only_row(db, user):
    return db.scalars(select(GenieTurn).where(GenieTurn.user_id == user.id)).one()


def get_values(row):
    return {column.key: getattr(row, column.key) for column in inspect(GenieTurn).columns}


def spend(answer, read, cached, written):
    answer.usage_metadata = {
        "input_tokens": read,
        "output_tokens": written,
        "total_tokens": read + written,
        "input_token_details": {"cache_read": cached},
    }
    return answer


def search(query="pizza"):
    return use(("search_restaurants", {"query": query}))


def start_turn(graph, user, *answers, record=None):
    model = FakeModel(*answers)
    model.model = FLASH
    profile = Profile(user.id, user.city, user.diet, [], None)
    values = (graph, Models([model]), profile, create_token(user.id), uuid4().hex, "pizza please")
    return run_turn(*values, record=record)


@pytest.mark.parametrize("name", [FLASH, f"models/{FLASH}"])
def test_a_turn_is_saved_with_its_cost(db, make_user, start_chat, logs, name):
    user, before = make_user(), get_now()
    answers = spend(search(), 1000, 400, 50), spend(AIMessage("Here."), 1500, 1000, 20)
    send = start_chat(user, *answers, conversation_id="c-cost")
    send.model.model = name
    usage = get_event(send("pizza"), "done")["usage"]

    row = get_only_row(db, user)
    assert (row.conversation_id, row.model, row.error) == ("c-cost", FLASH, None)
    assert (row.llm_requests, row.input_tokens) == (2, 2500)
    assert (row.cached_tokens, row.output_tokens) == (1400, 70)
    assert row.cost_usd == Decimal("0.000547")
    assert row.duration_ms == usage["duration_ms"] > 0
    assert before <= row.created_at <= get_now()
    assert [line["id"] for line in read_turn_lines(logs)] == [row.id]

    [call] = row.tool_calls
    assert set(call) == {"name", "ok", "duration_ms"}
    assert (call["name"], call["ok"]) == ("search_restaurants", True)
    assert 0 < call["duration_ms"] <= row.duration_ms


def test_each_turn_gets_its_own_row(db, make_user, start_chat, logs):
    user = make_user()
    send = start_chat(user, "Hi.", "Hello again.")
    send("hello")
    send("hello again")
    ids = set(db.scalars(select(GenieTurn.id).where(GenieTurn.user_id == user.id)))
    assert len(ids) == 2
    assert {line["id"] for line in read_turn_lines(logs)} == ids


def test_a_model_without_a_price_has_no_cost(db, make_user, start_chat):
    user = make_user()
    start_chat(user, spend(AIMessage("Hi."), 7, 0, 2))("hello")
    row = get_only_row(db, user)
    assert (row.model, row.input_tokens, row.output_tokens) == ("unknown", 7, 2)
    assert row.cost_usd is None


def test_a_fallback_without_a_price_leaves_the_cost_unknown():
    record, used = TurnRecord(), {"input_tokens": 1000, "output_tokens": 100}
    record.add_usage(FLASH, used)
    record.add_model(FLASH)
    assert turn_log.make_row(record, "u1", "c1").cost_usd == 0.00055
    record.add_usage("another", used)
    record.add_model("another")
    row = turn_log.make_row(record, "u1", "c1")
    assert (row.model, row.input_tokens, row.cost_usd) == (f"{FLASH}, another", 2000, None)


@pytest.mark.parametrize(
    ("problem", "code"),
    [
        (ModelInvalidRequestError("400"), "genie_busy"),
        (RuntimeError("unexpected"), "agent_error"),
        (lambda: asyncio.sleep(30), "genie_timeout"),
    ],
)
def test_a_failed_turn_is_saved(db, make_user, start_chat, logs, monkeypatch, problem, code):
    if code == "genie_timeout":
        monkeypatch.setattr("app.genie.turn.TURN_SECONDS", 3)
    user = make_user()
    error = get_event(start_chat(user, problem)("hello"), "error")
    row = get_only_row(db, user)
    assert (error["code"], row.error) == (code, code)
    assert (row.llm_requests, row.model, row.cost_usd) == (1, None, None)
    assert row.duration_ms > 0
    [line] = read_turn_lines(logs)
    assert error["turn_id"] == row.id == line["id"]
    assert line["error"] == code


def test_a_crash_is_logged_without_the_users_words(make_user, start_chat, logs):
    send = start_chat(make_user(), ValueError("could not read quokkaburger"))
    error = get_event(send("quokkaburger please"), "error")
    [failure] = [it.getMessage() for it in logs if it.levelno >= logging.ERROR]
    assert error["turn_id"] in failure and "ValueError" in failure and "ainvoke" in failure
    assert not any("quokkaburger" in it.getMessage() or it.exc_info for it in logs)


def test_a_tool_that_breaks_keeps_its_time():
    async def break_down():
        await asyncio.sleep(0.05)
        raise RuntimeError

    turn = SimpleNamespace(record=TurnRecord(), emit=lambda event: None)
    with pytest.raises(RuntimeError):
        asyncio.run(run_tool(turn, "view_cart", {}, break_down))
    [call] = turn.record.list_tool_calls()
    assert call["duration_ms"] >= 40 and not call["ok"]


def test_a_refused_preview_has_the_turn_id(db, make_user, menu, start_chat, logs):
    user = make_user()
    order = use(("add_to_cart", {"dish_id": menu[0].id, "quantity": 1}), ("preview_order", {}))
    send = start_chat(user, order)
    preview = get_event(send("the cheapest dish"), "preview")
    old = Confirmation.id == preview["confirmation_id"]
    db.execute(update(Confirmation).where(old).values(expires_at=get_now() - timedelta(seconds=1)))
    db.commit()
    error = get_event(send("yes", preview), "error")
    row = db.get(GenieTurn, error["turn_id"])
    assert error["code"] == row.error == "preview_expired"
    assert read_turn_lines(logs)[-1]["id"] == row.id
    assert (row.user_id, row.llm_requests, row.cost_usd) == (user.id, 0, 0)
    assert [(call["name"], call["ok"]) for call in row.tool_calls] == [("place_order", False)]


def test_a_stopped_turn_is_saved(db, make_user, genie, logs):
    user, record = make_user(), TurnRecord()

    async def stop_midway():
        is_thinking = asyncio.Event()

        async def hang():
            is_thinking.set()
            await asyncio.sleep(60)

        events = start_turn(genie, user, spend(search(), 1000, 0, 100), hang, record=record)
        async for event in events:
            if event["type"] == "tool_end":
                break
        await asyncio.wait_for(is_thinking.wait(), 30)
        await events.aclose()

    asyncio.run(stop_midway())
    row = get_only_row(db, user)
    assert (row.id, row.error) == (record.id, "stopped")
    assert (row.llm_requests, row.input_tokens, row.output_tokens) == (2, 1000, 100)
    assert row.cost_usd == Decimal("0.00055")
    assert [call["name"] for call in row.tool_calls] == ["search_restaurants"]
    assert row.duration_ms >= row.tool_calls[0]["duration_ms"] > 0
    assert [(line["id"], line["error"]) for line in read_turn_lines(logs)] == [(row.id, "stopped")]


def test_closing_the_browser_saves_the_turn_as_stopped(db, make_user, url, genie, monkeypatch):
    user, is_thinking, is_saved = make_user(), Event(), Event()
    save = turn_log.savers.submit

    def save_and_tell(*values):
        save(*values)
        is_saved.set()

    async def hang():
        is_thinking.set()
        await asyncio.sleep(60)

    monkeypatch.setattr(turn_log.savers, "submit", save_and_tell)
    app.dependency_overrides[get_models] = lambda: Models([FakeModel(search(), hang)])
    body = {"conversation_id": "c1", "message": "pizza"}
    headers = {"Authorization": f"Bearer {create_token(user.id)}"}
    address = url.replace("/mcp", "/api/chat")
    with httpx2.stream("POST", address, json=body, headers=headers, timeout=60) as reply:
        assert "event: tool_end" in reply.iter_lines()
        assert is_thinking.wait(30)
    assert is_saved.wait(30)
    row = get_only_row(db, user)
    assert (row.error, row.llm_requests) == ("stopped", 2)
    assert row.duration_ms > 0


@pytest.mark.parametrize("broken", ["SessionLocal", "savers.submit"])
def test_a_failed_save_does_not_change_the_reply(
    db, make_user, start_chat, logs, monkeypatch, broken
):
    def fail(*values):
        raise RuntimeError("could not reach postgresql://admin:hunter2@db for quokkaburger")

    monkeypatch.setattr(f"app.genie.turn_log.{broken}", fail)
    user = make_user()
    events = start_chat(user, "Here you go.")("quokkaburger please")
    assert get_names(events) == ["text_delta", "done"]
    assert get_text(events) == "Here you go."
    [line] = read_turn_lines(logs)
    [warning] = [it for it in logs if it.levelno >= logging.WARNING]
    assert warning.levelno == logging.WARNING
    assert line["id"] in warning.getMessage()
    assert warning.exc_info is None
    logged = " ".join(it.getMessage() for it in logs)
    for secret in ("quokkaburger", "hunter2", "postgresql", "Here you go"):
        assert secret not in logged
    assert db.scalar(select(GenieTurn).where(GenieTurn.user_id == user.id)) is None


def test_a_slow_save_does_not_hold_up_the_reply(db, make_user, start_chat, monkeypatch):
    save, may_save, is_saved = turn_log.save_row, Event(), Event()

    def save_slowly(*values):
        may_save.wait(20)
        save(*values)
        is_saved.set()

    user = make_user()
    send = start_chat(user, "Hi.")
    with ThreadPoolExecutor(max_workers=2) as savers:
        monkeypatch.setattr(turn_log, "savers", savers)
        monkeypatch.setattr(turn_log, "save_row", save_slowly)
        try:
            events = send("hello")
            was_saved_first = is_saved.is_set()
        finally:
            may_save.set()
    assert get_names(events) == ["text_delta", "done"]
    assert not was_saved_first
    assert is_saved.is_set()
    assert get_only_row(db, user).error is None


def test_nothing_private_is_saved(db, make_user, menu, start_chat, logs):
    user, dish = make_user(), menu[0]
    order = use(("add_to_cart", {"dish_id": dish.id, "quantity": 1}), ("preview_order", {}))
    send = start_chat(user, search("quokkaburger"), order, "Your quokkaburger, almost.")
    events = send("Get me a quokkaburger near Flamingo Lane, or the cheapest dish")
    row = get_only_row(db, user)
    assert len(row.tool_calls) == 3
    assert all(set(call) == {"name", "ok", "duration_ms"} for call in row.tool_calls)

    header = create_token(user.id).split(".")[0]
    private = ["quokkaburger", "flamingo", dish.name, dish.id, header, "bearer"]
    private += [get_event(events, "preview")["confirmation_id"], config.JWT_SECRET]
    private += [config.GEMINI_API_KEY] if config.GEMINI_API_KEY else []
    saved = str(get_values(row)).lower()
    logged = " ".join(it.getMessage() for it in logs).lower()
    leaked = [place for place, word in enumerate(private) if word.lower() in saved + logged]
    assert leaked == []
