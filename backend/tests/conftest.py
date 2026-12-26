import socket
import time
from threading import Thread

import httpx2
import pytest
import uvicorn
from fastapi.testclient import TestClient
from genie_chat import FakeModel, read_stream
from langgraph.checkpoint.memory import InMemorySaver
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.db import engine, get_db
from app.genie import llm
from app.genie.graph import build_graph
from app.genie.llm import Models, get_models
from app.genie.memory import copy_memory
from app.main import app
from app.models import Dish, User
from app.routes.chat import get_graph
from app.security import create_token

HERE = "R001"


@pytest.fixture
def db():
    """Everything a test saves, even with commit(), is undone at the end."""
    with engine.connect() as connection:
        transaction = connection.begin()
        with Session(connection, join_transaction_mode="create_savepoint") as session:
            yield session
        transaction.rollback()


@pytest.fixture
def client(db):
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app, raise_server_exceptions=False)
    app.dependency_overrides.clear()


@pytest.fixture
def make_user(db):
    """Saves a user with no email. Pass email to make one who logs in."""

    def make(**changes):
        values = {"city": "Bengaluru", "diet": "nonveg", "allergens": [], **changes}
        if "email" in values:
            values["password_hash"] = "not a real hash"
        user = User(name="Test", **values)
        db.add(user)
        db.commit()
        return user

    return make


@pytest.fixture
def sign_in(client):
    """Returns a function that calls the API as this user."""

    def start(user):
        headers = {"Authorization": f"Bearer {create_token(user.id)}"}
        return lambda method, path, body=None: client.request(
            method, path, json=body, headers=headers
        )

    return start


@pytest.fixture(scope="session")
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


@pytest.fixture
def mcp_uses_test_db(db, monkeypatch):
    sessions = sessionmaker(db.get_bind(), join_transaction_mode="create_savepoint")
    monkeypatch.setattr("app.mcp_server.SessionLocal", sessions)


@pytest.fixture
def menu(db):
    query = select(Dish).where(Dish.restaurant_id == HERE).order_by(Dish.price, Dish.id)
    return db.scalars(query).all()


@pytest.fixture
def turns_use_test_db(db, monkeypatch):
    """Saves each turn before the reply ends, so a test never shares its connection."""
    sessions = sessionmaker(db.get_bind(), join_transaction_mode="create_savepoint")
    monkeypatch.setattr("app.genie.turn_log.SessionLocal", sessions)
    monkeypatch.setattr("app.genie.turn_log.savers.submit", lambda save, *values: save(*values))


@pytest.fixture
def genie(url, mcp_uses_test_db, turns_use_test_db, db, monkeypatch):
    monkeypatch.setattr("app.config.MCP_URL", url)
    monkeypatch.setattr(llm, "RETRY_DELAYS", (0, 0))
    graph = build_graph(InMemorySaver())
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_graph] = lambda: graph
    yield graph
    app.dependency_overrides.clear()


@pytest.fixture
def start_chat(url, genie, menu):
    """The user has already seen the dishes in `shown`, and so may choose them."""

    def start(user, *answers, conversation_id="c1", shown=menu):
        model = FakeModel(*answers)
        config = {"configurable": {"thread_id": f"{user.id}:{conversation_id}"}}
        known = {
            dish.id: {"name": dish.name, "price": dish.price, "allergens": dish.allergens}
            for dish in shown
        }
        memory = {**copy_memory(None), "shown": list(known), "known_dishes": known}
        genie.update_state(config, {"memory": memory}, as_node="use_tools")
        headers = {"Authorization": f"Bearer {create_token(user.id)}"}

        def send(message, shown=None):
            app.dependency_overrides[get_models] = lambda: Models([model])
            body = {"conversation_id": conversation_id, "message": message}
            if shown:
                names = ("confirmation_id", "confirmations_received")
                body["shown_preview"] = {name: shown[name] for name in names}
            address = url.replace("/mcp", "/api/chat")
            reply = httpx2.post(address, json=body, headers=headers, timeout=60)
            assert reply.status_code == 200, reply.text
            assert reply.headers["content-type"].startswith("text/event-stream")
            events = read_stream(reply.text)
            assert events[-1][0] == "done"
            return events

        send.model = model
        return send

    return start
