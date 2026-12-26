import json
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from langgraph.graph.state import CompiledStateGraph

from app.genie.llm import Models, get_models
from app.genie.prompt import Profile
from app.genie.turn import run_turn
from app.schemas import ChatBody
from app.security import CurrentUser, Db

router = APIRouter()


def get_graph(request: Request) -> CompiledStateGraph:
    return request.app.state.genie


async def format_events(events: AsyncIterator[dict]) -> AsyncIterator[str]:
    async for event in events:
        data = {name: value for name, value in event.items() if name != "type"}
        yield f"event: {event['type']}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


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
    db.commit()
    events = run_turn(
        graph,
        models,
        profile,
        token=request.headers["Authorization"].split(" ", 1)[1],
        conversation_id=body.conversation_id,
        message=body.message,
        shown_preview=body.shown_preview.model_dump() if body.shown_preview else None,
        is_disconnected=request.is_disconnected,
    )
    headers = {"Cache-Control": "no-store", "X-Accel-Buffering": "no"}
    return StreamingResponse(format_events(events), media_type="text/event-stream", headers=headers)
