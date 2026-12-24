from datetime import datetime

from app.models import Confirmation


def get_confirmation_error(
    confirmation: Confirmation | None,
    user_id: str,
    current_cart_version: int,
    current_time: datetime,
) -> str | None:
    """Why this confirmation can't place an order, or None when it can."""
    if confirmation is None or confirmation.user_id != user_id:
        return "preview_not_found"
    if confirmation.status != "active":
        return "preview_used"
    if current_time >= confirmation.expires_at:
        return "preview_expired"
    if confirmation.cart_version != current_cart_version:
        return "preview_void"
    return None
