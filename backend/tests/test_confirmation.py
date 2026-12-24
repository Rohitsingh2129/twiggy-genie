from datetime import UTC, datetime, timedelta

import pytest

from app.confirmation import get_confirmation_error
from app.models import Confirmation

NOW = datetime(2026, 12, 24, 12, 0, tzinfo=UTC)
LATER = NOW + timedelta(seconds=1)


def build_confirmation(**changes):
    values = {"user_id": "me", "status": "active", "expires_at": LATER, "cart_version": 3}
    return Confirmation(**{**values, **changes})


@pytest.mark.parametrize(
    "changes, error",
    [
        ({}, None),
        ({"user_id": "someone else"}, "preview_not_found"),
        ({"status": "used"}, "preview_used"),
        ({"status": "cancelled"}, "preview_used"),
        ({"expires_at": NOW}, "preview_expired"),  # the exact second counts as expired
        ({"expires_at": NOW - timedelta(days=1)}, "preview_expired"),
        ({"cart_version": 2}, "preview_void"),
        ({"cart_version": 4}, "preview_void"),
    ],
)
def test_each_error(changes, error):
    assert get_confirmation_error(build_confirmation(**changes), "me", 3, NOW) == error


def test_missing():
    assert get_confirmation_error(None, "me", 3, NOW) == "preview_not_found"


def test_order_of_checks():
    wrong = {"user_id": "x", "status": "used", "expires_at": NOW, "cart_version": 1}
    found = []
    for field in ["user_id", "status", "expires_at", "cart_version"]:
        found.append(get_confirmation_error(build_confirmation(**wrong), "me", 3, NOW))
        del wrong[field]
    assert found == ["preview_not_found", "preview_used", "preview_expired", "preview_void"]
