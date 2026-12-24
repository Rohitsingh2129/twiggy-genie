from datetime import time
from decimal import Decimal
from uuid import uuid4
from sqlalchemy import CheckConstraint, ForeignKey, Numeric, Text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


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