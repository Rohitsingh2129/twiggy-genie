from datetime import timedelta

import pytest
from sqlalchemy import func, select, update

from app import cart, ordering
from app.models import Confirmation, Order, get_now

PREVIEW, PLACE = "/api/checkout/preview", "/api/checkout/place"


@pytest.fixture
def shopper(db, make_user, menu):
    user = make_user()
    cart.add_item(db, user, menu[0].id, 1)
    return user


@pytest.fixture
def call(sign_in, shopper):
    return sign_in(shopper)


def place(call, confirmation_id):
    return call("POST", PLACE, {"confirmation_id": confirmation_id})


def assert_nothing_placed(db, response, status, code):
    assert (response.status_code, response.json()["code"]) == (status, code)
    assert db.scalar(select(func.count()).select_from(Order)) == assert_nothing_placed.before


@pytest.fixture(autouse=True)
def count_first(db):
    assert_nothing_placed.before = db.scalar(select(func.count()).select_from(Order))


def test_preview_then_place(call, menu):
    preview = call("POST", PREVIEW).json()
    assert preview["total"] == menu[0].price
    assert preview["expires_in_seconds"] == 300
    assert [check["name"] for check in preview["checks"]] == [
        "diet",
        "allergens",
        "budget",
        "eta",
        "restaurant_open",
    ]
    assert call("GET", "/api/orders").json() == []
    result = place(call, preview["confirmation_id"]).json()
    assert result["status"] == "placed"
    assert result["order"]["confirmation_id"] == preview["confirmation_id"]
    assert call("GET", "/api/orders").json() == [result["order"]]
    assert call("GET", "/api/cart").json()["items"] == []


def test_reused_id(db, call):
    preview = call("POST", PREVIEW).json()
    assert place(call, preview["confirmation_id"]).status_code == 200
    assert_nothing_placed.before += 1
    again = place(call, preview["confirmation_id"])
    assert_nothing_placed(db, again, 409, "preview_used")


def test_expired_id(db, call):
    confirmation_id = call("POST", PREVIEW).json()["confirmation_id"]
    past = get_now() - timedelta(seconds=1)
    db.execute(
        update(Confirmation).where(Confirmation.id == confirmation_id).values(expires_at=past)
    )
    assert_nothing_placed(db, place(call, confirmation_id), 409, "preview_expired")


def test_another_users_id_and_an_invented_id(db, call, make_user, sign_in, menu):
    confirmation_id = call("POST", PREVIEW).json()["confirmation_id"]
    stranger = make_user()
    cart.add_item(db, stranger, menu[0].id, 1)
    theirs = sign_in(stranger)
    assert_nothing_placed(db, place(theirs, confirmation_id), 404, "preview_not_found")
    assert_nothing_placed(db, place(call, "invented"), 404, "preview_not_found")
    assert place(call, confirmation_id).json()["status"] == "placed"


def test_changed_cart(db, call, menu):
    confirmation_id = call("POST", PREVIEW).json()["confirmation_id"]
    call("PATCH", f"/api/cart/items/{menu[0].id}", {"quantity": 2})
    assert_nothing_placed(db, place(call, confirmation_id), 409, "preview_void")


@pytest.mark.parametrize("starts_with_genie", [True, False])
def test_only_the_newest_preview_works(db, shopper, call, starts_with_genie):
    """Genie's tools call ordering.preview_order, and checkout uses the route."""

    def ask_genie():
        return ordering.preview_order(db, shopper)["confirmation_id"]

    def open_checkout():
        return call("POST", PREVIEW).json()["confirmation_id"]

    makers = [ask_genie, open_checkout] if starts_with_genie else [open_checkout, ask_genie]
    old, new = [make() for make in makers]
    assert_nothing_placed(db, place(call, old), 409, "preview_used")
    assert place(call, new).json()["status"] == "placed"


@pytest.mark.parametrize("reason", ["large_order", "over_budget"])
def test_second_yes(db, make_user, sign_in, menu, reason):
    is_large = reason == "large_order"
    user = make_user(default_budget=None if is_large else 50)
    quantity = 2000 // menu[0].price + 1 if is_large else 1
    cart.add_item(db, user, menu[0].id, quantity)
    call = sign_in(user)
    first = call("POST", PREVIEW).json()
    assert first["extra_reasons"] == [reason]

    asked = place(call, first["confirmation_id"]).json()
    assert asked["status"] == "needs_confirmation"
    assert ordering.format_rupees(first["total"]) in asked["message"]
    assert asked["preview"]["confirmations_received"] == 1
    assert call("GET", "/api/orders").json() == []
    assert_nothing_placed(db, place(call, first["confirmation_id"]), 409, "preview_used")
    assert place(call, asked["preview"]["confirmation_id"]).json()["status"] == "placed"


def test_empty_cart_and_missing_address(db, make_user, sign_in, menu):
    user = make_user(email="checkout@example.invalid", address="")
    call = sign_in(user)
    assert call("POST", PREVIEW).json()["code"] == "cart_empty"
    cart.add_item(db, user, menu[0].id, 1)
    assert call("POST", PREVIEW).json()["code"] == "address_missing"


@pytest.mark.parametrize("body", [None, {}, {"confirmation_id": 7}, {"confirmation_id": "\x00"}])
def test_unreadable_bodies(db, call, body):
    assert_nothing_placed(db, call("POST", PLACE, body), 422, "bad_request")


def test_checkout_needs_a_login(client):
    for path in (PREVIEW, PLACE):
        response = client.post(path, json={"confirmation_id": "x"})
        assert (response.status_code, response.json()["code"]) == (401, "signed_out")
