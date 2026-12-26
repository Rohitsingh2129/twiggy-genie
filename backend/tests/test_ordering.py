from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

import pytest
from sqlalchemy import func, select, update

from app import cart, ordering
from app.db import SessionLocal
from app.errors import TwiggyError
from app.main import app
from app.models import Confirmation, Dish, Order, Restaurant, User, get_now

HERE = "R001"  # an open restaurant in Bengaluru


@pytest.fixture
def menu(db):
    """R001's dishes, cheapest first."""
    query = select(Dish).where(Dish.restaurant_id == HERE).order_by(Dish.price, Dish.id)
    return db.scalars(query).all()


@pytest.fixture
def shopper(db, make_user, menu):
    """A user with one cheap dish in the cart."""
    user = make_user()
    cart.add_item(db, user, menu[0].id, 1)
    return user


def assert_refused(code, call, *args):
    with pytest.raises(TwiggyError) as refusal:
        call(*args)
    assert refusal.value.code == code
    return refusal.value


def count_orders(db, user):
    return db.scalar(select(func.count()).select_from(Order).where(Order.user_id == user.id))


def place_one(db, user):
    preview = ordering.preview_order(db, user)
    return ordering.place_order(db, user, preview["confirmation_id"])["order"]


def move_back(db, order, seconds):
    """Makes the order that much older."""
    placed_at = get_now() - timedelta(seconds=seconds)
    db.execute(update(Order).where(Order.id == order["id"]).values(placed_at=placed_at))


# Previews


def test_preview(db, make_user, menu):
    user = make_user(default_budget=1500, allergens=["peanut"])
    slow = max(menu, key=lambda dish: dish.prep_minutes * ("peanut" not in dish.allergens))
    quick = min(menu, key=lambda dish: dish.prep_minutes + 99 * ("peanut" in dish.allergens))
    for dish in (slow, quick):
        cart.add_item(db, user, dish.id, 1)
    preview = ordering.preview_order(db, user)
    travel = 3 * 60  # more than any trip inside a city
    assert preview.keys() == {
        "confirmation_id",
        "cart_version",
        "restaurant_name",
        "items",
        "address",
        "eta_minutes",
        "total",
        "expires_at",
        "expires_in_seconds",
        "requires_extra_confirmation",
        "extra_reasons",
        "alternatives",
        "confirmations_received",
        "checks",
    }
    assert preview["cart_version"] == 2
    assert preview["total"] == slow.price + quick.price
    assert preview["address"] == "Bengaluru city centre"
    assert slow.prep_minutes <= preview["eta_minutes"] < slow.prep_minutes + travel
    assert preview["expires_in_seconds"] == 300
    assert (preview["requires_extra_confirmation"], preview["extra_reasons"]) == (False, [])
    assert preview["alternatives"] == []
    names = [check["name"] for check in preview["checks"]]
    assert names == ["diet", "allergens", "budget", "eta", "restaurant_open"]
    assert "peanut" in preview["checks"][1]["detail"]


def test_cart_eta_is_travel_plus_the_slowest_dish(db, make_user, menu):
    user = make_user()
    dishes = sorted(menu, key=lambda dish: dish.prep_minutes)
    etas = []
    for dish in (dishes[-1], dishes[0]):
        cart.add_item(db, user, dish.id, 1)
        etas.append(ordering.preview_order(db, user)["eta_minutes"])
    assert etas[0] == etas[1]  # the quicker dish adds nothing
    cart.remove_item(db, user, dishes[-1].id)
    alone = ordering.preview_order(db, user)["eta_minutes"]
    assert etas[0] - alone == dishes[-1].prep_minutes - dishes[0].prep_minutes


def test_preview_refuses_an_empty_cart(db, make_user):
    assert_refused("cart_empty", ordering.preview_order, db, make_user())


def test_preview_names_the_dish_that_cannot_be_ordered(db, make_user, menu):
    peanut = next(dish for dish in menu if "peanut" in dish.allergens)
    user = make_user()
    cart.add_item(db, user, peanut.id, 1)
    cart.save_profile(db, user, {"allergens": ["peanut"]})
    refusal = assert_refused("conflict", ordering.preview_order, db, user)
    assert peanut.name in refusal.message and "peanut" in refusal.message

    cart.save_profile(db, user, {"allergens": []})
    db.execute(update(Restaurant).where(Restaurant.id == HERE).values(is_open=False))
    refusal = assert_refused("restaurant_closed", ordering.preview_order, db, user)
    assert peanut.name in refusal.message


def test_address_is_needed_only_with_an_email(db, make_user, menu):
    user = make_user(email="order-test@example.invalid")
    cart.add_item(db, user, menu[0].id, 1)
    assert_refused("address_missing", ordering.preview_order, db, user)
    cart.save_profile(db, user, {"address": "1 Test Road"})
    assert ordering.preview_order(db, user)["address"] == "1 Test Road, Bengaluru"


@pytest.mark.parametrize("is_large, is_over", [(True, False), (False, True), (True, True)])
def test_extra_reasons(db, make_user, menu, is_large, is_over):
    user, dish = make_user(), menu[0]
    quantity = 2000 // dish.price + 1 if is_large else 1
    total = dish.price * quantity
    cart.add_item(db, user, dish.id, quantity)
    cart.set_budget(db, user, total - 1 if is_over else total)
    preview = ordering.preview_order(db, user)
    reasons = ["large_order"] * is_large + ["over_budget"] * is_over
    assert (preview["extra_reasons"], preview["requires_extra_confirmation"]) == (reasons, True)
    assert preview["checks"][2]["status"] == ("warn" if is_over else "pass")


def test_exactly_2000_is_not_large(db, shopper, menu):
    db.execute(update(Dish).where(Dish.id == menu[0].id).values(price=2000))
    assert ordering.preview_order(db, shopper)["extra_reasons"] == []


def test_alternatives(db, make_user, menu):
    user = make_user(allergens=["peanut"])
    safe = [dish for dish in menu if "peanut" not in dish.allergens]
    cheap, dear = safe[0], safe[-1]
    cart.add_item(db, user, dear.id, 2)
    cart.add_item(db, user, cheap.id, 1)
    total = dear.price * 2 + cheap.price
    budget = safe[4].price * 2 + cheap.price  # some dishes fit, others don't
    cart.set_budget(db, user, budget)
    found = ordering.preview_order(db, user)["alternatives"]
    assert len(found) == 3
    by_id = {dish.id: dish for dish in menu}
    for it in found:
        dish = by_id[it["dish_id"]]
        assert "peanut" not in dish.allergens and dish not in (cheap, dear)
        assert it["replaces"] == {"dish_id": dear.id, "name": dear.name}
        assert it["new_total"] == total + (dish.price - dear.price) * 2 <= budget


def test_no_alternatives(db, shopper, menu):
    cart.set_budget(db, shopper, 1)
    preview = ordering.preview_order(db, shopper)
    assert (preview["extra_reasons"], preview["alternatives"]) == (["over_budget"], [])


# Placing


def test_place_order(db, shopper, menu):
    cart.set_budget(db, shopper, 900)
    preview = ordering.preview_order(db, shopper)
    result = ordering.place_order(db, shopper, preview["confirmation_id"])
    order = result["order"]
    assert result["status"] == "placed"
    assert order["confirmation_id"] == preview["confirmation_id"]
    for field in ("items", "total", "address", "eta_minutes", "restaurant_name"):
        assert order[field] == preview[field]
    assert (order["status"], order["can_cancel"]) == ("PLACED", True)
    after = cart.get_cart(db, shopper)
    assert (after["items"], after["restaurant_id"], after["budget"]) == ([], None, None)
    assert after["version"] == preview["cart_version"] + 1
    assert ordering.get_order(db, shopper, order["id"]) == order


def test_second_yes_needs_the_new_id(db, shopper, menu):
    cart.set_budget(db, shopper, menu[0].price - 1)
    first = ordering.preview_order(db, shopper)
    result = ordering.place_order(db, shopper, first["confirmation_id"])
    second = result["preview"]
    assert result["status"] == "needs_confirmation"
    assert f"₹{first['total']}" in result["message"]
    assert second["confirmation_id"] != first["confirmation_id"]
    assert (first["confirmations_received"], second["confirmations_received"]) == (0, 1)
    assert second["total"] == first["total"]
    assert count_orders(db, shopper) == 0

    assert_refused("preview_used", ordering.place_order, db, shopper, first["confirmation_id"])
    placed = ordering.place_order(db, shopper, second["confirmation_id"])
    assert placed["order"]["confirmation_id"] == second["confirmation_id"]
    assert count_orders(db, shopper) == 1


def test_expired(db, shopper):
    confirmation_id = ordering.preview_order(db, shopper)["confirmation_id"]
    db.execute(
        update(Confirmation).where(Confirmation.id == confirmation_id).values(expires_at=get_now())
    )
    assert_refused("preview_expired", ordering.place_order, db, shopper, confirmation_id)
    assert count_orders(db, shopper) == 0


def test_reused_and_replaced(db, shopper, menu):
    old = ordering.preview_order(db, shopper)["confirmation_id"]
    new = ordering.preview_order(db, shopper)["confirmation_id"]
    assert_refused("preview_used", ordering.place_order, db, shopper, old)
    ordering.place_order(db, shopper, new)
    cart.add_item(db, shopper, menu[0].id, 1)
    assert_refused("preview_used", ordering.place_order, db, shopper, new)
    assert count_orders(db, shopper) == 1


def test_changed_cart_or_profile(db, shopper, menu):
    changes = [
        lambda: cart.set_quantity(db, shopper, menu[0].id, 2),
        lambda: cart.set_budget(db, shopper, 5000),
        lambda: cart.save_profile(db, shopper, {"allergens": ["soy"]}),
    ]
    for change in changes:
        confirmation_id = ordering.preview_order(db, shopper)["confirmation_id"]
        change()
        assert_refused("preview_void", ordering.place_order, db, shopper, confirmation_id)
    assert count_orders(db, shopper) == 0


def test_another_users_id_and_an_invented_id(db, shopper, make_user, menu):
    other = make_user()
    cart.add_item(db, other, menu[0].id, 1)
    theirs = ordering.preview_order(db, other)["confirmation_id"]
    for confirmation_id in (theirs, "c-81f2", ""):
        assert_refused("preview_not_found", ordering.place_order, db, shopper, confirmation_id)
    assert ordering.place_order(db, other, theirs)["status"] == "placed"  # still works for them


def test_changed_menu(db, shopper, menu):
    confirmation_id = ordering.preview_order(db, shopper)["confirmation_id"]
    dish, place = Dish.id == menu[0].id, Restaurant.id == HERE
    db.execute(update(Dish).where(dish).values(price=menu[0].price - 1))
    assert_refused("preview_price_changed", ordering.place_order, db, shopper, confirmation_id)
    db.execute(update(Restaurant).where(place).values(is_open=False))
    assert_refused("restaurant_closed", ordering.place_order, db, shopper, confirmation_id)
    assert count_orders(db, shopper) == 0


# Two calls at the same moment


@pytest.fixture
def real_user_id():
    """A really saved user, because two connections can't share a test's transaction.
    Deleting the user deletes everything that belongs to them."""
    with SessionLocal.begin() as session:
        user = User(name="Test", city="Bengaluru", diet="nonveg")
        session.add(user)
        session.flush()
        user_id = user.id
    yield user_id
    with SessionLocal.begin() as session:
        session.delete(session.get(User, user_id))


def call_twice(user_id, call):
    """Runs call(db, user) on two connections at once. Returns the results or error codes."""
    barrier = Barrier(2)

    def run(_):
        with SessionLocal() as session:
            user = session.get(User, user_id)
            barrier.wait(timeout=20)
            try:
                return call(session, user)
            except TwiggyError as refusal:
                return refusal.code

    with ThreadPoolExecutor(2) as pool:
        return list(pool.map(run, range(2)))


@pytest.mark.parametrize("budget", [None, 1])
def test_two_calls_place_one_order(real_user_id, budget):
    with SessionLocal() as session:
        user = session.get(User, real_user_id)
        dish_id = session.scalar(select(Dish.id).where(Dish.restaurant_id == HERE).limit(1))
        cart.add_item(session, user, dish_id, 1)
        cart.set_budget(session, user, budget)
        confirmation_id = ordering.preview_order(session, user)["confirmation_id"]
    if budget:  # the first yes, twice: only one of them may ask again
        results = call_twice(
            real_user_id, lambda db, user: ordering.place_order(db, user, confirmation_id)
        )
        again = [it for it in results if it != "preview_used"]
        assert [it["status"] for it in again] == ["needs_confirmation"]
        confirmation_id = again[0]["preview"]["confirmation_id"]
    results = call_twice(
        real_user_id, lambda db, user: ordering.place_order(db, user, confirmation_id)
    )
    placed = [it for it in results if it != "preview_used"]
    assert [it["status"] for it in placed] == ["placed"]
    with SessionLocal() as session:
        assert count_orders(session, session.get(User, real_user_id)) == 1


def test_two_adds_both_count(real_user_id):
    with SessionLocal() as session:
        dish_id = session.scalar(select(Dish.id).where(Dish.restaurant_id == HERE).limit(1))
    call_twice(real_user_id, lambda db, user: cart.add_item(db, user, dish_id, 2))
    with SessionLocal() as session:
        result = cart.get_cart(session, session.get(User, real_user_id))
    assert (result["version"], result["items"][0]["quantity"]) == (2, 4)


# After placing


def test_status_follows_the_time(db, shopper):
    order = place_one(db, shopper)
    steps = [
        (19, "PLACED"),
        (21, "ACCEPTED"),
        (119, "ACCEPTED"),
        (121, "PREPARING"),
        (241, "OUT_FOR_DELIVERY"),
        (421, "DELIVERED"),
    ]
    for seconds, status in steps:
        move_back(db, order, seconds - 0.5)
        found = ordering.get_order(db, shopper, order["id"])
        assert found["status"] == status, seconds
        assert found["can_cancel"] == (status in ("PLACED", "ACCEPTED"))
    names = [step["status"] for step in found["timeline"]]
    assert names == ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]


@pytest.mark.parametrize("seconds, can_cancel", [(0, True), (60, True), (130, False), (900, False)])
def test_cancel(db, shopper, seconds, can_cancel):
    order = place_one(db, shopper)
    move_back(db, order, seconds)
    if not can_cancel:
        assert_refused("too_late", ordering.cancel_order, db, shopper, order["id"])
        return
    cancelled = ordering.cancel_order(db, shopper, order["id"])
    assert (cancelled["status"], cancelled["can_cancel"]) == ("CANCELLED", False)
    assert cancelled["timeline"][-1]["status"] == "CANCELLED"
    move_back(db, order, 30)  # stays cancelled, however much time passes
    assert ordering.get_order(db, shopper, order["id"])["status"] == "CANCELLED"
    assert_refused("too_late", ordering.cancel_order, db, shopper, order["id"])


def test_order_keeps_its_own_copy(db, shopper, menu):
    order = place_one(db, shopper)
    db.execute(update(Dish).where(Dish.id == menu[0].id).values(name="New name", price=1))
    assert ordering.get_order(db, shopper, order["id"])["items"] == order["items"]


def test_order_routes(db, shopper, make_user, sign_in, menu):
    first = place_one(db, shopper)
    move_back(db, first, 60)
    cart.add_item(db, shopper, menu[1].id, 1)
    second = place_one(db, shopper)
    mine, theirs = sign_in(shopper), sign_in(make_user())

    assert [it["id"] for it in mine("GET", "/api/orders").json()] == [second["id"], first["id"]]
    assert theirs("GET", "/api/orders").json() == []
    for method, path in [("GET", ""), ("POST", "/cancel")]:
        response = theirs(method, f"/api/orders/{second['id']}{path}")
        assert (response.status_code, response.json()["code"]) == (404, "not_found")
    assert mine("GET", f"/api/orders/{second['id']}").json()["status"] == "PLACED"
    assert mine("POST", f"/api/orders/{second['id']}/cancel").json()["status"] == "CANCELLED"


def test_only_checkout_places_an_order():
    paths = app.openapi()["paths"]
    assert "post" not in paths["/api/orders"]
    assert {path for path in paths if "preview" in path or "place" in path} == {
        "/api/checkout/preview",
        "/api/checkout/place",
    }


def test_rupees():
    amounts = [ordering.format_rupees(amount) for amount in (5, 999, 2040, 123456, 1000000)]
    assert amounts == ["₹5", "₹999", "₹2,040", "₹1,23,456", "₹10,00,000"]
