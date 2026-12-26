import asyncio
from collections.abc import Iterator, Sequence
from contextlib import contextmanager, nullcontext
from datetime import UTC, datetime
from typing import Any, TypedDict

from langchain_core.messages import AIMessage, AnyMessage, HumanMessage
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.base import (
    ChannelVersions,
    Checkpoint,
    CheckpointMetadata,
    CheckpointTuple,
)
from langgraph.checkpoint.postgres import PostgresSaver
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app.db import CONNECT_TIMEOUT_SECONDS, DATABASE_URL

RECENT_TURNS = 6
MAX_KNOWN_DISHES = 200
MAX_SHOWN = 100


class Memory(TypedDict):
    """`focus` is the cart dish last added or talked about, `options` are the dishes on offer,
    `replaces` is the cart dish they would take the place of, `new_cart_dish` is the dish that
    needs a new cart, and `has_other_question` says that a yes may answer something else than
    the preview."""

    allergens: list[str]
    known_dishes: dict[str, dict]
    preview: dict | None
    cart_version: int | None
    cart_lines: dict[str, dict]
    has_ordered: bool
    limit: int | None
    options: list[dict]
    shown: list[str]
    focus: str | None
    replaces: dict | None
    new_cart_dish: str | None
    has_other_question: bool


def copy_memory(saved: Memory | None) -> Memory:
    empty = Memory(
        allergens=[],
        known_dishes={},
        preview=None,
        cart_version=None,
        cart_lines={},
        has_ordered=False,
        limit=None,
        options=[],
        shown=[],
        focus=None,
        replaces=None,
        new_cart_dish=None,
        has_other_question=False,
    )
    memory = {**empty, **(saved or {})}
    memory["known_dishes"] = dict(memory["known_dishes"])
    return memory


def learn_dishes(memory: Memory, dishes: list[dict]) -> None:
    known = memory["known_dishes"]
    for dish in dishes:
        known.pop(dish["id"], None)
        known[dish["id"]] = {name: dish[name] for name in ("name", "price", "allergens")}
    for dish_id in list(known)[:-MAX_KNOWN_DISHES]:
        del known[dish_id]


def note_shown(memory: Memory, dish_ids: list[str]) -> None:
    before = [dish_id for dish_id in memory["shown"] if dish_id not in dish_ids]
    memory["shown"] = [*before, *dish_ids][-MAX_SHOWN:]


def is_preview_waiting(memory: Memory) -> bool:
    preview = memory["preview"]
    return (
        preview is not None
        and preview["cart_version"] == memory["cart_version"]
        and datetime.fromisoformat(preview["expires_at"]) > datetime.now(UTC)
    )


def keep_recent(messages: list[AnyMessage]) -> list[AnyMessage]:
    """The latest turns, without the unfinished end of a reply that was cut off."""
    kept = list(messages)
    while kept and not (isinstance(kept[-1], AIMessage) and not kept[-1].tool_calls):
        kept.pop()
    starts = [i for i, message in enumerate(kept) if isinstance(message, HumanMessage)]
    return kept[starts[-RECENT_TURNS] :] if len(starts) > RECENT_TURNS else kept


class ThreadedPostgresSaver(PostgresSaver):
    """Runs the sync saver in threads, because psycopg's async mode can't use the event loop
    that uvicorn picks on Windows."""

    async def aget_tuple(self, config: RunnableConfig) -> CheckpointTuple | None:
        return await asyncio.to_thread(self.get_tuple, config)

    async def aput(
        self,
        config: RunnableConfig,
        checkpoint: Checkpoint,
        metadata: CheckpointMetadata,
        new_versions: ChannelVersions,
    ) -> RunnableConfig:
        return await asyncio.to_thread(self.put, config, checkpoint, metadata, new_versions)

    async def aput_writes(
        self,
        config: RunnableConfig,
        writes: Sequence[tuple[str, Any]],
        task_id: str,
        task_path: str = "",
    ) -> None:
        await asyncio.to_thread(self.put_writes, config, writes, task_id, task_path)


@contextmanager
def open_saver() -> Iterator[ThreadedPostgresSaver]:
    options = {
        "autocommit": True,
        "connect_timeout": CONNECT_TIMEOUT_SECONDS,
        "prepare_threshold": None,
        "row_factory": dict_row,
    }
    with ConnectionPool(
        DATABASE_URL.replace("+psycopg", "", 1),
        min_size=0,
        max_size=5,
        timeout=15,
        check=ConnectionPool.check_connection,
        kwargs=options,
    ) as pool:
        saver = ThreadedPostgresSaver(pool)
        saver.lock = nullcontext()
        yield saver
