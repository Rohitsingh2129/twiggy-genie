from typing import Annotated

from fastapi import APIRouter, Query

from app import catalogue
from app.errors import TwiggyError
from app.schemas import Allergens, City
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
    jain: bool = False,
    max_price: int | None = None,
    max_spice: int | None = None,
    min_rating: float | None = None,
    max_eta: int | None = None,
    open_now: bool = False,
) -> list[dict]:
    return catalogue.search_restaurants(
        db,
        user,
        q=q,
        city=city,
        cuisine=cuisine,
        veg=veg,
        jain=jain,
        max_price=max_price,
        max_spice=max_spice,
        min_rating=min_rating,
        max_eta=max_eta,
        open_now=open_now,
    )


@router.get("/api/dishes")
def list_dishes(
    user: CurrentUser,
    db: Db,
    exclude_allergens: Annotated[Allergens, Query()] = [],  # noqa: B006
    q: Text | None = None,
    cuisine: Text | None = None,
    veg: bool = False,
    jain: bool = False,
    max_price: int | None = None,
    min_spice: int | None = None,
    max_spice: int | None = None,
    min_rating: float | None = None,
    min_restaurant_rating: float | None = None,
    max_eta: int | None = None,
    sort_by: catalogue.SortBy = "best",
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> list[dict]:
    if user.diet is None:
        raise TwiggyError(422, "diet_missing", "Choose your diet in your profile first.")
    found = catalogue.search_dishes(
        db,
        user,
        query=q,
        cuisine=cuisine,
        veg_only=veg,
        jain_only=jain,
        max_price=max_price,
        min_spice=min_spice,
        max_spice=max_spice,
        min_rating=min_restaurant_rating,
        min_dish_rating=min_rating,
        max_eta=max_eta,
        exclude_allergens=exclude_allergens,
        sort_by=sort_by,
        limit=limit,
    )
    return found["dishes"]


@router.get("/api/restaurants/{restaurant_id}/menu")
def read_menu(restaurant_id: str, user: CurrentUser, db: Db) -> dict:
    menu = None if "\x00" in restaurant_id else catalogue.get_menu(db, user, restaurant_id)
    if menu is None:
        raise TwiggyError(404, "not_found", "We couldn't find that restaurant.")
    return menu
