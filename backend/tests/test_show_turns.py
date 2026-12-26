from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import delete

from app.genie.prices import PRICES
from app.models import GenieTurn
from scripts.show_turns import find_last_turns, get_totals, make_report

START = datetime(2026, 1, 1, tzinfo=UTC)


@pytest.fixture
def save_turns(db, make_user):
    """Hides the live turns, then saves one turn a minute with these changes."""
    db.execute(delete(GenieTurn))
    user = make_user()

    def save(*turns):
        for number, changes in enumerate(turns):
            values = {
                "id": f"turn-{number:02}",
                "created_at": START + timedelta(minutes=number),
                "model": "gemini-test",
                "llm_requests": 2,
                "input_tokens": 1000,
                "cached_tokens": 400,
                "output_tokens": 50,
                "tool_calls": [{"name": "search_dishes", "ok": True, "duration_ms": 30}],
                "duration_ms": 2500,
                "error": None,
                "cost_usd": Decimal("0.002"),
                **changes,
            }
            db.add(GenieTurn(user_id=user.id, conversation_id="chat-1", **values))
        db.commit()
        return user

    return save


def find_line(report, start):
    return next(line for line in report.splitlines() if line.startswith(start))


def find_turn_line(report, turn_id):
    return next(line for line in report.splitlines() if turn_id in line)


def test_only_the_last_20_turns_are_listed_newest_first(db, save_turns):
    save_turns(*[{}] * 25)
    expected = [f"turn-{number:02}" for number in range(24, 4, -1)]
    assert [turn.id for turn in find_last_turns(db)] == expected
    report = make_report(db)
    listed = [word for word in report.split() if word.startswith("turn-")]
    assert listed == expected
    assert "Last 20 of 25 turns" in report


def test_totals_cover_every_turn(db, save_turns):
    save_turns(*[{}] * 24, {"error": "stopped"})
    totals = get_totals(db)
    assert (totals.turns, totals.failed, totals.requests) == (25, 1, 50)
    assert (totals.input, totals.cached, totals.output) == (25_000, 10_000, 1250)
    assert totals.tool_calls == 25
    assert totals.cost == Decimal("0.05")
    assert totals.average_cost == Decimal("0.002")
    assert "Totals over all 25 saved turns" in make_report(db)


def test_unknown_costs_are_left_out_of_the_average(db, save_turns):
    save_turns({"cost_usd": Decimal("0.001")}, {"cost_usd": Decimal("0.003")}, {"cost_usd": None})
    report = make_report(db)
    assert "unknown" in find_turn_line(report, "turn-02")
    average = find_line(report, "average per turn:")
    assert "0.002000 USD (1 with an unknown cost left out)" in average


def test_the_average_is_unknown_when_every_cost_is(db, save_turns):
    save_turns({"cost_usd": None})
    report = make_report(db)
    assert "unknown USD (1 with" in find_line(report, "total cost:")
    assert "unknown USD (1 with" in find_line(report, "average per turn:")


def test_failures_are_visible(db, save_turns):
    calls = [
        {"name": "search_dishes", "ok": True, "duration_ms": 30},
        {"name": "add_to_cart", "ok": False, "duration_ms": 40},
    ]
    save_turns({"tool_calls": calls, "error": "agent_error"}, {"model": None, "tool_calls": []})
    report = make_report(db)
    line = find_turn_line(report, "turn-00")
    assert "agent_error" in line
    assert "search_dishes, add_to_cart (failed)" in line
    assert find_line(report, "failed turns:").endswith(" 1")


def test_no_turns(db, save_turns):
    report = make_report(db)
    assert report.startswith("No turns saved yet.")
    assert PRICES["read_on"] in report


def test_the_report_has_the_price_source_but_no_user(db, save_turns):
    user = save_turns({})
    report = make_report(db)
    assert PRICES["source"] in report
    assert PRICES["read_on"] in report
    assert user.id not in report
    assert "chat-1" not in report
    assert report.isascii()
