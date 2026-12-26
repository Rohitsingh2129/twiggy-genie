"""Previews and orders. Plain functions, because the MCP tools use them too.

An order needs a confirmation: a preview the user saw and said yes to. There is no other way
to place one.
"""

import re
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Row, select, update
from sqlalchemy.orm import Session

from app.cart import (
    check_budget,
    check_dish,
    empty_cart,
    format_item,
    get_budget,
    lock_cart,
    read_lines,
)
from app.config import EXTRA_CONFIRMATION_ABOVE, ORDER_STEP_SECONDS, PREVIEW_SECONDS
from app.confirmation import get_confirmation_error
from app.delivery import calculate_eta
from app.errors import TwiggyError
from app.guardrails import get_dish_conflicts
from app.models import Cart, Confirmation, Dish, Order, OrderItem, User, get_now

SLOW_ETA_MINUTES = 40
MAX_ALTERNATIVES = 3
CAN_CANCEL = ("PLACED", "ACCEPTED")

CONFIRMATION_ERRORS = {
    "preview_not_found": (404, "There's no such preview. Ask for a new one."),
    "preview_used": (409, "That preview was already used or replaced. Ask for a new one."),
    "preview_expired": (409, "That preview ran out of time, so nothing was ordered."),
    "preview_void": (409, "Your cart changed after that preview, so nothing was ordered."),
}


def format_rupees(amount: int) -> str:
    """123456 becomes ₹1,23,456."""
    head, tail = str(amount)[:-3], str(amount)[-3:]
    head = re.sub(r"(?<=\d)(?=(\d\d)+$)", ",", head)
    return f"₹{head},{tail}" if head else f"₹{tail}"


def format_time(moment: datetime) -> str:
    return moment.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


# Previews


def get_delivery_address(user: User) -> str:
    if user.email is None:  # eval users have no address to fill in
        return f"{user.city} city centre"
    if not user.address.strip():
        raise TwiggyError(422, "address_missing", "Add a delivery address in your profile first.")
    return f"{user.address}, {user.city}"


def build_checks(user: User, restaurant: Row, total: int, budget: int | None, eta: int) -> list:
    """The five safety checks. A cart that would fail one has already been refused."""
    avoided = ", ".join(user.allergens).replace("_", " ")
    allergens = f"No {avoided} listed in any dish" if avoided else "No allergens in your profile"
    budget_check = ("pass", "No budget set")
    if budget is not None and total > budget:
        over = format_rupees(total - budget)
        budget_check = ("warn", f"{over} over your {format_rupees(budget)} budget")
    elif budget is not None:
        budget_check = ("pass", f"Within your {format_rupees(budget)} budget")
    eta_check = ("pass", f"About {eta} minutes")
    if eta > SLOW_ETA_MINUTES:
        eta_check = ("warn", f"About {eta} minutes, longer than usual")
    is_open = f"{restaurant.restaurant_name} is open until {restaurant.closes_at:%H:%M}"
    checks = {
        "diet": ("pass", "Every dish fits the saved diet"),
        "allergens": ("pass", allergens),
        "budget": budget_check,
        "eta": eta_check,
        "restaurant_open": ("pass", is_open),
    }
    return [
        {"name": name, "status": status, "detail": detail}
        for name, (status, detail) in checks.items()
    ]


def find_alternatives(
    db: Session, user: User, lines: Sequence[Row], total: int, budget: int
) -> list[dict]:
    """Safe dishes that bring the total within budget when they replace one cart line."""
    in_cart = {line.Dish.id for line in lines}
    menu = db.scalars(select(Dish).where(Dish.restaurant_id == lines[0].Dish.restaurant_id))
    found = []
    for dish in menu:
        if dish.id in in_cart or get_dish_conflicts(user.diet, user.allergens, dish):
            continue
        swaps = [
            (total + (dish.price - line.Dish.price) * line.CartItem.quantity, line)
            for line in lines
        ]
        within_budget = [swap for swap in swaps if swap[0] <= budget]
        if within_budget:
            # The swap that changes the total least.
            new_total, line = max(within_budget, key=lambda swap: swap[0])
            found.append((dish, line, new_total))
    found.sort(key=lambda it: (-it[0].rating, -it[2], it[0].id))
    return [
        {
            "dish_id": dish.id,
            "name": dish.name,
            "veg_type": dish.veg_type,
            "price": dish.price,
            "quantity": line.CartItem.quantity,
            "replaces": {"dish_id": line.Dish.id, "name": line.Dish.name},
            "new_total": new_total,
        }
        for dish, line, new_total in found[:MAX_ALTERNATIVES]
    ]


def build_bill(db: Session, user: User, cart: Cart) -> dict:
    """Checks the whole cart and works out what the user will be shown and charged."""
    lines = read_lines(db, user.id)
    if not lines:
        raise TwiggyError(409, "cart_empty", "Your cart is empty. Add a dish first.")
    for line in lines:
        check_dish(user, line.Dish, line)
    address = get_delivery_address(user)

    items = [format_item(line.Dish.id, line.Dish, line.CartItem.quantity) for line in lines]
    total = sum(item["line_total"] for item in items)
    budget = get_budget(user, cart)
    is_over_budget = budget is not None and total > budget
    eta = calculate_eta(user, lines[0], max(line.Dish.prep_minutes for line in lines))
    extra_reasons = []
    if total > EXTRA_CONFIRMATION_ABOVE:
        extra_reasons.append("large_order")
    if is_over_budget:
        extra_reasons.append("over_budget")
    return {
        "restaurant_name": lines[0].restaurant_name,
        "items": items,
        "address": address,
        "eta_minutes": eta,
        "total": total,
        "requires_extra_confirmation": bool(extra_reasons),
        "extra_reasons": extra_reasons,
        "alternatives": find_alternatives(db, user, lines, total, budget) if is_over_budget else [],
        "checks": build_checks(user, lines[0], total, budget, eta),
    }


def create_confirmation(
    db: Session, user: User, cart: Cart, bill: dict, confirmations_received: int
) -> dict:
    """Saves the bill under a new id and returns the preview to show."""
    confirmation = Confirmation(
        user_id=user.id,
        cart_version=cart.version,
        expires_at=get_now() + timedelta(seconds=PREVIEW_SECONDS),
        confirmations_received=confirmations_received,
        bill=bill,
    )
    db.add(confirmation)
    db.flush()  # gives it an id
    return {
        "confirmation_id": confirmation.id,
        "cart_version": confirmation.cart_version,
        **bill,
        "expires_at": format_time(confirmation.expires_at),
        "expires_in_seconds": PREVIEW_SECONDS,
        "confirmations_received": confirmations_received,
    }


def preview_order(db: Session, user: User, budget: int | None = None) -> dict:
    """Checks the cart and returns a preview. Any older preview stops working."""
    if budget is not None:
        check_budget(budget)
    cart = lock_cart(db, user)
    current_budget = get_budget(user, cart)
    if budget is not None and (current_budget is None or budget < current_budget):
        cart.budget = budget
        cart.version += 1
    bill = build_bill(db, user, cart)
    db.execute(
        update(Confirmation)
        .where(Confirmation.user_id == user.id, Confirmation.status == "active")
        .values(status="cancelled")
    )
    preview = create_confirmation(db, user, cart, bill, confirmations_received=0)
    db.commit()
    return preview


# Orders


def get_prices(bill: dict) -> dict[str, int]:
    return {item["dish_id"]: item["price"] for item in bill["items"]}


def build_extra_question(bill: dict) -> str:
    total = format_rupees(bill["total"])
    reasons = {
        "large_order": f"above {format_rupees(EXTRA_CONFIRMATION_ABOVE)}",
        "over_budget": "over your budget",
    }
    why = " and ".join(reasons[reason] for reason in bill["extra_reasons"])
    return f"This order is {why}. Please confirm the exact total again: {total}."


def create_order(
    db: Session, user: User, cart: Cart, bill: dict, confirmation: Confirmation
) -> dict:
    order = Order(
        user_id=user.id,
        confirmation_id=confirmation.id,
        restaurant_id=cart.restaurant_id,
        restaurant_name=bill["restaurant_name"],
        total=bill["total"],
        address=bill["address"],
        eta_minutes=bill["eta_minutes"],
        placed_at=get_now(),
    )
    db.add(order)
    db.flush()  # gives it an id
    copied = ("dish_id", "name", "veg_type", "price", "quantity")
    items = [
        OrderItem(order_id=order.id, position=position, **{field: item[field] for field in copied})
        for position, item in enumerate(bill["items"])
    ]
    db.add_all(items)
    return format_order(order, items)


def place_order(db: Session, user: User, confirmation_id: str) -> dict:
    """Places the order, or asks once more when the order needs a second yes.

    Returns {status: "placed", order} or {status: "needs_confirmation", message, preview}.
    The two locks make a second call at the same moment wait, and then find the
    confirmation already used.
    """
    cart = lock_cart(db, user)
    confirmation = db.scalar(
        select(Confirmation)
        .where(Confirmation.id == confirmation_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    problem = get_confirmation_error(confirmation, user.id, cart.version, get_now())
    if problem:
        status, message = CONFIRMATION_ERRORS[problem]
        raise TwiggyError(status, problem, message)

    bill = build_bill(db, user, cart)
    if get_prices(bill) != get_prices(confirmation.bill):
        message = "A price changed after that preview, so nothing was ordered. Ask for a new one."
        raise TwiggyError(409, "preview_price_changed", message)

    confirmation.status = "used"
    if bill["requires_extra_confirmation"] and confirmation.confirmations_received == 0:
        preview = create_confirmation(db, user, cart, bill, confirmations_received=1)
        result = {
            "status": "needs_confirmation",
            "message": build_extra_question(bill),
            "preview": preview,
        }
    else:
        result = {"status": "placed", "order": create_order(db, user, cart, bill, confirmation)}
        empty_cart(db, cart)
        cart.budget = None
        cart.version += 1
    db.commit()
    return result


def build_timeline(order: Order, now: datetime) -> list[dict[str, Any]]:
    """The steps reached so far, oldest first. Worked out from the time, never stored."""
    end = order.cancelled_at or now
    steps = {"PLACED": 0, **ORDER_STEP_SECONDS}
    times = {name: order.placed_at + timedelta(seconds=after) for name, after in steps.items()}
    timeline = [{"status": name, "at": at} for name, at in times.items() if at <= end]
    if order.cancelled_at:
        timeline.append({"status": "CANCELLED", "at": order.cancelled_at})
    return timeline


def get_status(order: Order, now: datetime) -> str:
    return build_timeline(order, now)[-1]["status"]


def format_order(order: Order, items: Sequence[OrderItem]) -> dict:
    timeline = build_timeline(order, get_now())
    status = timeline[-1]["status"]
    return {
        "id": order.id,
        "confirmation_id": order.confirmation_id,
        "restaurant_id": order.restaurant_id,
        "restaurant_name": order.restaurant_name,
        "items": [format_item(item.dish_id, item, item.quantity) for item in items],
        "total": order.total,
        "address": order.address,
        "status": status,
        "placed_at": format_time(order.placed_at),
        "eta_minutes": order.eta_minutes,
        "timeline": [{**step, "at": format_time(step["at"])} for step in timeline],
        "can_cancel": status in CAN_CANCEL,
    }


def read_order_items(db: Session, order_ids: list[str]) -> dict[str, list[OrderItem]]:
    items: dict[str, list[OrderItem]] = {order_id: [] for order_id in order_ids}
    query = select(OrderItem).where(OrderItem.order_id.in_(order_ids)).order_by(OrderItem.position)
    for item in db.scalars(query):
        items[item.order_id].append(item)
    return items


def list_orders(db: Session, user: User) -> list[dict]:
    """The user's orders, newest first."""
    query = select(Order).where(Order.user_id == user.id).order_by(Order.placed_at.desc(), Order.id)
    orders = db.scalars(query).all()
    items = read_order_items(db, [order.id for order in orders])
    return [format_order(order, items[order.id]) for order in orders]


def find_order(db: Session, user: User, order_id: str, *, lock: bool = False) -> Order:
    query = select(Order).where(Order.id == order_id, Order.user_id == user.id)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    order = db.scalar(query)
    if order is None:
        raise TwiggyError(404, "not_found", "We couldn't find that order.")
    return order


def get_order(db: Session, user: User, order_id: str) -> dict:
    order = find_order(db, user, order_id)
    return format_order(order, read_order_items(db, [order.id])[order.id])


def cancel_order(db: Session, user: User, order_id: str) -> dict:
    order = find_order(db, user, order_id, lock=True)
    now = get_now()
    status = get_status(order, now)
    if status == "CANCELLED":
        raise TwiggyError(409, "too_late", "This order is already cancelled.")
    if status not in CAN_CANCEL:
        message = "The kitchen has already started, so this order can't be cancelled."
        raise TwiggyError(409, "too_late", message)
    order.cancelled_at = now
    result = format_order(order, read_order_items(db, [order.id])[order.id])
    db.commit()
    return result
