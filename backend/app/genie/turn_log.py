"""Saves what each turn used, but never what was said."""

import logging
from concurrent.futures import ThreadPoolExecutor

from app.db import SessionLocal
from app.genie.prices import calculate_cost
from app.genie.record import TurnRecord
from app.models import GenieTurn

logger = logging.getLogger("genie")
savers = ThreadPoolExecutor(max_workers=2, thread_name_prefix="genie-turns")


def make_row(record: TurnRecord, user_id: str, conversation_id: str) -> GenieTurn:
    has_answer = bool(record.tokens_by_model) or record.llm_requests == 0
    cost = calculate_cost(record.tokens_by_model) if has_answer else None
    return GenieTurn(
        id=record.id,
        user_id=user_id,
        conversation_id=conversation_id,
        model=", ".join(record.tokens_by_model) or None,
        llm_requests=record.llm_requests,
        input_tokens=record.input_tokens,
        cached_tokens=sum(used["cached_input"] for used in record.tokens_by_model.values()),
        output_tokens=record.output_tokens,
        tool_calls=record.list_tool_calls(),
        duration_ms=record.duration_ms,
        error=record.error,
        cost_usd=None if cost is None else round(cost, 8),
    )


def save_row(row: GenieTurn, turn_id: str) -> None:
    try:
        with SessionLocal() as session:
            session.add(row)
            session.commit()
    except Exception as error:
        logger.warning("turn %s was not saved: %s", turn_id, type(error).__name__)


def save_turn(record: TurnRecord, user_id: str, conversation_id: str) -> None:
    """Saves in another thread, so a slow or broken database can't hold up the reply."""
    try:
        savers.submit(save_row, make_row(record, user_id, conversation_id), record.id)
    except Exception as error:
        logger.warning("turn %s was not saved: %s", record.id, type(error).__name__)
