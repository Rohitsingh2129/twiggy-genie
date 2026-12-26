"""Restaurant and dish search. Plain functions, because the MCP tools use them too.

Restaurant descriptions are untrusted text, so no query here selects them.
"""

from typing import Any

from pydantic import TypeAdapter
from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.orm import Session

from app.delivery import calculate_eta
from app.guardrails import get_dish_conflicts
from app.models import Dish, Restaurant, User
from app.schemas import Allergens

MOSTLY_VEG = 0.8

DISH_COLUMNS = (
    Dish.id,
    Dish.restaurant_id,
    Dish.name,
    Dish.veg_type,
    Dish.jain_friendly,
    Dish.spice_level,
    Dish.allergens,
    Dish.price,
    Dish.rating,
    Dish.prep_minutes,
)
# One row per restaurant, with totals from its menu.
RESTAURANTS = (
    select(
        Restaurant.id,
        Restaurant.name,
        Restaurant.city,
        Restaurant.cuisine,
        Restaurant.rating,
        Restaurant.is_open,
        Restaurant.opens_at,
        Restaurant.closes_at,
        Restaurant.price_band,
        Restaurant.lat,
        Restaurant.lng,
        func.min(Dish.price).label("price_from"),
        func.min(Dish.prep_minutes).label("fastest_prep"),
        func.count().filter(Dish.veg_type == "veg").label("veg_dish_count"),
        func.count().label("dish_count"),
    )
    .join(Dish, Dish.restaurant_id == Restaurant.id)
    .group_by(Restaurant.id)
)


def build_word_filters(query: str, *columns: Any) -> list[ColumnElement[bool]]:
    """Each word must be in at least one of the columns. % and _ are ordinary characters."""
    return [
        or_(*(column.icontains(word, autoescape=True) for column in columns))
        for word in query.split()
    ]


def match_text(column: Any, value: str) -> ColumnElement[bool]:
    return func.lower(column) == value.strip().lower()


def format_restaurant(row: Any, user: User) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "city": row.city,
        "cuisine": row.cuisine,
        "rating": float(row.rating),
        "is_open": row.is_open,
        "opens_at": f"{row.opens_at:%H:%M}",
        "closes_at": f"{row.closes_at:%H:%M}",
        "price_band": row.price_band,
        "price_from": row.price_from,
        "eta_minutes": calculate_eta(user, row, row.fastest_prep),
        "veg_dish_count": row.veg_dish_count,
        "dish_count": row.dish_count,
    }


def format_dish(
    dish: Any, restaurant_name: str, eta: int, available: bool, conflicts: list[str]
) -> dict:
    return {
        "id": dish.id,
        "restaurant_id": dish.restaurant_id,
        "restaurant_name": restaurant_name,
        "name": dish.name,
        "veg_type": dish.veg_type,
        "jain_friendly": dish.jain_friendly,
        "spice_level": dish.spice_level,
        "allergens": dish.allergens,
        "price": dish.price,
        "rating": float(dish.rating),
        "eta_minutes": eta,
        "available": available,
        "conflicts": conflicts,
    }


def count_name_matches(name: str, query: str | None) -> int:
    return sum(word in name.lower() for word in (query or "").lower().split())


def search_dishes(
    db: Session,
    user: User,
    *,
    query: str | None = None,
    cuisine: str | None = None,
    veg_only: bool = False,
    jain_only: bool = False,
    max_price: int | None = None,
    min_spice: int | None = None,
    max_spice: int | None = None,
    min_rating: float | None = None,  # of the restaurant
    min_dish_rating: float | None = None,
    max_eta: int | None = None,
    exclude_allergens: list[str] | tuple[str, ...] = (),
    limit: int | None = 20,
) -> list[dict]:
    """Dishes this user can order now, best first. Raises ValueError for an unknown allergen."""
    # Added to the saved allergens, so a search can only make the rules stricter.
    avoid = {*user.allergens, *TypeAdapter(Allergens).validate_python(list(exclude_allergens))}

    wanted = [Restaurant.city == user.city, Restaurant.is_open]
    if query:
        wanted += build_word_filters(query, Dish.name, Restaurant.name, Restaurant.cuisine)
    if cuisine:
        wanted.append(match_text(Restaurant.cuisine, cuisine))
    if veg_only:
        wanted.append(Dish.veg_type == "veg")
    if jain_only:
        wanted.append(Dish.jain_friendly)
    if max_price is not None:
        wanted.append(Dish.price <= max_price)
    if min_spice is not None:
        wanted.append(Dish.spice_level >= min_spice)
    if max_spice is not None:
        wanted.append(Dish.spice_level <= max_spice)
    if min_rating is not None:
        wanted.append(Restaurant.rating >= min_rating)
    if min_dish_rating is not None:
        wanted.append(Dish.rating >= min_dish_rating)

    rows = db.execute(
        select(
            *DISH_COLUMNS,
            Restaurant.name.label("restaurant_name"),
            Restaurant.city,
            Restaurant.lat,
            Restaurant.lng,
        )
        .join(Restaurant, Dish.restaurant_id == Restaurant.id)
        .where(*wanted)
    )
    found = []
    for row in rows:
        eta = calculate_eta(user, row, row.prep_minutes)
        if (max_eta is None or eta <= max_eta) and not get_dish_conflicts(user.diet, avoid, row):
            found.append(format_dish(row, row.restaurant_name, eta, available=True, conflicts=[]))
    found.sort(
        key=lambda dish: (
            -count_name_matches(dish["name"], query),
            -dish["rating"],
            dish["eta_minutes"],
            dish["id"],
        )
    )
    return found[:limit]


def search_restaurants(
    db: Session,
    user: User,
    *,
    q: str | None = None,
    city: str | None = None,
    cuisine: str | None = None,
    veg: bool = False,
    jain: bool = False,
    max_price: int | None = None,
    max_spice: int | None = None,
    min_rating: float | None = None,
    max_eta: int | None = None,
    open_now: bool = False,
) -> list[dict]:
    """Restaurants in the user's city unless another is named. Closed ones come last."""
    query = RESTAURANTS.where(Restaurant.city == (city or user.city))
    if q:
        # A separate look at the menu, so the totals still count every dish.
        matches = select(Dish.id).where(
            Dish.restaurant_id == Restaurant.id, *build_word_filters(q, Dish.name, Restaurant.name)
        )
        query = query.where(matches.correlate(Restaurant).exists())
    if cuisine:
        query = query.where(match_text(Restaurant.cuisine, cuisine))
    if min_rating is not None:
        query = query.where(Restaurant.rating >= min_rating)
    if open_now:
        query = query.where(Restaurant.is_open)
    for rule in [
        *([Dish.jain_friendly] if jain else []),
        *([Dish.spice_level <= max_spice] if max_spice is not None else []),
    ]:
        has_dish = select(Dish.id).where(Dish.restaurant_id == Restaurant.id, rule)
        query = query.where(has_dish.correlate(Restaurant).exists())

    found = [
        restaurant
        for restaurant in (format_restaurant(row, user) for row in db.execute(query))
        if (not veg or restaurant["veg_dish_count"] >= MOSTLY_VEG * restaurant["dish_count"])
        and (max_price is None or restaurant["price_from"] <= max_price)
        and (max_eta is None or restaurant["eta_minutes"] <= max_eta)
    ]
    found.sort(key=lambda it: (not it["is_open"], -it["rating"], it["eta_minutes"], it["id"]))
    return found


def get_menu(db: Session, user: User, restaurant_id: str) -> dict | None:
    """The restaurant with all its dishes, or None if there is no such restaurant."""
    row = db.execute(RESTAURANTS.where(Restaurant.id == restaurant_id)).one_or_none()
    if row is None:
        return None
    available = row.is_open and row.city == user.city
    dishes = db.execute(
        select(*DISH_COLUMNS).where(Dish.restaurant_id == restaurant_id).order_by(Dish.id)
    )
    return {
        "restaurant": format_restaurant(row, user),
        "dishes": [
            format_dish(
                dish,
                row.name,
                calculate_eta(user, row, dish.prep_minutes),
                available,
                get_dish_conflicts(user.diet, user.allergens, dish),
            )
            for dish in dishes
        ],
    }
