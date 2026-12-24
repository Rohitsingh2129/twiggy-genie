import pytest
from sqlalchemy import select, update

from app import cart
from app.errors import TwiggyError
from app.models import Dish, Restaurant

HERE = "R001"  # an open restaurant in Bengaluru


@pytest.fixture
def menu(db):
    """R001's dishes, cheapest first."""
    query = select(Dish).where(Dish.restaurant_id == HERE).order_by(Dish.price, Dish.id)
    return db.scalars(query).all()


def find_dish_id(db, *where):
    return db.scalar(select(Dish.id).join(Restaurant).where(*where).order_by(Dish.id).limit(1))


def assert_refused(code, call, *args, **options):
    with pytest.raises(TwiggyError) as refusal:
        call(*args, **options)
    assert refusal.value.code == code
    return refusal.value


def test_new_user_has_an_empty_cart(db, make_user):
    assert cart.get_cart(db, make_user(default_budget=600)) == {
        "version": 0,
        "restaurant_id": None,
        "restaurant_name": None,
        "items": [],
        "subtotal": 0,
        "budget": 600,
        "group_code": None,
    }


def test_adding(db, make_user, menu):
    user, dish = make_user(), menu[0]
    cart.add_item(db, user, dish.id, 2)
    result = cart.add_item(db, user, dish.id, 3)
    assert result["version"] == 2
    assert result["restaurant_id"] == HERE
    assert result["subtotal"] == dish.price * 5
    assert result["items"] == [
        {
            "dish_id": dish.id,
            "name": dish.name,
            "veg_type": dish.veg_type,
            "price": dish.price,
            "quantity": 5,
            "line_total": dish.price * 5,
            "person": None,
        }
    ]
    assert cart.get_cart(db, user) == result


def test_refuses_conflicts(db, make_user, menu):
    peanut = next(dish for dish in menu if "peanut" in dish.allergens)
    for user in (make_user(allergens=["peanut"]), make_user(diet=None)):
        refusal = assert_refused("conflict", cart.add_item, db, user, peanut.id, 1)
        assert peanut.name in refusal.message
        assert cart.get_cart(db, user)["version"] == 0


def test_refuses_closed_and_faraway_restaurants(db, make_user):
    user = make_user()
    closed = find_dish_id(db, Restaurant.city == "Bengaluru", Restaurant.is_open.is_(False))
    away = find_dish_id(db, Restaurant.city == "Pune", Restaurant.is_open)
    assert_refused("restaurant_closed", cart.add_item, db, user, closed, 1)
    assert_refused("outside_city", cart.add_item, db, user, away, 1)


def test_refuses_unknown_dishes_and_bad_quantities(db, make_user, menu):
    user, dish_id = make_user(), menu[0].id
    assert_refused("dish_not_found", cart.add_item, db, user, "D9999", 1)
    for quantity in (-1, 0, 51):
        assert_refused("bad_quantity", cart.add_item, db, user, dish_id, quantity)
    cart.add_item(db, user, dish_id, 50)
    assert_refused("bad_quantity", cart.add_item, db, user, dish_id, 1)
    assert_refused("bad_quantity", cart.set_quantity, db, user, dish_id, 0)
    assert cart.get_cart(db, user)["version"] == 1


def test_second_restaurant_needs_replace(db, make_user, menu):
    user = make_user()
    cart.add_item(db, user, menu[0].id, 1)
    other = find_dish_id(
        db, Restaurant.city == "Bengaluru", Restaurant.is_open, Restaurant.id != HERE
    )
    assert_refused("different_restaurant", cart.add_item, db, user, other, 1)
    result = cart.add_item(db, user, other, 1, replace=True)
    assert [item["dish_id"] for item in result["items"]] == [other]
    assert result["version"] == 2


def test_only_real_changes_raise_the_version(db, make_user, menu):
    user, first, second = make_user(), menu[0].id, menu[1].id
    cart.add_item(db, user, first, 2)
    assert cart.set_quantity(db, user, first, 2)["version"] == 1
    assert cart.remove_item(db, user, second)["version"] == 1
    assert cart.set_budget(db, user, None)["version"] == 1
    assert cart.set_quantity(db, user, first, 3)["version"] == 2
    assert cart.set_budget(db, user, 500)["budget"] == 500
    emptied = cart.remove_item(db, user, first)
    assert (emptied["version"], emptied["restaurant_id"], emptied["items"]) == (4, None, [])
    assert_refused("not_in_cart", cart.set_quantity, db, user, first, 1)


def test_quantity_can_go_down_but_not_up_when_closed(db, make_user, menu):
    user, dish_id = make_user(), menu[0].id
    cart.add_item(db, user, dish_id, 3)
    db.execute(update(Restaurant).where(Restaurant.id == HERE).values(is_open=False))
    assert_refused("restaurant_closed", cart.set_quantity, db, user, dish_id, 4)
    assert cart.set_quantity(db, user, dish_id, 2)["items"][0]["quantity"] == 2


def test_profile_changes_reach_the_cart(db, make_user, sign_in, menu):
    user = make_user(email="cart-test@example.invalid", address="1 Test Road")
    call = sign_in(user)
    profile = call("GET", "/api/profile").json()
    call("POST", "/api/cart/items", {"dish_id": menu[0].id, "quantity": 1})
    assert call("PUT", "/api/profile", profile).status_code == 200
    assert call("GET", "/api/cart").json()["version"] == 1  # nothing really changed

    call("PUT", "/api/profile", {**profile, "default_budget": 700})
    changed = call("GET", "/api/cart").json()
    assert (changed["version"], changed["budget"], len(changed["items"])) == (2, 700, 1)

    call("PUT", "/api/profile", {**profile, "default_budget": 700, "city": "Pune"})
    moved = call("GET", "/api/cart").json()
    assert (moved["version"], moved["restaurant_id"], moved["items"]) == (3, None, [])


def test_routes(make_user, sign_in, menu):
    call, dish_id = sign_in(make_user()), menu[0].id
    path = f"/api/cart/items/{dish_id}"
    assert call("POST", "/api/cart/items", {"dish_id": dish_id, "quantity": 1}).status_code == 200
    assert call("PATCH", path, {"quantity": 4}).json()["items"][0]["quantity"] == 4
    refused = call("PATCH", path, {"quantity": 51})
    assert refused.status_code == 422
    assert refused.json() == {
        "code": "bad_quantity",
        "message": "Choose a quantity from 1 to 50.",
    }
    for body in ({"quantity": "two"}, {"quantity": True}, {"quantity": 10**30}, {}):
        assert call("PATCH", path, body).json()["code"] == "bad_quantity"
    assert call("DELETE", path).json()["items"] == []


def test_users_have_their_own_carts(make_user, sign_in, menu):
    mine, theirs = sign_in(make_user()), sign_in(make_user())
    mine("POST", "/api/cart/items", {"dish_id": menu[0].id, "quantity": 1})
    assert theirs("GET", "/api/cart").json()["items"] == []
    assert theirs("DELETE", f"/api/cart/items/{menu[0].id}").json()["version"] == 0
    assert len(mine("GET", "/api/cart").json()["items"]) == 1


def test_cart_needs_a_login(client):
    for method, path in [("GET", "/api/cart"), ("GET", "/api/orders")]:
        assert client.request(method, path).json()["code"] == "signed_out"
