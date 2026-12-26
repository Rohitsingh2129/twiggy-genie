import asyncio
import json
import logging
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import asdict

from langgraph.graph.state import CompiledStateGraph

from app.genie.llm import GenieError, Models
from app.genie.prompt import Profile
from app.genie.record import TurnRecord
from app.genie.tools import Turn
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
            turn.emit({"type": "done"})
        finally:
            record.duration_ms = round((time.monotonic() - started) * 1000)
            logger.info("turn %s", json.dumps(summarise(record)))
            events.put_nowait(None)

    task = asyncio.create_task(work())
    try:
        while (event := await events.get()) is not None:
            yield event
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)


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
    except Exception:
        logger.exception("The turn failed")
        code = "agent_error"
    if code and turn.is_placing:
        code = "order_unknown"
    return (code, ERRORS[code]) if code else None


def summarise(record: TurnRecord) -> dict:
    calls = [{key: it[key] for key in ("name", "ok", "duration_ms")} for it in record.tool_calls]
    return {**asdict(record), "tool_calls": calls}
