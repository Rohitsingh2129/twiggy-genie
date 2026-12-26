from fastapi import APIRouter

from app import ordering
from app.schemas import PlaceBody
from app.security import CurrentUser, Db

router = APIRouter()


@router.post("/api/checkout/preview")
def preview_order(user: CurrentUser, db: Db) -> dict:
    return ordering.preview_order(db, user)


@router.post("/api/checkout/place")
def place_order(body: PlaceBody, user: CurrentUser, db: Db) -> dict:
    return ordering.place_order(db, user, body.confirmation_id)
