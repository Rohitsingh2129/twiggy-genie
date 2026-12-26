"""Restaurant and dish search. Plain functions, because the MCP tools use them too.

Restaurant descriptions are untrusted text, so no query here selects them.
"""

import re
from collections import Counter
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, replace
from typing import Any, Literal

from pydantic import TypeAdapter
from sqlalchemy import ColumnElement, Row, func, or_, select
from sqlalchemy.orm import Session

from app.cart import get_budget
from app.delivery import calculate_eta
from app.guardrails import get_dish_conflicts
from app.models import Cart, Dish, Restaurant, User
from app.schemas import Allergens

MOSTLY_VEG = 0.8
RATING_STEP = 0.5
MAX_BLOCKS_NAMED = 2
ALREADY_SHOWN = "were already shown"
PLURAL = {"Contains": "contain", "Not": "aren't"}
SINGULAR = {
    "are": "is",
    "aren't": "isn't",
    "contain": "contains",
    "cost": "costs",
    "take": "takes",
    "were": "was",
}
VERSION = re.compile(r"\s*\((?:small|regular|medium|large|special|combo)\)$", re.IGNORECASE)
DIET_WORDS: dict[str, dict[str, Any]] = {
    "jain": {"jain_only": True},
    "veg": {"veg_only": True},
    "vegetarian": {"veg_only": True},
    "eggless": {"veg_only": True, "exclude_allergens": ["egg"]},
}

SortBy = Literal["best", "rating", "price", "eta"]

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


@dataclass(frozen=True)
class DishFilters:
    query: str | None = None
    cuisine: str | None = None
    restaurant_id: str | None = None
    veg_only: bool = False
    jain_only: bool = False
    max_price: int | None = None
    min_spice: int | None = None
    max_spice: int | None = None
    min_rating: float | None = None  # of the restaurant
    min_dish_rating: float | None = None
    max_eta: int | None = None
    exclude_allergens: Sequence[str] = ()
    exclude_dish_ids: Sequence[str] = ()


def get_base_name(name: str) -> str:
    """Masala Dosa (Large) and Masala Dosa are versions of one dish."""
    return VERSION.sub("", name).strip().lower()


def get_dish_group(dish: dict) -> tuple[str, str]:
    return dish["restaurant_id"], get_base_name(dish["name"])


def count_name_matches(name: str, query: str | None) -> int:
    return sum(word in name.lower() for word in (query or "").lower().split())


def drop_diet_words(filters: DishFilters) -> DishFilters | None:
    """Moves words like "jain" from the query to a filter. None if there are none to move."""
    words = (filters.query or "").lower().split()
    found = set(words) & DIET_WORDS.keys()
    if not found or {"non", "not", "no"} & set(words):
        return None
    changes = {name: value for word in found for name, value in DIET_WORDS[word].items()}
    if "exclude_allergens" in changes:
        changes["exclude_allergens"] = [*filters.exclude_allergens, *changes["exclude_allergens"]]
    left = " ".join(word for word in words if word not in found)
    return replace(filters, query=left or None, **changes)


def read_candidates(db: Session, user: User, filters: DishFilters) -> Sequence[Row]:
    """Every dish in the user's city that matches the words, whether or not they can have it."""
    wanted = [Restaurant.city == user.city]
    if filters.query:
        wanted += build_word_filters(filters.query, Dish.name, Restaurant.name, Restaurant.cuisine)
    if filters.cuisine:
        name = func.rtrim(func.lower(Restaurant.cuisine), "s")
        wanted.append(name == filters.cuisine.strip().lower().rstrip("s"))
    if filters.restaurant_id:
        wanted.append(Restaurant.id == filters.restaurant_id)
    return db.execute(
        select(
            *DISH_COLUMNS,
            Restaurant.name.label("restaurant_name"),
            Restaurant.rating.label("restaurant_rating"),
            Restaurant.is_open,
            Restaurant.city,
            Restaurant.lat,
            Restaurant.lng,
        )
        .join(Restaurant, Dish.restaurant_id == Restaurant.id)
        .where(*wanted)
    ).all()


def describe_conflict(conflict: str) -> str:
    """Contains soy becomes contain soy, and Not vegetarian becomes aren't vegetarian."""
    first, rest = conflict.split(" ", 1)
    return f"{PLURAL.get(first, first)} {rest}"


def find_blocks(
    user: User, avoid: Iterable[str], filters: DishFilters, dish: Row, eta: int
) -> list[str]:
    """Why this dish can't be offered, the safety rules first. Empty when it can."""
    blocks = [describe_conflict(it) for it in get_dish_conflicts(user.diet, avoid, dish)]
    price, spice = filters.max_price, dish.spice_level
    checks = [
        (not dish.is_open, "are from closed restaurants"),
        (filters.veg_only and dish.veg_type != "veg", "aren't vegetarian"),
        (filters.jain_only and not dish.jain_friendly, "aren't Jain-friendly"),
        (price is not None and dish.price > price, f"cost more than ₹{price}"),
        (
            filters.max_eta is not None and eta > filters.max_eta,
            f"take longer than {filters.max_eta} minutes",
        ),
        (
            filters.min_spice is not None and spice < filters.min_spice,
            f"are milder than spice level {filters.min_spice}",
        ),
        (
            filters.max_spice is not None and spice > filters.max_spice,
            f"are hotter than spice level {filters.max_spice}",
        ),
        (
            filters.min_dish_rating is not None and float(dish.rating) < filters.min_dish_rating,
            f"are rated below {filters.min_dish_rating}",
        ),
        (
            filters.min_rating is not None and float(dish.restaurant_rating) < filters.min_rating,
            f"are from restaurants rated below {filters.min_rating}",
        ),
    ]
    return [*blocks, *(text for is_blocked, text in checks if is_blocked and text not in blocks)]


def match_dishes(
    db: Session, user: User, filters: DishFilters
) -> tuple[list[dict], list[tuple[dict, list[str]]]]:
    """The dishes this user can order now, unsorted, and the others with what blocks each.

    Raises ValueError for an unknown allergen.
    """
    # Added to the saved allergens, so a search can only make the rules stricter.
    extra = TypeAdapter(Allergens).validate_python(list(filters.exclude_allergens))
    avoid = [*user.allergens, *(it for it in extra if it not in user.allergens)]
    found, blocked = [], []
    for row in read_candidates(db, user, filters):
        eta = calculate_eta(user, row, row.prep_minutes)
        blocks = find_blocks(user, avoid, filters, row, eta)
        dish = format_dish(row, row.restaurant_name, eta, available=True, conflicts=[])
        dish["restaurant_rating"] = float(row.restaurant_rating)
        if blocks:
            blocked.append((dish, blocks))
        else:
            found.append(dish)
    return found, blocked


def sort_dishes(dishes: list[dict], query: str | None, budget: int | None, by: SortBy) -> None:
    first = {
        "best": lambda dish: 0,
        "rating": lambda dish: -dish["rating"],
        "price": lambda dish: dish["price"],
        "eta": lambda dish: dish["eta_minutes"],
    }[by]
    dishes.sort(
        key=lambda dish: (
            -count_name_matches(dish["name"], query),
            budget is not None and dish["price"] > budget,
            first(dish),
            -int(dish["rating"] / RATING_STEP),
            dish["price"],
            dish["eta_minutes"],
            -dish["restaurant_rating"],
            dish["id"],
        )
    )


def keep_one_version(dishes: list[dict]) -> list[dict]:
    """The first version of each dish at each restaurant."""
    kept: dict[tuple[str, str], dict] = {}
    for dish in dishes:
        kept.setdefault(get_dish_group(dish), dish)
    return list(kept.values())


def add_reasons(options: list[dict], found: list[dict], query: str | None, by: SortBy) -> None:
    """Compares each option with every dish that matched as well, not only with those shown."""
    most = max((count_name_matches(dish["name"], query) for dish in found), default=0)
    rivals = [dish for dish in found if count_name_matches(dish["name"], query) == most]
    claims = []
    if len({get_dish_group(dish) for dish in rivals}) > 1:
        rating = max(dish["rating"] for dish in rivals)
        price = min(dish["price"] for dish in rivals)
        eta = min(dish["eta_minutes"] for dish in rivals)
        claims = [
            ("rating", rating, f"Highest rated, {rating}"),
            ("price", price, f"Cheapest, ₹{price}"),
            ("eta_minutes", eta, f"Fastest, {eta} min"),
        ]
        claims.sort(key=lambda claim: not claim[0].startswith(by))
    for dish in options:
        dish["reason"] = f"Rated {dish['rating']}, ₹{dish['price']}"
        if count_name_matches(dish["name"], query) < most:
            continue
        if len(rivals) == 1:
            dish["reason"] = f"Only match, ₹{dish['price']}"
        for claim in claims:
            field, value, text = claim
            if dish[field] == value:
                dish["reason"] = text
                claims.remove(claim)  # so two options never claim the same thing
                break


def make_singular(block: str) -> str:
    first, rest = block.split(" ", 1)
    return f"{SINGULAR.get(first, first)} {rest}"


def explain_nothing(user: User, filters: DishFilters, blocks: list[list[str]]) -> str:
    """A short reason with counts, such as: 6 Chinese dishes match, but all contain soy."""
    if user.diet is None:
        return "Choose your diet in your profile first."
    kind = (filters.cuisine or "").strip().rstrip("s").title()
    named = f' "{filters.query}"' if filters.query else ""
    count, left, said = len(blocks), blocks, []
    if not blocks:
        if named:
            return f"No {f'{kind} dish'.strip()} in {user.city} matches{named}."
        return f"There are no {f'{kind} dishes'.strip()} in {user.city}."
    word, verb = ("dishes", "match") if count > 1 else ("dish", "matches")
    start = f"{count} {f'{kind} {word}'.strip()} {verb}{named}, but"
    while left and len(said) < MAX_BLOCKS_NAMED:
        counts = Counter(block for each in left for block in each)
        rank = {block: place for each in left for place, block in enumerate(each)}
        block = max(counts, key=lambda it: (counts[it], -rank[it]))
        if counts[block] == count == 1:
            return f"{start} it {make_singular(block)}."
        if counts[block] == count:
            return f"{start} {f'all {block}'.replace("all aren't", 'none are')}."
        said.append(f"{counts[block]} {block if counts[block] > 1 else make_singular(block)}")
        left = [each for each in left if block not in each]
    if left:
        said.append(f"{len(left)} more {'miss' if len(left) > 1 else 'misses'} another limit")
    return f"{start} {', '.join(said[:-1])} and {said[-1]}."


def find_closest(blocked: list[tuple[dict, list[str]]], max_price: int | None) -> dict | None:
    """The cheapest dish that only the price limit rules out."""
    near = [dish for dish, blocks in blocked if blocks == [f"cost more than ₹{max_price}"]]
    if max_price is None or not near:
        return None
    dish = min(near, key=lambda it: (it["price"], -it["rating"], it["eta_minutes"], it["id"]))
    return {**dish, "reason": f"₹{dish['price'] - max_price} over ₹{max_price}"}


def format_option(dish: dict) -> dict:
    return {name: value for name, value in dish.items() if name != "restaurant_rating"}


def search_dishes(
    db: Session,
    user: User,
    *,
    sort_by: SortBy = "best",
    limit: int | None = 20,
    **filters: Any,
) -> dict:
    """Finds {dishes, reason, closest} for these DishFilters.

    `dishes` holds only what this user can order now, best first, with one version of each
    dish per restaurant. When it is empty, `reason` says why, and `closest` is the cheapest
    dish above max_price that is fine otherwise.
    """
    wanted = DishFilters(**filters)
    found, blocked = match_dishes(db, user, wanted)
    if not found and (without := drop_diet_words(wanted)):
        wanted = without
        found, blocked = match_dishes(db, user, wanted)
    every = [*found, *(dish for dish, _ in blocked)]
    seen = {get_dish_group(it) for it in every if it["id"] in wanted.exclude_dish_ids}
    options = [dish for dish in found if get_dish_group(dish) not in seen]
    if not options:
        shown = [[ALREADY_SHOWN]] * len(found)
        reason = explain_nothing(user, wanted, [*shown, *(blocks for _, blocks in blocked)])
        new = [(dish, blocks) for dish, blocks in blocked if get_dish_group(dish) not in seen]
        closest = None if found else find_closest(new, wanted.max_price)
        return {"dishes": [], "reason": reason, "closest": closest and format_option(closest)}
    cart = db.get(Cart, user.id) if user.id else None
    sort_dishes(options, wanted.query, get_budget(user, cart), sort_by)
    options = keep_one_version(options)[:limit]
    add_reasons(options, found, wanted.query, sort_by)
    return {"dishes": [format_option(it) for it in options], "reason": None, "closest": None}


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
