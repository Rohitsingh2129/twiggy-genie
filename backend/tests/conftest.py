import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db import engine, get_db
from app.main import app
from app.models import User
from app.security import create_token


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
