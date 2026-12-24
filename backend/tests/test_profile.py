from uuid import uuid4

import pytest

PROFILE = {
    "name": "Asha",
    "address": "14 Lake View Road",
    "city": "Bengaluru",
    "diet": "veg",
    "allergens": ["peanut"],
    "default_budget": 600,
}


@pytest.fixture
def new_user(client):
    def create():
        email = f"{uuid4().hex}@example.com"
        body = {"name": "Asha", "email": email, "password": "correct horse"}
        token = client.post("/api/auth/signup", json=body).json()["token"]
        return email, {"Authorization": f"Bearer {token}"}

    return create


def test_save_and_read(client, new_user):
    email, headers = new_user()
    saved = client.put("/api/profile", json=PROFILE, headers=headers)
    assert saved.status_code == 200
    assert saved.json() == {**PROFILE, "email": email}
    assert client.get("/api/profile", headers=headers).json() == saved.json()


def test_spelling_is_tidied(client, new_user):
    _, headers = new_user()
    body = {
        **PROFILE,
        "diet": "NON veg",
        "city": "MUMBAI",
        "allergens": ["Tree-Nut", "tree_nut", " Egg"],
    }
    saved = client.put("/api/profile", json=body, headers=headers).json()
    assert (saved["diet"], saved["city"], saved["allergens"]) == (
        "nonveg",
        "Mumbai",
        ["tree_nut", "egg"],
    )


@pytest.mark.parametrize(
    "changes, code",
    [
        ({"diet": None}, "bad_diet"),
        ({"diet": ""}, "bad_diet"),
        ({"allergens": ["peanut", "kiwi"]}, "bad_allergens"),
        ({"allergens": "peanut"}, "bad_allergens"),
        ({"city": "Goa"}, "bad_city"),
        ({"default_budget": 49}, "bad_budget"),
        ({"name": ""}, "bad_name"),
        ({"address": "a\x00b"}, "bad_address"),
    ],
)
def test_bad_field_saves_nothing(client, new_user, changes, code):
    _, headers = new_user()
    before = client.get("/api/profile", headers=headers).json()
    response = client.put("/api/profile", json={**PROFILE, **changes}, headers=headers)
    assert response.status_code == 422
    assert response.json().keys() == {"code", "message"}
    assert response.json()["code"] == code
    assert client.get("/api/profile", headers=headers).json() == before


@pytest.mark.parametrize("missing", ["diet", "allergens", "default_budget"])
def test_every_field_must_be_sent(client, new_user, missing):
    _, headers = new_user()
    body = {key: value for key, value in PROFILE.items() if key != missing}
    assert client.put("/api/profile", json=body, headers=headers).status_code == 422


def test_email_cannot_change(client, new_user):
    email, headers = new_user()
    body = {**PROFILE, "email": "other@example.com"}
    assert client.put("/api/profile", json=body, headers=headers).json()["email"] == email


def test_a_token_only_reaches_its_own_profile(client, new_user):
    (email_a, a), (email_b, b) = new_user(), new_user()
    client.put("/api/profile", json={**PROFILE, "name": "A", "allergens": ["egg"]}, headers=a)
    client.put("/api/profile", json={**PROFILE, "name": "B", "allergens": ["soy"]}, headers=b)
    profile_a = client.get("/api/profile", headers=a).json()
    profile_b = client.get("/api/profile", headers=b).json()
    assert (profile_a["name"], profile_a["email"], profile_a["allergens"]) == (
        "A",
        email_a,
        ["egg"],
    )
    assert (profile_b["name"], profile_b["email"], profile_b["allergens"]) == (
        "B",
        email_b,
        ["soy"],
    )
