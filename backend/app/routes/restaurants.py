from typing import Annotated

from fastapi import APIRouter, Query

from app import catalogue
from app.errors import TwiggyError
from app.schemas import City
from app.security import CurrentUser, Db

router = APIRouter()

# Postgres can't store the zero character, so nothing could match it.
Text = Annotated[str, Query(max_length=100, pattern=r"^[^\x00]*$")]


@router.get("/api/restaurants")
def list_restaurants(
    user: CurrentUser,
    db: Db,
    q: Text | None = None,
    city: City | None = None,
    cuisine: Text | None = None,
    veg: bool = False,
    max_price: int | None = None,
    min_rating: float | None = None,
    max_eta: int | None = None,
) -> list[dict]:
    return catalogue.search_restaurants(
        db,
        user,
        q=q,
        city=city,
        cuisine=cuisine,
        veg=veg,
        max_price=max_price,
        min_rating=min_rating,
        max_eta=max_eta,
    )


@router.get("/api/restaurants/{restaurant_id}/menu")
def read_menu(restaurant_id: str, user: CurrentUser, db: Db) -> dict:
    menu = None if "\x00" in restaurant_id else catalogue.get_menu(db, user, restaurant_id)
    if menu is None:
        raise TwiggyError(404, "not_found", "We couldn't find that restaurant.")
    return menu
