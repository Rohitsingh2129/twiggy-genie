import json
import re
from math import ceil

import pytest
from sqlalchemy import event, select
from sqlalchemy.orm import Session

from app import cart
from app.catalogue import (
    DishFilters,
    explain_nothing,
    get_dish_group,
    get_menu,
    match_dishes,
    search_dishes,
    search_restaurants,
)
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


def find_all(db, user, **filters):
    """Every version of every dish, before the ranking keeps one of each."""
    return match_dishes(db, user, DishFilters(**filters))[0]


def find_options(db, user, **filters):
    return search_dishes(db, user, **{"limit": None, **filters})["dishes"]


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
    found = get_ids(find_all(db, build_user(), **filters))
    assert found == find_expected(pairs, build_user(), rule)
    assert found


def test_all_filters_match_the_same_dish(db, pairs):
    """Spicy, under 300, within 30 minutes, no peanut, veg."""
    filters = {"max_price": 300, "min_spice": 3, "max_eta": 30, "exclude_allergens": ["peanut"]}
    found = find_all(db, build_user(), veg_only=True, **filters)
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


def get_place_ratings(pairs):
    return {place.id: float(place.rating) for _, place in pairs}


@pytest.mark.parametrize("sort_by", ["best", "rating", "price", "eta"])
@pytest.mark.parametrize("budget", [None, 250])
def test_ranking(db, pairs, make_user, sort_by, budget):
    user, places = make_user(default_budget=budget), get_place_ratings(pairs)
    found = find_options(db, user, query="dosa", sort_by=sort_by)

    def get_rank(dish):
        first = {
            "best": 0,
            "rating": -dish["rating"],
            "price": dish["price"],
            "eta": dish["eta_minutes"],
        }
        return (
            "dosa" not in dish["name"].lower(),
            budget is not None and dish["price"] > budget,
            first[sort_by],
            -(dish["rating"] // 0.5),
            dish["price"],
            dish["eta_minutes"],
            -places[dish["restaurant_id"]],
            dish["id"],
        )

    assert len(found) > 5 and found == sorted(found, key=get_rank)
    assert find_options(db, user, query="dosa", sort_by=sort_by, limit=5) == found[:5]


def test_the_cart_budget_ranks_too(db, make_user):
    user = make_user()
    cart.set_budget(db, user, 200)
    is_over = [dish["price"] > 200 for dish in find_options(db, user)]
    assert True in is_over and False in is_over and is_over == sorted(is_over)


def test_one_version_of_a_dish_per_restaurant(db):
    found = find_options(db, build_user())
    sizes = r"\s*\((Regular|Large|Special|Combo)\)$"
    kept = [(dish["restaurant_id"], re.sub(sizes, "", dish["name"])) for dish in found]
    assert len(kept) == len(set(kept)) < len(find_all(db, build_user()))
    everything = {
        (dish["restaurant_id"], re.sub(sizes, "", dish["name"]))
        for dish in find_all(db, build_user())
    }
    assert set(kept) == everything


@pytest.mark.parametrize("sort_by", ["best", "rating", "price", "eta"])
@pytest.mark.parametrize("query", [None, "dosa", "khichdi"])
def test_reasons_are_true(db, sort_by, query):
    user = build_user("Hyderabad")
    everything = find_all(db, user, query=query)
    if query:
        everything = [dish for dish in everything if query in dish["name"].lower()]
    options = find_options(db, user, query=query, sort_by=sort_by, limit=5)
    reasons = [dish["reason"] for dish in options]
    for dish in options:
        reason = dish["reason"]
        if reason.startswith("Highest rated"):
            assert reason == f"Highest rated, {dish['rating']}"
            assert dish["rating"] == max(it["rating"] for it in everything)
        elif reason.startswith("Cheapest"):
            assert reason == f"Cheapest, ₹{dish['price']}"
            assert dish["price"] == min(it["price"] for it in everything)
        elif reason.startswith("Fastest"):
            assert reason == f"Fastest, {dish['eta_minutes']} min"
            assert dish["eta_minutes"] == min(it["eta_minutes"] for it in everything)
        else:
            assert reason == f"Rated {dish['rating']}, ₹{dish['price']}"
    firsts = {"rating": "Highest rated", "price": "Cheapest", "eta": "Fastest"}
    assert options[0]["reason"].startswith(firsts.get(sort_by, ""))
    starts = [reason.split(",")[0] for reason in reasons if not reason.startswith("Rated")]
    assert len(starts) == len(set(starts))


def test_shown_dishes_are_left_out_with_their_other_sizes(db):
    user = build_user("Hyderabad")
    first = find_options(db, user, query="dosa", limit=5)
    second = find_options(
        db, user, query="dosa", limit=5, exclude_dish_ids=[dish["id"] for dish in first]
    )

    def get_groups(dishes):
        return {(dish["restaurant_id"], dish["name"].split(" (")[0]) for dish in dishes}

    assert second and not get_groups(first) & get_groups(second)
    everything = [dish["id"] for dish in find_all(db, user, query="millet khichdi")]
    nothing = search_dishes(db, user, query="millet khichdi", exclude_dish_ids=everything)
    assert nothing["dishes"] == [] and nothing["closest"] is None
    assert "already shown" in nothing["reason"]


@pytest.mark.parametrize(
    "query, rule",
    [
        ("jain khichdi", lambda dish: dish["jain_friendly"]),
        ("vegetarian khichdi", lambda dish: dish["veg_type"] == "veg"),
        ("eggless rice", lambda dish: dish["veg_type"] == "veg" and "egg" not in dish["allergens"]),
    ],
)
def test_diet_words_become_filters(db, query, rule):
    user, word = build_user("Hyderabad"), query.split()[1]
    found = get_ids(find_options(db, user, query=query))
    everything = find_options(db, user, query=word)
    assert found and found <= {it["id"] for it in find_all(db, user, query=word) if rule(it)}
    assert len(found) <= len(everything)


def test_diet_words_stay_when_they_are_in_a_name(db):
    found = find_options(db, build_user("Hyderabad"), query="veg biryani")
    assert found and all("Veg Dum Biryani" in dish["name"] for dish in found)


def test_diet_words_never_widen_the_rules(db):
    veg = build_user("Hyderabad", "veg", ["dairy"])
    for dish in find_options(db, veg, query="jain rice", exclude_allergens=["peanut"]):
        assert dish["jain_friendly"] and not {"dairy", "peanut"} & set(dish["allergens"])
    assert find_options(db, build_user("Hyderabad"), query="non veg khichdi") == []
    assert find_options(db, build_user(diet="veg"), query="nonveg") == []


@pytest.mark.parametrize(
    "city, diet, allergens, filters, reason",
    [
        (
            "Pune",
            "veg",
            ["soy"],
            {"cuisine": "Chinese"},
            "125 Chinese dishes match, but all contain soy.",
        ),
        (
            "Chennai",
            "nonveg",
            ["shellfish"],
            {"query": "prawn curry"},
            '23 dishes match "prawn curry", but all contain shellfish.',
        ),
        (
            "Hyderabad",
            "veg",
            [],
            {"cuisine": "chinese"},
            "There are no Chinese dishes in Hyderabad.",
        ),
        ("Pune", "veg", [], {"query": "pizza"}, 'No dish in Pune matches "pizza".'),
        (
            "Hyderabad",
            "nonveg",
            [],
            {"max_price": 150},
            "500 dishes match, but all cost more than ₹150.",
        ),
    ],
)
def test_an_empty_search_gives_its_reason(db, city, diet, allergens, filters, reason):
    found = search_dishes(db, build_user(city, diet, allergens), **filters)
    assert (found["dishes"], found["reason"]) == ([], reason)


@pytest.mark.parametrize(
    "blocks, reason",
    [
        (
            [["contain soy"]] * 4 + [["cost more than ₹150"]] * 2,
            "6 Chinese dishes match, but 4 contain soy and 2 cost more than ₹150.",
        ),
        (
            [["contain soy"], ["contain soy"], ["aren't vegetarian"]],
            "3 Chinese dishes match, but 2 contain soy and 1 isn't vegetarian.",
        ),
        (
            [["contain soy", "cost more than ₹150"]] * 3,
            "3 Chinese dishes match, but all contain soy.",
        ),
        ([["contain soy"]], "1 Chinese dish matches, but it contains soy."),
        ([["aren't vegetarian"]] * 2, "2 Chinese dishes match, but none are vegetarian."),
        (
            [["contain soy"]] * 3 + [["cost more than ₹1"]] * 2 + [["are from closed restaurants"]],
            "6 Chinese dishes match, but 3 contain soy, 2 cost more than ₹1 and 1 more misses "
            "another limit.",
        ),
    ],
)
def test_the_words_of_a_reason(blocks, reason):
    assert explain_nothing(build_user(), DishFilters(cuisine="Chinese"), blocks) == reason


def test_the_closest_dish_above_the_limit_is_safe(db, pairs):
    user = build_user("Hyderabad", "veg", ["tree_nut"])
    found = search_dishes(db, user, max_price=150)
    closest = found["closest"]
    prices = {dish.id: dish.price for dish, _ in pairs}
    allowed = find_expected(pairs, user)
    assert found["dishes"] == [] and closest["id"] in allowed
    assert closest["price"] == min(prices[dish_id] for dish_id in allowed) > 150
    assert closest["reason"] == f"₹{closest['price'] - 150} over ₹150"
    assert search_dishes(db, user, max_price=150, max_eta=1)["closest"] is None
    again = search_dishes(db, user, max_price=150, exclude_dish_ids=[closest["id"]])
    assert get_dish_group(again["closest"]) != get_dish_group(closest)


@pytest.mark.parametrize("query", ["%", "_", "\\", "dosa%"])
def test_wildcards_are_ordinary_characters(db, query):
    assert find_options(db, build_user(), query=query) == []
    assert search_restaurants(db, build_user(), q=query) == []


@pytest.mark.parametrize("diet", DIETS)
def test_diets(db, pairs, diet):
    user = build_user(diet=diet)
    found = get_ids(find_all(db, user))
    assert found and found == find_expected(pairs, user)


@pytest.mark.parametrize("allergen", ALLERGENS)
def test_allergens(db, pairs, allergen):
    # Open restaurants in this city use all seven allergens.
    user, anyone = build_user("Chennai", allergens=[allergen]), build_user("Chennai")
    found = get_ids(find_all(db, user))
    assert found and found == find_expected(pairs, user)
    assert found != find_expected(pairs, anyone)  # it did remove something
    assert get_ids(find_all(db, anyone, exclude_allergens=[allergen])) == found


def test_excluding_adds_to_the_saved_allergens(db):
    found = find_all(db, build_user(allergens=["peanut"]), exclude_allergens=["soy"])
    assert found
    assert not any({"peanut", "soy"} & set(dish["allergens"]) for dish in found)


def test_unknown_allergen_is_refused(db):
    with pytest.raises(ValueError):
        search_dishes(db, build_user(), exclude_allergens=["kiwi"])


def test_no_diet_finds_nothing(db):
    found = search_dishes(db, build_user(diet=None), max_price=1)
    assert (found["dishes"], found["closest"]) == ([], None)
    assert found["reason"] == "Choose your diet in your profile first."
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
    assert not closed & {dish["restaurant_id"] for dish in find_all(db, build_user())}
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
    found = get_ids(find(query))
    assert found and found <= expected
    assert len(find("limit=5&q=dosa")) == 5
    assert all(dish["reason"] for dish in find("limit=5&q=dosa"))
    cheapest = [dish["price"] for dish in find("sort_by=price")]
    assert cheapest == sorted(cheapest)
    assert find("sort_by=reviews")["code"] == "bad_request"
    assert all("dosa" in dish["name"].lower() for dish in find("q=dosa")[:3])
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
    replies.append(find_options(db, build_user("Hyderabad"), query="Dosa Darbar 58"))
    assert any(it["id"] == "R058" for it in replies[CITIES.index("Hyderabad")])
    assert replies[-1]
    text = json.dumps(replies, ensure_ascii=False).lower()
    assert "description" not in text
    # Pieces of R058's text too, in case only part of it came through.
    pieces = [injected[i : i + 25] for i in range(0, len(injected) - 24, 5)]
    for secret in [*descriptions.values(), *pieces]:
        assert json.dumps(secret, ensure_ascii=False)[1:-1].lower() not in text
