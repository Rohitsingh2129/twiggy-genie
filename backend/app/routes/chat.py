import json
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from langgraph.graph.state import CompiledStateGraph
from sqlalchemy.orm import Session

from app import cart
from app.genie.limits import change_limit, find_limit, removes_limit
from app.genie.llm import Models, get_models
from app.genie.prompt import Profile
from app.genie.record import TurnRecord
from app.genie.turn import run_turn
from app.models import Cart, User
from app.schemas import ChatBody
from app.security import CurrentUser, Db

router = APIRouter()


def get_graph(request: Request) -> CompiledStateGraph:
    return request.app.state.genie


def format_event(name: str, data: dict) -> str:
    return f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def raise_cart_budget(db: Session, user: User, message: str) -> dict | None:
    """Applies a higher price limit the user typed, or none, to a cart with a lower budget.

    Genie's tools can only lower the budget. The saved one still asks for a second yes.
    """
    saved = db.get(Cart, user.id)
    limit = find_limit(message) or change_limit(message, saved and saved.budget)
    if limit is None and not removes_limit(message):
        return None
    if limit and user.default_budget and limit >= user.default_budget:
        limit = None
    if saved is None or saved.budget is None or (limit and limit <= saved.budget):
        return None
    return cart.set_budget(db, user, limit)


async def format_events(
    events: AsyncIterator[dict], record: TurnRecord, shows_usage: bool, new_cart: dict | None
) -> AsyncIterator[str]:
    if new_cart:
        yield format_event("cart", {"cart": new_cart})
    async for event in events:
        data = {name: value for name, value in event.items() if name != "type"}
        if shows_usage and event["type"] == "done":
            data["usage"] = record.get_usage()
        yield format_event(event["type"], data)


@router.post("/api/chat")
def chat(
    body: ChatBody,
    request: Request,
    user: CurrentUser,
    db: Db,
    graph: Annotated[CompiledStateGraph, Depends(get_graph)],
    models: Annotated[Models, Depends(get_models)],
) -> StreamingResponse:
    profile = Profile(user.id, user.city, user.diet, list(user.allergens), user.default_budget)
    shows_usage = user.email is None
    new_cart = raise_cart_budget(db, user, body.message)
    db.commit()
    record = TurnRecord()
    events = run_turn(
        graph,
        models,
        profile,
        token=request.headers["Authorization"].split(" ", 1)[1],
        conversation_id=body.conversation_id,
        message=body.message,
        shown_preview=body.shown_preview.model_dump() if body.shown_preview else None,
        is_disconnected=request.is_disconnected,
        record=record,
    )
    headers = {"Cache-Control": "no-store", "X-Accel-Buffering": "no"}
    return StreamingResponse(
        format_events(events, record, shows_usage, new_cart),
        media_type="text/event-stream",
        headers=headers,
    )
