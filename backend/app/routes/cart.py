from fastapi import APIRouter

from app import cart
from app.schemas import AddItemBody, QuantityBody, RecordId
from app.security import CurrentUser, Db

router = APIRouter()


@router.get("/api/cart")
def read_cart(user: CurrentUser, db: Db) -> dict:
    return cart.get_cart(db, user)


@router.post("/api/cart/items")
def add_item(body: AddItemBody, user: CurrentUser, db: Db) -> dict:
    return cart.add_item(db, user, body.dish_id, body.quantity, replace=body.replace)


@router.patch("/api/cart/items/{dish_id}")
def set_quantity(dish_id: RecordId, body: QuantityBody, user: CurrentUser, db: Db) -> dict:
    return cart.set_quantity(db, user, dish_id, body.quantity)


@router.delete("/api/cart/items/{dish_id}")
def remove_item(dish_id: RecordId, user: CurrentUser, db: Db) -> dict:
    return cart.remove_item(db, user, dish_id)
