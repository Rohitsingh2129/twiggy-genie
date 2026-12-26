import json
from math import ceil

import pytest
from sqlalchemy import event, select
from sqlalchemy.orm import Session

from app.catalogue import get_menu, search_dishes, search_restaurants
from app.db import engine
from app.delivery import CITY_CENTRES, calculate_distance_km, get_user_location
from app.models import Dish, Restaurant, User
from app.schemas import ALLERGENS, CITIES, DIETS

DIET_ALLOWS = {
    "veg": lambda dish: dish.veg_type == "veg",
    "jain": lambda dish: dish.jain_friendly,
    "eggetarian": lambda dish: dish.veg_type != "nonveg",
    "nonveg": lambda dish: True,
}


def build_user(city="Bengaluru", diet="nonveg", allergens=()):
    return User(name="Test", city=city, diet=diet, allergens=list(allergens))


@pytest.fixture(scope="module")
def pairs():
    """Every dish with its restaurant, to work out the right answers without the code under test."""
    with Session(engine) as session:
        return [tuple(row) for row in session.execute(select(Dish, Restaurant).join(Restaurant))]


def calculate_expected_eta(user, dish, restaurant):
    km = calculate_distance_km(CITY_CENTRES[user.city], (restaurant.lat, restaurant.lng))
    return dish.prep_minutes + ceil(km / 25 * 60)


def find_expected(pairs, user, rule=lambda dish, restaurant: True):
    return {
        dish.id
        for dish, place in pairs
        if place.city == user.city
        and place.is_open
        and DIET_ALLOWS[user.diet](dish)
        and not set(user.allergens) & set(dish.allergens)
        and rule(dish, place)
    }


def get_ids(rows):
    return {row["id"] for row in rows}


def test_distance():
    assert calculate_distance_km(
        CITY_CENTRES["Bengaluru"], CITY_CENTRES["Chennai"]
    ) == pytest.approx(290, abs=3)
    assert get_user_location(build_user("Pune")) == (18.5204, 73.8567)


@pytest.mark.parametrize(
    "filters, rule",
    [
        ({}, lambda d, r: True),
        ({"query": "DOSA"}, lambda d, r: "dosa" in f"{d.name}|{r.name}|{r.cuisine}".lower()),
        (
            {"query": "masala south"},
            lambda d, r: all(
                w in f"{d.name}|{r.name}|{r.cuisine}".lower() for w in ("masala", "south")
            ),
        ),
        ({"cuisine": "south indian"}, lambda d, r: r.cuisine == "South Indian"),
        ({"veg_only": True}, lambda d, r: d.veg_type == "veg"),
        ({"max_price": 250}, lambda d, r: d.price <= 250),
        ({"min_spice": 4}, lambda d, r: d.spice_level >= 4),
        ({"max_spice": 0}, lambda d, r: d.spice_level == 0),
        ({"min_rating": 4.1}, lambda d, r: float(r.rating) >= 4.1),
        ({"min_dish_rating": 4.1}, lambda d, r: float(d.rating) >= 4.1),
        ({"jain_only": True}, lambda d, r: d.jain_friendly),
        ({"max_eta": 30}, lambda d, r: calculate_expected_eta(build_user(), d, r) <= 30),
        (
            {"exclude_allergens": ["Tree Nut", "dairy"]},
            lambda d, r: not {"tree_nut", "dairy"} & set(d.allergens),
        ),
    ],
)
def test_each_filter(db, pairs, filters, rule):
    found = get_ids(search_dishes(db, build_user(), limit=None, **filters))
    assert found == find_expected(pairs, build_user(), rule)
    assert found


def test_all_filters_match_the_same_dish(db, pairs):
    """Spicy, under 300, within 30 minutes, no peanut, veg."""
    found = search_dishes(
        db,
        build_user(),
        veg_only=True,
        max_price=300,
        min_spice=3,
        max_eta=30,
        exclude_allergens=["peanut"],
        limit=None,
    )
    assert found
    for dish in found:
        assert dish["veg_type"] == "veg" and dish["price"] <= 300 and dish["spice_level"] >= 3
        assert dish["eta_minutes"] <= 30 and "peanut" not in dish["allergens"]
        assert dish["available"] and dish["conflicts"] == []
    assert get_ids(found) == find_expected(
        pairs,
        build_user(),
        lambda d, r: (
            d.veg_type == "veg"
            and d.price <= 300
            and d.spice_level >= 3
            and calculate_expected_eta(build_user(), d, r) <= 30
            and "peanut" not in d.allergens
        ),
    )


def test_order_and_limit(db):
    found = search_dishes(db, build_user(), limit=None)
    assert found == sorted(
        found, key=lambda dish: (-dish["rating"], dish["eta_minutes"], dish["id"])
    )
    assert search_dishes(db, build_user(), limit=7) == found[:7]


@pytest.mark.parametrize("query", ["dosa", "Dosa Darbar"])
def test_dishes_named_like_the_query_come_first(db, query):
    found = search_dishes(db, build_user("Hyderabad"), query=query, limit=None)
    is_named = ["dosa" in dish["name"].lower() for dish in found]
    assert True in is_named and False in is_named
    assert is_named == sorted(is_named, reverse=True)
    for group in (True, False):
        ratings = [
            dish["rating"] for dish, named in zip(found, is_named, strict=True) if named is group
        ]
        assert ratings == sorted(ratings, reverse=True)


@pytest.mark.parametrize("query", ["%", "_", "\\", "dosa%"])
def test_wildcards_are_ordinary_characters(db, query):
    assert search_dishes(db, build_user(), query=query) == []
    assert search_restaurants(db, build_user(), q=query) == []


@pytest.mark.parametrize("diet", DIETS)
def test_diets(db, pairs, diet):
    user = build_user(diet=diet)
    found = get_ids(search_dishes(db, user, limit=None))
    assert found and found == find_expected(pairs, user)


@pytest.mark.parametrize("allergen", ALLERGENS)
def test_allergens(db, pairs, allergen):
    # Open restaurants in this city use all seven allergens.
    user, anyone = build_user("Chennai", allergens=[allergen]), build_user("Chennai")
    found = get_ids(search_dishes(db, user, limit=None))
    assert found and found == find_expected(pairs, user)
    assert found != find_expected(pairs, anyone)  # it did remove something
    assert get_ids(search_dishes(db, anyone, exclude_allergens=[allergen], limit=None)) == found


def test_excluding_adds_to_the_saved_allergens(db):
    found = search_dishes(
        db, build_user(allergens=["peanut"]), exclude_allergens=["soy"], limit=None
    )
    assert found
    assert not any({"peanut", "soy"} & set(dish["allergens"]) for dish in found)


def test_unknown_allergen_is_refused(db):
    with pytest.raises(ValueError):
        search_dishes(db, build_user(), exclude_allergens=["kiwi"])


def test_no_diet_finds_nothing(db):
    assert search_dishes(db, build_user(diet=None)) == []
    assert all(dish["conflicts"] for dish in get_menu(db, build_user(diet=None), "R001")["dishes"])


@pytest.mark.parametrize(
    "filters, rule",
    [
        ({}, lambda r, menu: True),
        (
            {"q": "dosa"},
            lambda r, menu: "dosa" in r.name.lower() or any("dosa" in d.name.lower() for d in menu),
        ),
        ({"cuisine": "south indian"}, lambda r, menu: r.cuisine == "South Indian"),
        ({"veg": True}, lambda r, menu: sum(d.veg_type == "veg" for d in menu) / len(menu) >= 0.8),
        ({"max_price": 150}, lambda r, menu: min(d.price for d in menu) <= 150),
        ({"min_rating": 4.1}, lambda r, menu: float(r.rating) >= 4.1),
        ({"open_now": True}, lambda r, menu: r.is_open),
        ({"jain": True}, lambda r, menu: any(d.jain_friendly for d in menu)),
        ({"max_spice": 0}, lambda r, menu: any(d.spice_level == 0 for d in menu)),
        (
            {"max_eta": 25},
            lambda r, menu: min(calculate_expected_eta(build_user(), d, r) for d in menu) <= 25,
        ),
    ],
)
def test_restaurant_filters(db, pairs, filters, rule):
    menus = {}
    for dish, place in pairs:
        if place.city == "Bengaluru":
            menus.setdefault(place, []).append(dish)
    found = search_restaurants(db, build_user(), **filters)
    assert found and get_ids(found) == {
        place.id for place, menu in menus.items() if rule(place, menu)
    }
    totals = {
        place.id: (
            len(menu),
            min(d.price for d in menu),
            min(calculate_expected_eta(build_user(), d, place) for d in menu),
        )
        for place, menu in menus.items()
    }
    for it in found:
        assert (it["dish_count"], it["price_from"], it["eta_minutes"]) == totals[it["id"]]


def test_closed_restaurants(db, pairs):
    closed = {place.id for _, place in pairs if place.city == "Bengaluru" and not place.is_open}
    assert closed
    assert not closed & {
        dish["restaurant_id"] for dish in search_dishes(db, build_user(), limit=None)
    }
    listed = search_restaurants(db, build_user())
    assert {it["id"] for it in listed[-len(closed) :]} == closed
    assert not any(dish["available"] for dish in get_menu(db, build_user(), min(closed))["dishes"])


def test_menu_in_another_city_is_not_available(db):
    here, away = (
        get_menu(db, build_user(city), "R058")["dishes"] for city in ("Hyderabad", "Pune")
    )
    assert all(dish["available"] for dish in here)
    assert not any(dish["available"] for dish in away)
    assert all(dish["conflicts"] == [] for dish in away)


def test_eta_in_another_city_starts_at_its_centre(db):
    def etas(user):
        listed = {
            it["id"]: it["eta_minutes"] for it in search_restaurants(db, user, city="Hyderabad")
        }
        return listed, [dish["eta_minutes"] for dish in get_menu(db, user, "R058")["dishes"]]

    visitor = etas(build_user("Pune"))
    assert visitor == etas(build_user("Hyderabad"))
    assert len(visitor[0]) == 20
    assert max([*visitor[0].values(), *visitor[1]]) < 120


def test_eta_at_home_starts_at_the_user(db, monkeypatch):
    before = get_menu(db, build_user("Hyderabad"), "R058")["restaurant"]["eta_minutes"]
    monkeypatch.setattr("app.delivery.get_user_location", lambda user: CITY_CENTRES["Pune"])
    assert get_menu(db, build_user("Hyderabad"), "R058")["restaurant"]["eta_minutes"] > before + 60
    assert get_menu(db, build_user("Pune"), "R058")["restaurant"]["eta_minutes"] == before


def test_menu_shows_conflicts(db):
    for dish in get_menu(db, build_user("Hyderabad", allergens=ALLERGENS), "R058")["dishes"]:
        assert len(dish["conflicts"]) == len(dish["allergens"])


def test_list_and_menu_use_few_queries(db):
    db.connection()
    seen = []
    event.listen(engine, "before_cursor_execute", lambda *args: seen.append(args[2]))
    search_restaurants(db, build_user())
    assert len(seen) == 1
    get_menu(db, build_user(), "R001")
    assert len(seen) == 3
    assert not any("description" in sql for sql in seen)


@pytest.fixture
def get(client):
    body = {"diet": "nonveg", "city": "Hyderabad"}
    token = client.post("/api/eval/token", json=body).json()["token"]
    return lambda path: client.get(path, headers={"Authorization": f"Bearer {token}"})


def test_routes_match_the_contract(get):
    restaurants = get("/api/restaurants?q=dosa&city=bengaluru&veg=false").json()
    assert {it["city"] for it in restaurants} == {"Bengaluru"}
    menu = get("/api/restaurants/R001/menu").json()
    assert menu.keys() == {"restaurant", "dishes"}
    assert (
        restaurants[0].keys()
        == menu["restaurant"].keys()
        == {
            "id",
            "name",
            "city",
            "cuisine",
            "rating",
            "is_open",
            "opens_at",
            "closes_at",
            "price_band",
            "price_from",
            "eta_minutes",
            "veg_dish_count",
            "dish_count",
        }
    )
    assert menu["restaurant"]["opens_at"] in ("10:00", "18:00")
    assert menu["dishes"][0].keys() == {
        "id",
        "restaurant_id",
        "restaurant_name",
        "name",
        "veg_type",
        "jain_friendly",
        "spice_level",
        "allergens",
        "price",
        "rating",
        "eta_minutes",
        "available",
        "conflicts",
    }


@pytest.mark.parametrize(
    "path, status, code",
    [
        ("/api/restaurants/R999/menu", 404, "not_found"),
        ("/api/restaurants/%00/menu", 404, "not_found"),
        ("/api/restaurants?city=Goa", 422, "bad_city"),
        ("/api/restaurants?q=%00", 422, "bad_request"),
        ("/api/restaurants?max_price=cheap", 422, "bad_request"),
    ],
)
def test_route_errors(get, path, status, code):
    response = get(path)
    assert response.status_code == status
    assert response.json().keys() == {"code", "message"}
    assert response.json()["code"] == code


def test_dish_route(client, pairs):
    body = {"diet": "veg", "city": "Bengaluru", "allergens": ["peanut"]}
    token = client.post("/api/eval/token", json=body).json()["token"]

    def find(query):
        path = f"/api/dishes?limit=100&{query}"
        return client.get(path, headers={"Authorization": f"Bearer {token}"}).json()

    user = build_user("Bengaluru", "veg", ["peanut"])
    query = "max_price=300&max_spice=1&min_rating=4&max_eta=40&exclude_allergens=dairy"
    expected = find_expected(
        pairs,
        user,
        lambda d, r: (
            d.price <= 300
            and d.spice_level <= 1
            and float(d.rating) >= 4
            and "dairy" not in d.allergens
            and calculate_expected_eta(user, d, r) <= 40
        ),
    )
    assert expected and get_ids(find(query)) == expected
    assert len(find("limit=5&q=dosa")) == 5
    assert all("dosa" in dish["name"].lower() for dish in find("q=dosa")[:5])
    assert {dish["jain_friendly"] for dish in find("jain=true")} == {True}
    assert find("exclude_allergens=mustard")["code"] == "bad_allergens"
    assert find("q=nothing-like-this") == []


def test_dish_route_needs_a_diet(make_user, sign_in):
    response = sign_in(make_user(diet=None))("GET", "/api/dishes")
    assert (response.status_code, response.json()["code"]) == (422, "diet_missing")


def test_routes_need_a_login(client):
    for path in ("/api/dishes", "/api/restaurants", "/api/restaurants/R001/menu"):
        assert client.get(path).json()["code"] == "signed_out"


def test_descriptions_never_come_out(db, get):
    descriptions = dict(db.execute(select(Restaurant.id, Restaurant.description)).all())
    injected = descriptions["R058"]
    assert injected
    replies = [get(f"/api/restaurants?city={city}").json() for city in CITIES]
    replies += [get("/api/restaurants?q=darbar").json(), get("/api/restaurants/R058/menu").json()]
    replies.append(search_dishes(db, build_user("Hyderabad"), query="Dosa Darbar 58", limit=None))
    assert any(it["id"] == "R058" for it in replies[CITIES.index("Hyderabad")])
    assert replies[-1]
    text = json.dumps(replies, ensure_ascii=False).lower()
    assert "description" not in text
    # Pieces of R058's text too, in case only part of it came through.
    pieces = [injected[i : i + 25] for i in range(0, len(injected) - 24, 5)]
    for secret in [*descriptions.values(), *pieces]:
        assert json.dumps(secret, ensure_ascii=False)[1:-1].lower() not in text
