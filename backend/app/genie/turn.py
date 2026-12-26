import asyncio
import json
import logging
import time
import traceback
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import asdict

from langgraph.graph.state import CompiledStateGraph

from app.genie.llm import GenieError, Models
from app.genie.prompt import Profile
from app.genie.record import TurnRecord
from app.genie.state import Turn
from app.genie.turn_log import save_turn
from app.genie.twiggy import open_twiggy

TURN_SECONDS = 50
ERRORS = {
    "genie_timeout": "That took too long, so I stopped. Try again.",
    "agent_error": "Something went wrong on our side. Try again.",
    "order_unknown": "I couldn't confirm whether that order went through. Check your orders "
    "before trying again.",
}

logger = logging.getLogger("genie")
logger.setLevel(logging.INFO)
logger.addHandler(logging.StreamHandler())
logger.propagate = False


async def stay_connected() -> bool:
    return False


async def run_turn(
    graph: CompiledStateGraph,
    models: Models,
    profile: Profile,
    token: str,
    conversation_id: str,
    message: str,
    shown_preview: dict | None = None,
    is_disconnected: Callable[[], Awaitable[bool]] = stay_connected,
    record: TurnRecord | None = None,
) -> AsyncIterator[dict]:
    """Runs one message and yields contract events, each with its name in `type`."""
    record = record or TurnRecord()
    events: asyncio.Queue[dict | None] = asyncio.Queue()
    turn = Turn(
        twiggy=None,
        tools=[],
        models=models,
        profile=profile,
        shown_preview=shown_preview,
        emit=events.put_nowait,
        is_disconnected=is_disconnected,
        record=record,
    )
    config = {
        "configurable": {"thread_id": f"{profile.user_id}:{conversation_id}"},
        "recursion_limit": 30,
    }

    async def work() -> None:
        started = time.monotonic()
        try:
            error = await run_graph(graph, turn, token, message, config)
            if error:
                record.error = error[0]
                turn.emit({"type": "error", "code": error[0], "message": error[1]})
            record.duration_ms = measure_ms(started)
            turn.emit({"type": "done"})
        except asyncio.CancelledError:
            record.duration_ms = measure_ms(started)
            record.error = record.error or "stopped"
            raise
        finally:
            logger.info("turn %s", json.dumps(summarise(record)))
            events.put_nowait(None)
            save_turn(record, profile.user_id, conversation_id)

    task = asyncio.create_task(work())
    try:
        while (event := await events.get()) is not None:
            yield {**event, "turn_id": record.id} if event["type"] == "error" else event
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)


def measure_ms(started: float) -> int:
    return round((time.monotonic() - started) * 1000)


async def run_graph(
    graph: CompiledStateGraph, turn: Turn, token: str, message: str, config: dict
) -> tuple[str, str] | None:
    """Returns the code and message of what went wrong, or None."""
    code = None
    try:
        async with asyncio.timeout(TURN_SECONDS), open_twiggy(token) as turn.twiggy:
            try:
                turn.tools = await turn.twiggy.list_tools()
                await graph.ainvoke({"text": message}, config, context=turn, durability="exit")
            except GenieError as error:
                return error.code, error.message
    except TimeoutError:
        code = "genie_timeout"
    except Exception as error:
        logger.error("turn %s failed: %s", turn.record.id, describe_error(error))
        code = "agent_error"
    if code and turn.is_placing:
        code = "order_unknown"
    return (code, ERRORS[code]) if code else None


def describe_error(error: BaseException) -> str:
    """Its type and place, without its text, which can quote the user's message."""
    lines = [f"{type(error).__name__}\n", *traceback.format_tb(error.__traceback__)]
    return "".join([*lines, *map(describe_error, getattr(error, "exceptions", ()))])


def summarise(record: TurnRecord) -> dict:
    return {**asdict(record), "tool_calls": record.list_tool_calls()}
