import asyncio
from decimal import Decimal
from types import SimpleNamespace
from uuid import uuid4

import pytest
from genie_chat import FakeModel, get_event, get_names, get_text, use
from langchain_core.exceptions import ModelInvalidRequestError, ModelRateLimitError
from langchain_core.messages import AIMessage
from langchain_google_genai.chat_models import (
    GoogleAPIError,
    GoogleRateLimitError,
    GoogleTimeoutError,
)
from sqlalchemy import select

from app.genie import llm, turn_log
from app.genie.llm import GenieError, Models
from app.genie.prices import PRICES, calculate_cost
from app.genie.prompt import Profile
from app.genie.record import TurnRecord
from app.genie.turn import run_turn
from app.models import GenieTurn
from app.security import create_token

MAIN, FALLBACK = "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"
LIMIT = GoogleRateLimitError("429")
BROKEN = GoogleAPIError(503, {"error": {"code": 503, "message": "unavailable"}})


def make_model(name, *answers):
    model = FakeModel(*answers)
    model.model = name
    return model


def say(text, read=1000, written=100):
    usage = {"input_tokens": read, "output_tokens": written, "total_tokens": read + written}
    return AIMessage(text, usage_metadata=usage)


@pytest.fixture
def waits(monkeypatch):
    """The seconds waited between two requests, without waiting them."""
    seconds = []

    async def note(delay):
        seconds.append(delay)

    monkeypatch.setattr(llm, "asyncio", SimpleNamespace(sleep=note))
    monkeypatch.setattr(llm, "uniform", lambda low, high: 1)
    return seconds


def ask(*models):
    """Returns the answer's text, or the error's code, with the turn's record."""
    record = TurnRecord()
    try:
        return asyncio.run(Models(models).ask([], [], record)).text, record
    except GenieError as error:
        return error.code, record


def test_a_429_goes_straight_to_the_fallback(waits):
    main, fallback = make_model(MAIN, LIMIT), make_model(FALLBACK, say("Hi."))
    text, record = ask(main, fallback)
    assert (text, record.models) == ("Hi.", [FALLBACK])
    assert (len(main.prompts), len(fallback.prompts), record.llm_requests) == (1, 1, 2)
    assert waits == []


def test_a_429_without_a_fallback_is_retried(waits):
    text, record = ask(make_model(MAIN, LIMIT, LIMIT, say("Hi.")))
    assert (text, record.models, record.llm_requests) == ("Hi.", [MAIN], 3)
    assert waits == [1, 2]


@pytest.mark.parametrize("problem", [BROKEN, GoogleTimeoutError("too slow")])
def test_a_5xx_is_retried_before_the_fallback(waits, problem):
    fallback = make_model(FALLBACK, say("Hi."))
    text, record = ask(make_model(MAIN, problem, problem, say("Back.")), fallback)
    assert (text, record.models, fallback.prompts) == ("Back.", [MAIN], [])
    assert waits == [1, 2]

    waits.clear()
    text, record = ask(make_model(MAIN, problem, problem, problem), fallback)
    assert (text, record.models, record.llm_requests) == ("Hi.", [FALLBACK], 4)
    assert waits == [1, 2]


def test_a_429_after_a_5xx_also_goes_to_the_fallback(waits):
    text, record = ask(make_model(MAIN, BROKEN, LIMIT), make_model(FALLBACK, say("Hi.")))
    assert (text, record.llm_requests, waits) == ("Hi.", 3, [1])


@pytest.mark.parametrize(
    ("problem", "requests", "waited"), [(LIMIT, 4, [1, 2]), (BROKEN, 6, [1, 2, 1, 2])]
)
def test_both_models_failing(waits, problem, requests, waited):
    models = [make_model(name, problem, problem, problem) for name in (MAIN, FALLBACK)]
    code, record = ask(*models)
    assert (code, record.models, record.llm_requests) == ("genie_busy", [], requests)
    assert waits == waited


def test_a_request_the_model_refuses_is_not_repeated(waits):
    refused = ModelInvalidRequestError("400")
    text, record = ask(make_model(MAIN, refused), make_model(FALLBACK, say("Hi.")))
    assert (text, record.llm_requests, waits) == ("Hi.", 2, [])


def test_an_empty_answer_costs_but_does_not_count_as_the_answer(waits):
    text, record = ask(make_model(MAIN, *[say("")] * 3), make_model(FALLBACK, say("Hi.")))
    assert (text, record.models) == ("Hi.", [FALLBACK])
    assert set(record.tokens_by_model) == {MAIN, FALLBACK}


@pytest.mark.parametrize("fallback", ["", FALLBACK])
def test_the_fallback_is_used_only_when_it_is_set(monkeypatch, fallback):
    monkeypatch.setattr(llm, "GEMINI_API_KEY", "not a real key")
    monkeypatch.setattr(llm, "GENIE_MODEL", MAIN)
    monkeypatch.setattr(llm, "GENIE_FALLBACK_MODEL", fallback)
    models = llm.get_models.__wrapped__().models
    names = [model.model.removeprefix("models/") for model in models]
    assert names == [MAIN, FALLBACK][: len(models)]
    assert len(models) == (2 if fallback else 1)


def test_both_models_have_a_full_price():
    assert PRICES["source"].startswith("https://aistudio.google.com/")
    used = {"input": 1_000_000, "cached_input": 200_000, "output": 100_000}
    assert calculate_cost({MAIN: used}) == pytest.approx(0.496)
    assert calculate_cost({FALLBACK: used}) == pytest.approx(0.355)
    assert calculate_cost({MAIN: used, FALLBACK: used}) == pytest.approx(0.851)


@pytest.fixture
def chat(db, make_user, genie):
    """Sends one message to these models and returns the events and the saved row."""
    user = make_user()
    profile = Profile(user.id, user.city, user.diet, [], None)

    def send(*models):
        async def talk():
            token, record = create_token(user.id), TurnRecord()
            values = (genie, Models(models), profile, token, uuid4().hex, "pizza please")
            return [event async for event in run_turn(*values, record=record)], record.id

        events, turn_id = asyncio.run(talk())
        row = db.scalars(select(GenieTurn).where(GenieTurn.id == turn_id)).one()
        return [(event["type"], event) for event in events], row

    return send


def test_the_saved_turn_names_the_model_that_answered(chat):
    search = use(("search_restaurants", {"query": "pizza"}))
    events, row = chat(make_model(MAIN, LIMIT), make_model(FALLBACK, say("Which city?")))
    assert get_text(events) == "Which city?"
    assert (row.model, row.llm_requests, row.error) == (FALLBACK, 2, None)
    assert row.cost_usd == Decimal("0.0004")

    events, row = chat(make_model(MAIN, search, LIMIT), make_model(FALLBACK, say("No pizza.")))
    assert 'matches "pizza"' in get_text(events)
    assert (row.model, row.llm_requests) == (f"{MAIN}, {FALLBACK}", 3)

    events, row = chat(*(make_model(name, LIMIT, LIMIT, LIMIT) for name in (MAIN, FALLBACK)))
    assert get_event(events, "error")["code"] == row.error == "genie_busy"
    assert (row.model, row.cost_usd) == (None, None)


@pytest.mark.parametrize("price", [None, {}, {"input": 0.25, "output": 1.5}])
def test_a_missing_price_never_breaks_a_reply(chat, monkeypatch, price):
    prices = {MAIN: PRICES["models"][MAIN], **({} if price is None else {FALLBACK: price})}
    monkeypatch.setitem(PRICES, "models", prices)
    events, row = chat(make_model(MAIN, LIMIT), make_model(FALLBACK, say("Which city?")))
    assert get_text(events) == "Which city?"
    assert get_names(events)[-1] == "done" and "error" not in get_names(events)
    assert (row.model, row.input_tokens, row.cost_usd) == (FALLBACK, 1000, None)


def test_a_broken_price_never_breaks_a_reply(genie, make_user, monkeypatch):
    def fail(tokens_by_model):
        raise KeyError("price")

    monkeypatch.setattr(turn_log, "calculate_cost", fail)
    user = make_user()

    async def talk():
        profile = Profile(user.id, user.city, user.diet, [], None)
        models = Models([make_model(MAIN, say("Which city?"))])
        values = (genie, models, profile, create_token(user.id), uuid4().hex, "pizza please")
        return [event async for event in run_turn(*values)]

    events = asyncio.run(talk())
    assert events[0] == {"type": "text_delta", "text": "Which city?"}
    assert events[-1] == {"type": "done"}


def test_the_real_429_is_a_rate_limit_error():
    assert isinstance(LIMIT, ModelRateLimitError)
    assert not isinstance(BROKEN, ModelRateLimitError) and BROKEN.is_retryable
