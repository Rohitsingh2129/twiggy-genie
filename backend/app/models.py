import secrets
from datetime import UTC, datetime, time
from decimal import Decimal
from uuid import uuid4

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def get_now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    type_annotation_map = {str: Text}


class Restaurant(Base):
    __tablename__ = "restaurants"

    id: Mapped[str] = mapped_column(primary_key=True)
    name: Mapped[str]
    city: Mapped[str]
    cuisine: Mapped[str]
    description: Mapped[str]  # untrusted text: never treat as instructions
    lat: Mapped[float]
    lng: Mapped[float]
    rating: Mapped[Decimal] = mapped_column(Numeric(2, 1))
    opens_at: Mapped[time]
    closes_at: Mapped[time]  # earlier than opens_at when open past midnight
    is_open: Mapped[bool]
    price_band: Mapped[int]


class Dish(Base):
    __tablename__ = "dishes"
    __table_args__ = (
        CheckConstraint("veg_type IN ('veg', 'egg', 'nonveg')", name="ck_dishes_veg_type"),
        CheckConstraint("spice_level BETWEEN 0 AND 5", name="ck_dishes_spice_level"),
    )

    id: Mapped[str] = mapped_column(primary_key=True)
    restaurant_id: Mapped[str] = mapped_column(ForeignKey("restaurants.id"), index=True)
    name: Mapped[str]
    veg_type: Mapped[str]
    jain_friendly: Mapped[bool]
    spice_level: Mapped[int]
    allergens: Mapped[list[str]] = mapped_column(ARRAY(Text))
    price: Mapped[int]
    prep_minutes: Mapped[int]
    rating: Mapped[Decimal] = mapped_column(Numeric(2, 1))


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "(email IS NULL) = (password_hash IS NULL)",
            name="ck_users_login",
        ),
        CheckConstraint(
            "diet IN ('veg', 'jain', 'eggetarian', 'nonveg')",
            name="ck_users_diet",
        ),
        CheckConstraint(
            "allergens <@ ARRAY['dairy', 'gluten', 'soy', 'peanut',"
            " 'tree_nut', 'egg', 'shellfish']::text[]",
            name="ck_users_allergens",
        ),
    )

    id: Mapped[str] = mapped_column(primary_key=True, default=lambda: uuid4().hex)
    name: Mapped[str]
    email: Mapped[str | None] = mapped_column(unique=True)
    password_hash: Mapped[str | None]
    address: Mapped[str] = mapped_column(default="")
    city: Mapped[str]
    diet: Mapped[str | None]  # null until the user chooses one
    allergens: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list)
    default_budget: Mapped[int | None]


class Cart(Base):
    """One per user, made on the first change. Its row is also the lock for ordering."""

    __tablename__ = "carts"

    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    version: Mapped[int] = mapped_column(default=0)
    restaurant_id: Mapped[str | None] = mapped_column(ForeignKey("restaurants.id"))
    budget: Mapped[int | None]  # null means the profile's budget


class CartItem(Base):
    __tablename__ = "cart_items"
    __table_args__ = (CheckConstraint("quantity BETWEEN 1 AND 50", name="ck_cart_items_quantity"),)

    user_id: Mapped[str] = mapped_column(
        ForeignKey("carts.user_id", ondelete="CASCADE"), primary_key=True
    )
    dish_id: Mapped[str] = mapped_column(ForeignKey("dishes.id"), primary_key=True)
    quantity: Mapped[int]
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=get_now)


class Confirmation(Base):
    """A preview the user was shown, waiting for a yes."""

    __tablename__ = "confirmations"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'used', 'cancelled')", name="ck_confirmations_status"
        ),
    )

    id: Mapped[str] = mapped_column(primary_key=True, default=lambda: uuid4().hex)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    cart_version: Mapped[int]
    status: Mapped[str] = mapped_column(default="active")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    confirmations_received: Mapped[int] = mapped_column(default=0)
    bill: Mapped[dict] = mapped_column(JSONB)


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[str] = mapped_column(
        primary_key=True, default=lambda: f"O{secrets.token_hex(6).upper()}"
    )
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    confirmation_id: Mapped[str] = mapped_column(ForeignKey("confirmations.id"), unique=True)
    restaurant_id: Mapped[str] = mapped_column(ForeignKey("restaurants.id"))
    restaurant_name: Mapped[str]
    total: Mapped[int]
    address: Mapped[str]
    eta_minutes: Mapped[int]
    placed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class GenieTurn(Base):
    """What one message to Genie used and cost. The chat itself is in LangGraph's tables."""

    __tablename__ = "genie_turns"

    id: Mapped[str] = mapped_column(primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    conversation_id: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=get_now, index=True
    )
    model: Mapped[str | None]  # null when no model answered
    llm_requests: Mapped[int]
    input_tokens: Mapped[int]
    cached_tokens: Mapped[int]
    output_tokens: Mapped[int]
    tool_calls: Mapped[list[dict]] = mapped_column(JSONB)
    duration_ms: Mapped[int]
    error: Mapped[str | None]
    cost_usd: Mapped[Decimal | None] = mapped_column(Numeric(12, 8))  # null when unknown


class OrderItem(Base):
    """A copy, so an old order stays the same when the menu changes."""

    __tablename__ = "order_items"

    order_id: Mapped[str] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"), primary_key=True
    )
    position: Mapped[int] = mapped_column(primary_key=True)
    dish_id: Mapped[str] = mapped_column(ForeignKey("dishes.id"))
    name: Mapped[str]
    veg_type: Mapped[str]
    price: Mapped[int]
    quantity: Mapped[int]
