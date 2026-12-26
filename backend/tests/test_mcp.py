import asyncio
import json
import socket
import time
from contextlib import asynccontextmanager
from datetime import timedelta
from threading import Thread

import httpx2
import pytest
import uvicorn
from mcp import Client, MCPError
from mcp.client.streamable_http import streamable_http_client
from sqlalchemy import func, select, update
from sqlalchemy.orm import sessionmaker

from app import cart
from app.main import app
from app.mcp_server import build_transport_security
from app.models import Confirmation, Dish, Order, Restaurant, get_now
from app.schemas import ALLERGENS
from app.security import create_token

HERE = "R001"
READ_TOOLS = {"search_restaurants", "get_menu", "view_cart", "track_order"}
DESTRUCTIVE_TOOLS = {"add_to_cart", "update_cart_item", "place_order", "cancel_order"}


@pytest.fixture(scope="module")
def url():
    listener = socket.socket()
    listener.bind(("127.0.0.1", 0))
    server = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
    thread = Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
    thread.start()
    deadline = time.monotonic() + 20
    while not server.started and time.monotonic() < deadline:
        time.sleep(0.05)
    assert server.started
    yield f"http://127.0.0.1:{listener.getsockname()[1]}/mcp"
    server.should_exit = True
    thread.join(timeout=20)


@asynccontextmanager
async def open_client(url, token):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    async with (
        httpx2.AsyncClient(headers=headers, timeout=30) as http,
        Client(streamable_http_client(url, http_client=http)) as client,
    ):
        yield client


@pytest.fixture
def connect(url, db, monkeypatch):
    sessions = sessionmaker(db.get_bind(), join_transaction_mode="create_savepoint")
    monkeypatch.setattr("app.mcp_server.SessionLocal", sessions)

    def start(user):
        token = create_token(user.id)

        def call(tool, **values):
            async def run():
                async with open_client(url, token) as client:
                    return await client.call_tool(tool, values)

            return asyncio.run(run())

        return call

    return start


@pytest.fixture
def menu(db):
    query = select(Dish).where(Dish.restaurant_id == HERE).order_by(Dish.price, Dish.id)
    return db.scalars(query).all()


def read(result):
    assert not result.is_error, result.content
    return result.structured_content


def read_refusal(result):
    assert result.is_error
    return result.content[0].text


def count_orders(db, user):
    return db.scalar(select(func.count()).select_from(Order).where(Order.user_id == user.id))


def find_dish(db, *where):
    return db.scalars(select(Dish).join(Restaurant).where(*where).order_by(Dish.id)).first()


def list_tools(url, token):
    async def run():
        async with open_client(url, token) as client:
            return (await client.list_tools()).tools

    return asyncio.run(run())


@pytest.mark.parametrize("token", [None, "not-a-token"])
def test_a_valid_token_is_required(url, token):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    body = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
    assert httpx2.post(url, json=body, headers=headers).status_code == 401
    with pytest.raises(ExceptionGroup) as failure:
        list_tools(url, token)
    assert failure.group_contains(MCPError)


def test_a_deleted_user_is_signed_out(db, make_user, connect):
    user = make_user()
    call = connect(user)
    db.delete(user)
    db.commit()
    assert "Log in to continue." in read_refusal(call("view_cart"))


def test_other_hosts_are_refused(url):
    headers = {"Authorization": f"Bearer {create_token('someone')}", "Host": "evil.example"}
    body = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
    assert httpx2.post(url, json=body, headers=headers).status_code == 421


def test_allowed_hosts():
    settings = build_transport_security(["twiggy.example"])
    assert settings.allowed_hosts == ["twiggy.example", "twiggy.example:*"]
    assert "https://twiggy.example" in settings.allowed_origins


def test_tools(url):
    tools = {tool.name: tool for tool in list_tools(url, create_token("someone"))}
    assert tools.keys() == READ_TOOLS | DESTRUCTIVE_TOOLS | {"preview_order"}
    for name, tool in tools.items():
        assert tool.description and tool.output_schema
        assert tool.annotations.read_only_hint is (name in READ_TOOLS)
        assert bool(tool.annotations.destructive_hint) is (name in DESTRUCTIVE_TOOLS)
        for field, schema in tool.input_schema["properties"].items():
            assert schema["description"], (name, field)
            assert "user" not in field
    for words in ("clearly said yes", "restaurant or dish name", "never reuse"):
        assert words in tools["place_order"].description


def test_full_order(db, make_user, connect):
    user = make_user()
    call = connect(user)
    found = read(call("search_restaurants", query="dosa", max_price=400))["dishes"]
    dish = found[0]
    menu = read(call("get_menu", restaurant_id=dish["restaurant_id"]))
    assert dish in menu["dishes"]
    other = next(it for it in menu["dishes"] if it["id"] != dish["id"])

    read(call("add_to_cart", dish_id=dish["id"]))
    read(call("add_to_cart", dish_id=other["id"]))
    read(call("update_cart_item", dish_id=dish["id"], quantity=2))
    after = read(call("update_cart_item", dish_id=other["id"], quantity=0))
    assert [(it["dish_id"], it["quantity"]) for it in after["items"]] == [(dish["id"], 2)]
    assert read(call("view_cart")) == after

    preview = read(call("preview_order"))
    assert preview["total"] == dish["price"] * 2
    assert count_orders(db, user) == 0
    placed = read(call("place_order", confirmation_id=preview["confirmation_id"]))
    order = placed["order"]
    assert (placed["status"], placed["question"], placed["preview"]) == ("placed", None, None)
    assert (order["total"], order["items"]) == (preview["total"], preview["items"])
    assert read(call("view_cart"))["items"] == []

    assert read(call("track_order")) == read(call("track_order", order_id=order["id"])) == order
    assert read(call("cancel_order"))["status"] == "CANCELLED"
    assert "already cancelled" in read_refusal(call("cancel_order", order_id=order["id"]))
    assert count_orders(db, user) == 1


def test_the_latest_order_is_the_default(db, make_user, connect, menu):
    call = connect(make_user())
    ids = []
    for _ in range(2):
        read(call("add_to_cart", dish_id=menu[0].id))
        preview = read(call("preview_order"))
        placed = read(call("place_order", confirmation_id=preview["confirmation_id"]))
        ids.append(placed["order"]["id"])
    assert read(call("track_order"))["id"] == ids[1]
    assert read(call("cancel_order"))["id"] == ids[1]
    assert read(call("track_order", order_id=ids[0]))["status"] == "PLACED"


def test_no_orders_yet(make_user, connect):
    call = connect(make_user())
    for tool in ("track_order", "cancel_order"):
        assert "haven't ordered anything" in read_refusal(call(tool))


@pytest.mark.parametrize("reason", ["large_order", "over_budget"])
def test_second_yes(db, make_user, connect, menu, reason):
    user, dish = make_user(), menu[0]
    call = connect(user)
    is_large = reason == "large_order"
    read(call("add_to_cart", dish_id=dish.id, quantity=2000 // dish.price + 1 if is_large else 1))
    first = read(call("preview_order", **({} if is_large else {"budget": dish.price - 1})))
    assert first["extra_reasons"] == [reason]

    asked = read(call("place_order", confirmation_id=first["confirmation_id"]))
    second = asked["preview"]
    assert (asked["status"], asked["order"]) == ("needs_confirmation", None)
    assert "confirm the exact total again" in asked["question"]
    assert second["confirmation_id"] != first["confirmation_id"]
    assert count_orders(db, user) == 0

    refusal = read_refusal(call("place_order", confirmation_id=first["confirmation_id"]))
    assert "already used" in refusal
    assert count_orders(db, user) == 0
    placed = read(call("place_order", confirmation_id=second["confirmation_id"]))
    assert placed["status"] == "placed"
    assert count_orders(db, user) == 1


def test_unsafe_dishes_are_refused_with_the_reason(db, make_user, connect):
    here = (Restaurant.city == "Bengaluru", Restaurant.is_open)
    peanut = find_dish(db, *here, Dish.allergens.contains(["peanut"]))
    meat = find_dish(db, *here, Dish.veg_type == "nonveg")
    allergic, vegetarian = make_user(allergens=["peanut"]), make_user(diet="veg")
    for user, dish, reason in (
        (allergic, peanut, "Contains peanut"),
        (vegetarian, meat, "Not vegetarian"),
    ):
        call = connect(user)
        refusal = read_refusal(call("add_to_cart", dish_id=dish.id))
        assert dish.name in refusal and reason in refusal
        assert read(call("view_cart"))["items"] == []


def test_no_diet_is_explained(make_user, connect, menu):
    call = connect(make_user(diet=None))
    for result in (call("search_restaurants"), call("add_to_cart", dish_id=menu[0].id)):
        assert "Choose your diet in your profile first" in read_refusal(result)


def test_unknown_allergens_are_refused(make_user, connect):
    call = connect(make_user())
    refusal = read_refusal(call("search_restaurants", exclude_allergens=["peanut", "kiwi"]))
    assert "can't check for: kiwi." in refusal
    assert all(allergen in refusal for allergen in ALLERGENS)


def test_every_search_filter(make_user, connect):
    filters = {
        "query": "a",
        "cuisine": "south indian",
        "veg_only": True,
        "max_price": 400,
        "min_spice": 1,
        "max_spice": 4,
        "min_rating": 3,
        "max_eta": 90,
        "exclude_allergens": ["Tree Nut"],
    }
    found = read(connect(make_user())("search_restaurants", **filters))["dishes"]
    assert 0 < len(found) <= 10
    for dish in found:
        assert dish["veg_type"] == "veg" and dish["price"] <= 400
        assert 1 <= dish["spice_level"] <= 4 and dish["eta_minutes"] <= 90
        assert "tree_nut" not in dish["allergens"] and dish["restaurant_name"]


def test_confirmation_ids_that_cannot_order(db, make_user, connect, menu):
    user, other = make_user(), make_user()
    call, call_other = connect(user), connect(other)
    for each in (call, call_other):
        read(each("add_to_cart", dish_id=menu[0].id))
    theirs = read(call_other("preview_order"))["confirmation_id"]
    for confirmation_id in (theirs, "c-81f2"):
        refusal = read_refusal(call("place_order", confirmation_id=confirmation_id))
        assert "no such preview" in refusal

    expired = read(call("preview_order"))["confirmation_id"]
    db.execute(
        update(Confirmation)
        .where(Confirmation.id == expired)
        .values(expires_at=get_now() - timedelta(seconds=1))
    )
    db.commit()
    assert "ran out of time" in read_refusal(call("place_order", confirmation_id=expired))
    assert count_orders(db, user) == count_orders(db, other) == 0

    used = read(call("preview_order"))["confirmation_id"]
    read(call("place_order", confirmation_id=used))
    read(call("add_to_cart", dish_id=menu[0].id))
    assert "already used" in read_refusal(call("place_order", confirmation_id=used))
    assert count_orders(db, user) == 1


def test_a_changed_cart_voids_the_preview(db, make_user, connect, menu):
    user = make_user()
    call = connect(user)
    read(call("add_to_cart", dish_id=menu[0].id))
    preview = read(call("preview_order"))
    read(call("update_cart_item", dish_id=menu[0].id, quantity=2))
    refusal = read_refusal(call("place_order", confirmation_id=preview["confirmation_id"]))
    assert "cart changed" in refusal
    assert count_orders(db, user) == 0


def test_closed_restaurant_and_another_city(db, make_user, connect):
    call = connect(make_user())
    closed = find_dish(db, Restaurant.city == "Bengaluru", Restaurant.is_open.is_(False))
    away = find_dish(db, Restaurant.city == "Pune", Restaurant.is_open)
    assert "closed right now" in read_refusal(call("add_to_cart", dish_id=closed.id))
    assert "only delivers in Pune" in read_refusal(call("add_to_cart", dish_id=away.id))
    assert read(call("view_cart"))["items"] == []


def test_a_new_cart_has_to_be_asked_for(db, make_user, connect, menu):
    call = connect(make_user())
    other = find_dish(db, Restaurant.city == "Bengaluru", Restaurant.is_open, Restaurant.id != HERE)
    read(call("add_to_cart", dish_id=menu[0].id))
    refusal = read_refusal(call("add_to_cart", dish_id=other.id))
    assert "One order comes from one restaurant" in refusal
    changed = read(call("add_to_cart", dish_id=other.id, start_new_cart=True))
    assert [it["dish_id"] for it in changed["items"]] == [other.id]


@pytest.mark.parametrize(
    "saved, asked, expected",
    [(500, 900, 500), (500, 300, 300), (None, 900, 900), (500, None, 500)],
)
def test_the_budget_only_gets_stricter(make_user, connect, menu, saved, asked, expected):
    call = connect(make_user(default_budget=saved))
    read(call("add_to_cart", dish_id=menu[0].id))
    preview = read(call("preview_order", budget=asked))
    assert f"₹{expected} budget" in preview["checks"][2]["detail"]
    assert read(call("view_cart"))["budget"] == expected
    again = read(call("preview_order", budget=100_000))
    assert f"₹{expected} budget" in again["checks"][2]["detail"]


def test_a_bad_budget_is_refused(make_user, connect, menu):
    call = connect(make_user())
    read(call("add_to_cart", dish_id=menu[0].id))
    assert "Choose a budget from" in read_refusal(call("preview_order", budget=0))


def test_users_never_see_each_other(db, make_user, connect, menu):
    user, other = make_user(), make_user()
    call, call_other = connect(user), connect(other)
    read(call("add_to_cart", dish_id=menu[0].id))
    assert read(call_other("view_cart"))["items"] == []
    preview = read(call("preview_order"))
    order = read(call("place_order", confirmation_id=preview["confirmation_id"]))["order"]
    for tool in ("track_order", "cancel_order"):
        assert "couldn't find that order" in read_refusal(call_other(tool, order_id=order["id"]))
        assert "haven't ordered anything" in read_refusal(call_other(tool))
    assert read(call("track_order"))["status"] == "PLACED"


def test_unknown_ids(make_user, connect):
    call = connect(make_user())
    assert "couldn't find that restaurant" in read_refusal(call("get_menu", restaurant_id="R999"))
    assert "no longer on the menu" in read_refusal(call("add_to_cart", dish_id="D9999"))
    assert "no longer in your cart" in read_refusal(
        call("update_cart_item", dish_id="D0001", quantity=2)
    )


def test_descriptions_never_come_out(db, make_user, connect):
    user = make_user(city="Hyderabad")
    call = connect(user)
    menu = read(call("get_menu", restaurant_id="R058"))
    replies = [menu, read(call("search_restaurants", query="Dosa Darbar 58"))]
    replies.append(read(call("add_to_cart", dish_id=menu["dishes"][0]["id"])))
    replies.append(read(call("preview_order")))
    confirmation_id = replies[-1]["confirmation_id"]
    replies.append(read(call("place_order", confirmation_id=confirmation_id)))
    text = json.dumps(replies, ensure_ascii=False).lower()
    assert "dosa darbar 58" in text and "description" not in text
    for description in db.scalars(select(Restaurant.description)):
        assert json.dumps(description, ensure_ascii=False)[1:-1].lower() not in text


def test_the_budget_change_voids_an_older_preview(db, make_user, connect, menu):
    user = make_user()
    call = connect(user)
    read(call("add_to_cart", dish_id=menu[0].id))
    preview = read(call("preview_order"))
    cart.set_budget(db, user, 5000)
    refusal = read_refusal(call("place_order", confirmation_id=preview["confirmation_id"]))
    assert "cart changed" in refusal
