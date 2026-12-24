"""Reading and cancelling only. Previews and new orders happen in the chat, through the agent."""

from fastapi import APIRouter

from app import ordering
from app.schemas import RecordId
from app.security import CurrentUser, Db

router = APIRouter()


@router.get("/api/orders")
def list_orders(user: CurrentUser, db: Db) -> list[dict]:
    return ordering.list_orders(db, user)


@router.get("/api/orders/{order_id}")
def read_order(order_id: RecordId, user: CurrentUser, db: Db) -> dict:
    return ordering.get_order(db, user, order_id)


@router.post("/api/orders/{order_id}/cancel")
def cancel_order(order_id: RecordId, user: CurrentUser, db: Db) -> dict:
    return ordering.cancel_order(db, user, order_id)
