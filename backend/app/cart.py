"""The cart. Plain functions, because the MCP tools use them too.

A function that changes the cart locks it first, so two changes at once can't mix, and
saves everything together at the end.
"""

from collections.abc import Sequence
from typing import Any

from sqlalchemy import Row, delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.errors import TwiggyError
from app.guardrails import get_dish_conflicts
from app.models import Cart, CartItem, Dish, Restaurant, User

MAX_QUANTITY = 50
MAX_BUDGET = 1_000_000

# Chosen one by one, so the untrusted description is never read.
RESTAURANT_COLUMNS = (
    Restaurant.name.label("restaurant_name"),
    Restaurant.city,
    Restaurant.is_open,
    Restaurant.closes_at,
    Restaurant.lat,
    Restaurant.lng,
)


def lock_cart(db: Session, user: User) -> Cart:
    """Makes the cart if needed and holds it until the transaction ends."""
    statement = (
        insert(Cart)
        .values(user_id=user.id, version=0)
        .on_conflict_do_update(index_elements=[Cart.user_id], set_={"version": Cart.version})
        .returning(Cart)
    )
    cart = db.scalars(statement, execution_options={"populate_existing": True}).one()
    # The profile may have changed while this request waited for the lock.
    db.refresh(user)
    return cart


def read_lines(db: Session, user_id: str) -> Sequence[Row]:
    """The cart's items, each with its dish and restaurant, oldest first."""
    return db.execute(
        select(CartItem, Dish, *RESTAURANT_COLUMNS)
        .join(Dish, CartItem.dish_id == Dish.id)
        .join(Restaurant, Dish.restaurant_id == Restaurant.id)
        .where(CartItem.user_id == user_id)
        .order_by(CartItem.added_at, CartItem.dish_id)
    ).all()


def get_budget(user: User, cart: Cart | None) -> int | None:
    if cart is None or cart.budget is None:
        return user.default_budget
    return cart.budget


def format_item(dish_id: str, dish: Any, quantity: int) -> dict:
    """`dish` is a menu dish or an ordered item."""
    return {
        "dish_id": dish_id,
        "name": dish.name,
        "veg_type": dish.veg_type,
        "price": dish.price,
        "quantity": quantity,
        "line_total": dish.price * quantity,
        "person": None,  # for group orders, later
    }


def format_cart(db: Session, user: User, cart: Cart | None) -> dict:
    lines = read_lines(db, user.id) if cart else []
    items = [format_item(line.Dish.id, line.Dish, line.CartItem.quantity) for line in lines]
    return {
        "version": cart.version if cart else 0,
        "restaurant_id": cart.restaurant_id if cart else None,
        "restaurant_name": lines[0].restaurant_name if lines else None,
        "items": items,
        "subtotal": sum(item["line_total"] for item in items),
        "budget": get_budget(user, cart),
        "group_code": None,
    }


def save_change(db: Session, user: User, cart: Cart) -> dict:
    """Raises the version, which voids any open preview, and returns the new cart."""
    cart.version += 1
    result = format_cart(db, user, cart)
    db.commit()
    return result


def check_quantity(quantity: int) -> None:
    if not 1 <= quantity <= MAX_QUANTITY:
        raise TwiggyError(422, "bad_quantity", f"Choose a quantity from 1 to {MAX_QUANTITY}.")


def check_budget(budget: int) -> None:
    if not 1 <= budget <= MAX_BUDGET:
        raise TwiggyError(422, "bad_budget", "Choose a budget from ₹1 to ₹10,00,000.")


def check_dish(user: User, dish: Dish, restaurant: Any) -> None:
    """Refuses a dish this user can't order now. `restaurant` has RESTAURANT_COLUMNS."""
    name = restaurant.restaurant_name
    if not restaurant.is_open:
        message = f"{dish.name} can't be ordered. {name} is closed right now."
        raise TwiggyError(409, "restaurant_closed", message)
    if restaurant.city != user.city:
        message = f"{dish.name} can't be ordered. {name} only delivers in {restaurant.city}."
        raise TwiggyError(409, "outside_city", message)
    conflicts = get_dish_conflicts(user.diet, user.allergens, dish)
    if conflicts:
        message = f"{dish.name} can't be ordered. {'. '.join(conflicts)}."
        raise TwiggyError(422, "conflict", message)


def find_dish(db: Session, dish_id: str) -> Row:
    """The dish with its restaurant."""
    found = db.execute(
        select(Dish, *RESTAURANT_COLUMNS)
        .join(Restaurant, Dish.restaurant_id == Restaurant.id)
        .where(Dish.id == dish_id)
    ).one_or_none()
    if found is None:
        raise TwiggyError(404, "dish_not_found", "That dish is no longer on the menu.")
    return found


def find_item(db: Session, user: User, dish_id: str) -> CartItem | None:
    return db.get(CartItem, (user.id, dish_id), populate_existing=True)


def empty_cart(db: Session, cart: Cart) -> None:
    db.execute(delete(CartItem).where(CartItem.user_id == cart.user_id))
    cart.restaurant_id = None


def get_cart(db: Session, user: User) -> dict:
    return format_cart(db, user, db.get(Cart, user.id))


def add_item(
    db: Session, user: User, dish_id: str, quantity: int, *, replace: bool = False
) -> dict:
    """Adds to the quantity already there. `replace` allows switching restaurant."""
    check_quantity(quantity)
    cart = lock_cart(db, user)
    found = find_dish(db, dish_id)
    dish = found.Dish
    check_dish(user, dish, found)

    if cart.restaurant_id not in (None, dish.restaurant_id):
        if not replace:
            name = db.scalar(select(Restaurant.name).where(Restaurant.id == cart.restaurant_id))
            message = f"Your cart has dishes from {name}. One order comes from one restaurant."
            raise TwiggyError(409, "different_restaurant", message)
        empty_cart(db, cart)

    item = find_item(db, user, dish_id)
    if item:
        check_quantity(item.quantity + quantity)
        item.quantity += quantity
    else:
        db.add(CartItem(user_id=user.id, dish_id=dish_id, quantity=quantity))
    cart.restaurant_id = dish.restaurant_id
    return save_change(db, user, cart)


def set_quantity(db: Session, user: User, dish_id: str, quantity: int) -> dict:
    check_quantity(quantity)
    cart = lock_cart(db, user)
    item = find_item(db, user, dish_id)
    if item is None:
        raise TwiggyError(404, "not_in_cart", "That dish is no longer in your cart.")
    if quantity == item.quantity:
        return format_cart(db, user, cart)
    if quantity > item.quantity:
        # Asking for less is always fine, even if the dish can't be ordered any more.
        found = find_dish(db, dish_id)
        check_dish(user, found.Dish, found)
    item.quantity = quantity
    return save_change(db, user, cart)


def remove_item(db: Session, user: User, dish_id: str) -> dict:
    """Changes nothing if the dish isn't in the cart."""
    cart = lock_cart(db, user)
    item = find_item(db, user, dish_id)
    if item is None:
        return format_cart(db, user, cart)
    db.delete(item)
    db.flush()
    left = db.scalar(select(func.count()).where(CartItem.user_id == user.id))
    if not left:
        cart.restaurant_id = None
    return save_change(db, user, cart)


def set_budget(db: Session, user: User, budget: int | None) -> dict:
    """Sets the budget for this cart only. None goes back to the profile's budget."""
    if budget is not None:
        check_budget(budget)
    cart = lock_cart(db, user)
    if budget == cart.budget:
        return format_cart(db, user, cart)
    cart.budget = budget
    return save_change(db, user, cart)


def save_profile(db: Session, user: User, values: dict[str, Any]) -> None:
    """Saves the profile and the cart together, because the cart was checked against it."""
    cart = lock_cart(db, user)
    changes = {field: value for field, value in values.items() if getattr(user, field) != value}
    if not changes:
        return
    for field, value in changes.items():
        setattr(user, field, value)
    if "city" in changes:
        empty_cart(db, cart)
    if "default_budget" in changes:
        cart.budget = None  # the budget just saved is the newer one
    cart.version += 1
    db.commit()
