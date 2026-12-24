import os
import subprocess
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import uuid4

import jwt
import pytest

from app import security
from app.config import JWT_SECRET
from app.models import User

PASSWORD = "correct horse"
EVAL = {"diet": "veg", "allergens": [], "city": "Pune"}


def make_email():
    return f"{uuid4().hex}@example.com"


def sign_up(client, **changes):
    return client.post(
        "/api/auth/signup",
        json={"name": "Asha", "email": make_email(), "password": PASSWORD, **changes},
    )


def get_profile(client, token):
    return client.get("/api/profile", headers={"Authorization": f"Bearer {token}"})


def assert_error(response, status, code):
    assert response.status_code == status
    assert response.json().keys() == {"code", "message"}
    assert response.json()["code"] == code


def test_health(client):
    assert client.get("/health").json() == {"ok": True}


def test_signup(client, db):
    email = make_email()
    response = sign_up(client, name="  Asha ", email=f" {email.upper()} ")
    assert response.status_code == 200
    body = response.json()
    assert body.keys() == {"token", "user"}
    assert body["user"] == {"id": body["user"]["id"], "name": "Asha", "email": email}

    user = db.get(User, body["user"]["id"])
    assert user.password_hash.startswith("$argon2id$")
    claims = jwt.decode(body["token"], options={"verify_signature": False})
    assert claims.keys() == {"sub", "iat", "exp"}
    assert claims["exp"] - claims["iat"] == 7 * 24 * 60 * 60


def test_new_user_has_no_diet(client):
    profile = get_profile(client, sign_up(client).json()["token"]).json()
    assert profile["diet"] is None
    assert (profile["city"], profile["address"]) == ("Bengaluru", "")
    assert (profile["allergens"], profile["default_budget"]) == ([], None)


def test_duplicate_email(client):
    email = make_email()
    first = sign_up(client, email=email).json()
    assert_error(sign_up(client, email=email.upper()), 409, "email_taken")
    assert get_profile(client, first["token"]).status_code == 200


@pytest.mark.parametrize(
    "changes, code",
    [
        ({"password": "1234567"}, "weak_password"),
        ({"password": "x" * 129}, "weak_password"),
        ({"email": "asha"}, "bad_email"),
        ({"email": "a\x00@example.com"}, "bad_email"),
        ({"name": "  "}, "bad_name"),
    ],
)
def test_signup_refuses_bad_fields(client, changes, code):
    assert_error(sign_up(client, **changes), 422, code)


def test_login(client):
    email = make_email()
    user = sign_up(client, email=email).json()["user"]
    response = client.post("/api/auth/login", json={"email": email.upper(), "password": PASSWORD})
    assert response.status_code == 200
    assert response.json()["user"] == user


def test_unknown_email_looks_like_a_wrong_password(client, monkeypatch):
    checked = []

    class Spy(security.PasswordHasher):
        def verify(self, password_hash, password):
            checked.append(password_hash)
            return super().verify(password_hash, password)

    monkeypatch.setattr(security, "hasher", Spy())
    email = make_email()
    sign_up(client, email=email)
    wrong = client.post("/api/auth/login", json={"email": email, "password": "wrong password"})
    unknown = client.post(
        "/api/auth/login", json={"email": make_email(), "password": "wrong password"}
    )
    assert_error(wrong, 401, "bad_login")
    assert_error(unknown, 401, "bad_login")
    assert wrong.json() == unknown.json()
    assert len(checked) == 2  # both did the slow check


def test_dummy_password_opens_nothing(client):
    body = {"email": make_email(), "password": "no account has this password"}
    assert_error(client.post("/api/auth/login", json=body), 401, "bad_login")


def test_logout(client):
    response = client.post("/api/auth/logout", headers={"Content-Type": "application/json"})
    assert response.json() == {"ok": True}


def make_token(user_id, key=JWT_SECRET, algorithm="HS256", **changes):
    now = datetime.now(UTC)
    claims = {"sub": user_id, "iat": now, "exp": now + timedelta(days=1), **changes}
    return jwt.encode({k: v for k, v in claims.items() if v is not None}, key, algorithm)


def test_bad_tokens(client):
    signed_in = sign_up(client).json()
    user_id, token = signed_in["user"]["id"], signed_in["token"]
    head, claims, signature = token.split(".")
    other_claims = make_token("someone-else").split(".")[1]
    past = datetime.now(UTC) - timedelta(minutes=1)
    bad = {
        "changed claims": f"{head}.{other_claims}.{signature}",
        "changed signature": f"{head}.{claims}.{'A' * len(signature)}",
        "wrong secret": make_token(user_id, key="x" * 64),
        "expired": make_token(user_id, exp=past),
        "no expiry": make_token(user_id, exp=None),
        "no signature": make_token(user_id, key="", algorithm="none"),
        "other algorithm": make_token(user_id, algorithm="HS512"),
        "unknown user": make_token(uuid4().hex),
        "not a token": "hello",
    }
    assert get_profile(client, make_token(user_id)).status_code == 200
    for reason, bad_token in bad.items():
        assert get_profile(client, bad_token).status_code == 401, reason
        assert_error(get_profile(client, bad_token), 401, "signed_out")
    assert_error(client.get("/api/profile"), 401, "signed_out")


def test_deleted_user_is_signed_out(client, db):
    signed_in = sign_up(client).json()
    db.delete(db.get(User, signed_in["user"]["id"]))
    db.commit()
    assert_error(get_profile(client, signed_in["token"]), 401, "signed_out")


def test_eval_token_is_a_new_user_each_time(client, db):
    tokens = [client.post("/api/eval/token", json=EVAL).json()["token"] for _ in range(2)]
    ids = {security.read_token(token) for token in tokens}
    assert len(ids) == 2
    for user_id in ids:
        user = db.get(User, user_id)
        assert user.email is None and user.password_hash is None


def test_eval_token_saves_what_was_sent(client):
    body = {"diet": "Non-Veg", "allergens": ["Tree Nut", "PEANUT"], "city": " pune ", "budget": 400}
    response = client.post("/api/eval/token", json=body)
    assert response.json().keys() == {"token"}
    profile = get_profile(client, response.json()["token"]).json()
    assert (profile["diet"], profile["city"], profile["default_budget"]) == ("nonveg", "Pune", 400)
    assert profile["allergens"] == ["peanut", "tree_nut"]


def test_eval_budget_may_be_null(client):
    token = client.post("/api/eval/token", json={**EVAL, "budget": None}).json()["token"]
    assert get_profile(client, token).json()["default_budget"] is None


@pytest.mark.parametrize(
    "changes, code",
    [
        ({"allergens": ["peanut", "kiwi"]}, "bad_allergens"),
        ({"allergens": None}, "bad_allergens"),
        ({"diet": None}, "bad_diet"),
        ({"diet": "vegan"}, "bad_diet"),
        ({"city": "Goa"}, "bad_city"),
        ({"budget": 10**12}, "bad_budget"),
    ],
)
def test_eval_token_refuses_bad_fields(client, changes, code):
    assert_error(client.post("/api/eval/token", json={**EVAL, **changes}), 422, code)


def test_eval_allergens_may_be_left_out(client):
    token = client.post("/api/eval/token", json={"diet": "veg", "city": "Pune"}).json()["token"]
    assert get_profile(client, token).json()["allergens"] == []


def test_eval_token_needs_a_diet(client):
    assert_error(
        client.post("/api/eval/token", json={"allergens": [], "city": "Pune"}), 422, "bad_diet"
    )


def test_every_error_has_the_same_shape(client):
    assert_error(client.get("/nope"), 404, "not_found")
    assert_error(client.get("/api/auth/login"), 405, "method_not_allowed")
    assert_error(client.post("/api/auth/login", content="{oops"), 422, "bad_request")
    assert_error(client.post("/api/auth/login"), 422, "bad_request")
    assert_error(client.post("/api/auth/login", json=[1]), 422, "bad_request")


def test_crash_hides_details(client, monkeypatch):
    def crash(*_):
        raise RuntimeError("secret detail")

    monkeypatch.setattr("app.routes.auth.create_token", crash)
    response = client.post("/api/eval/token", json=EVAL)
    assert_error(response, 500, "server_error")
    assert "secret" not in response.text


def test_will_not_start_without_jwt_secret():
    run = subprocess.run(
        [sys.executable, "-c", "import app.main"],
        cwd=Path(__file__).parents[1],
        env={**os.environ, "JWT_SECRET": ""},
        capture_output=True,
        text=True,
    )
    assert run.returncode != 0
    assert "JWT_SECRET is missing" in run.stderr
