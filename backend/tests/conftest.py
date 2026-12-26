import socket
import time
from threading import Thread

import pytest
import uvicorn
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.db import engine, get_db
from app.main import app
from app.models import Dish, User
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
