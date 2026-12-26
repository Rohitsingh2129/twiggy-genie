"""Print Genie's last turns, and what all the saved turns used and cost."""

import sys
from collections.abc import Sequence
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import Row, func, select
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.genie.prices import PRICES
from app.models import GenieTurn

LAST_TURNS = 20
HEADINGS = (
    "created",
    "turn id",
    "model",
    "requests",
    "input",
    "cached",
    "output",
    "seconds",
    "cost USD",
    "error",
    "tools",
)
NUMBER_COLUMNS = range(3, 9)


def find_last_turns(session: Session) -> Sequence[GenieTurn]:
    newest_first = (GenieTurn.created_at.desc(), GenieTurn.id)
    return session.scalars(select(GenieTurn).order_by(*newest_first).limit(LAST_TURNS)).all()


def get_totals(session: Session) -> Row:
    def add_up(value) -> object:
        return func.coalesce(func.sum(value), 0)

    return session.execute(
        select(
            func.count().label("turns"),
            func.count(GenieTurn.error).label("failed"),
            add_up(GenieTurn.llm_requests).label("requests"),
            add_up(GenieTurn.input_tokens).label("input"),
            add_up(GenieTurn.cached_tokens).label("cached"),
            add_up(GenieTurn.output_tokens).label("output"),
            add_up(func.jsonb_array_length(GenieTurn.tool_calls)).label("tool_calls"),
            func.count(GenieTurn.cost_usd).label("priced"),
            add_up(GenieTurn.cost_usd).label("cost"),
            func.avg(GenieTurn.cost_usd).label("average_cost"),
        )
    ).one()


def format_cost(cost: Decimal | None) -> str:
    return "unknown" if cost is None else f"{cost:.6f}"


def format_tools(calls: list[dict]) -> str:
    return ", ".join(it["name"] + ("" if it["ok"] else " (failed)") for it in calls) or "-"


def make_cells(turn: GenieTurn) -> tuple[str, ...]:
    return (
        f"{turn.created_at.astimezone():%Y-%m-%d %H:%M:%S}",
        turn.id,
        turn.model or "-",
        str(turn.llm_requests),
        f"{turn.input_tokens:,}",
        f"{turn.cached_tokens:,}",
        f"{turn.output_tokens:,}",
        f"{turn.duration_ms / 1000:.1f}",
        format_cost(turn.cost_usd),
        turn.error or "-",
        format_tools(turn.tool_calls),
    )


def make_table(turns: Sequence[GenieTurn]) -> list[str]:
    rows = [HEADINGS, *map(make_cells, turns)]
    widths = [max(map(len, column)) for column in zip(*rows, strict=True)]
    rows.insert(1, tuple("-" * width for width in widths))
    return [
        "  ".join(
            cell.rjust(width) if index in NUMBER_COLUMNS else cell.ljust(width)
            for index, (cell, width) in enumerate(zip(row, widths, strict=True))
        ).rstrip()
        for row in rows
    ]


def make_summary(totals: Row) -> list[str]:
    unknown = totals.turns - totals.priced
    left_out = f" ({unknown} with an unknown cost left out)" if unknown else ""
    values = {
        "turns": f"{totals.turns:,}",
        "failed turns": f"{totals.failed:,}",
        "Gemini requests": f"{totals.requests:,}",
        "input tokens": f"{totals.input:,}",
        "cached tokens": f"{totals.cached:,} (part of input)",
        "output tokens": f"{totals.output:,}",
        "tool calls": f"{totals.tool_calls:,}",
        "total cost": format_cost(totals.cost if totals.priced else None) + f" USD{left_out}",
        "average per turn": format_cost(totals.average_cost) + f" USD{left_out}",
    }
    return [f"{name + ':':<18}{value}" for name, value in values.items()]


def make_report(session: Session) -> str:
    prices = f"Prices: {PRICES['source']}, read on {PRICES['read_on']}"
    turns = find_last_turns(session)
    if not turns:
        return f"No turns saved yet. Chat with Genie, then run this again.\n{prices}"
    totals = get_totals(session)
    lines = [
        f"Last {len(turns)} of {totals.turns:,} turns, newest first",
        "",
        *make_table(turns),
        "",
        f"Totals over all {totals.turns:,} saved turns, not only those above",
        "",
        *make_summary(totals),
        "",
        prices,
    ]
    return "\n".join(lines)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    with SessionLocal() as session:
        print(make_report(session))
