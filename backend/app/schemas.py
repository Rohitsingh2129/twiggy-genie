import re
from typing import Annotated

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StrictInt,
    StringConstraints,
)

DIETS = ["veg", "jain", "eggetarian", "nonveg"]
ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"]
CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"]


def build_choice(allowed: list[str]) -> BeforeValidator:
    """Ignores capitals, spaces, hyphens and underscores. Refuses anything not in the list."""

    def simplify(text: str) -> str:
        return re.sub(r"[\s_-]", "", text).lower()

    known = {simplify(value): value for value in allowed}

    def find(value: object) -> str:
        if not isinstance(value, str) or simplify(value) not in known:
            raise ValueError("unknown value")
        return known[simplify(value)]

    return BeforeValidator(find)


def sort_allergens(allergens: list[str]) -> list[str]:
    """Also removes repeats."""
    return [allergen for allergen in ALLERGENS if allergen in allergens]


# The patterns refuse the zero character, which Postgres can't store.
Name = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=60, pattern=r"^[^\x00]+$"),
]
Address = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=200, pattern=r"^[^\x00]*$")
]
Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        to_lower=True,
        max_length=254,
        pattern=r"^[^\s@\x00]+@[^\s@\x00]+\.[^\s@\x00]+$",
    ),
]
RecordId = Annotated[str, StringConstraints(max_length=64, pattern=r"^[^\x00]+$")]
Diet = Annotated[str, build_choice(DIETS)]
City = Annotated[str, build_choice(CITIES)]
Allergens = Annotated[list[Annotated[str, build_choice(ALLERGENS)]], AfterValidator(sort_allergens)]
Budget = Annotated[int, Field(ge=50, le=1_000_000)]


class SignupBody(BaseModel):
    name: Name
    email: Email
    password: Annotated[str, Field(min_length=8, max_length=128)]


class LoginBody(BaseModel):
    email: Email
    password: Annotated[str, Field(max_length=128)]


class EvalBody(BaseModel):
    diet: Diet
    allergens: Allergens = []
    city: City
    budget: Budget | None = None


class AddItemBody(BaseModel):
    dish_id: RecordId
    quantity: StrictInt
    replace: bool = False


class QuantityBody(BaseModel):
    quantity: StrictInt


class PlaceBody(BaseModel):
    confirmation_id: RecordId


class ShownPreview(BaseModel):
    confirmation_id: RecordId
    confirmations_received: StrictInt


class ChatBody(BaseModel):
    conversation_id: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,64}$")]
    message: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=1000, pattern=r"^[^\x00]+$"
        ),
    ]
    shown_preview: ShownPreview | None = None


class ProfileBody(BaseModel):
    """Every field must be sent. An email is ignored, because it can't be changed."""

    name: Name
    address: Address
    city: City
    diet: Diet
    allergens: Allergens
    default_budget: Budget | None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    email: str


class SignedIn(BaseModel):
    token: str
    user: UserOut


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    email: str | None  # null only for eval users
    address: str
    city: str
    diet: str | None  # null until the user chooses one
    allergens: list[str]
    default_budget: int | None


BUDGET_ERROR = ("bad_budget", "Enter a budget from ₹50 to ₹10,00,000, or leave it empty.")

# What the user reads when a field is missing or wrong.
FIELD_ERRORS = {
    "name": ("bad_name", "Enter a name of up to 60 characters."),
    "email": ("bad_email", "Enter an email address like name@example.com."),
    "password": ("weak_password", "Use a password of 8 to 128 characters."),
    "address": ("bad_address", "Enter an address of up to 200 characters."),
    "city": ("bad_city", f"Choose one of these cities: {', '.join(CITIES)}."),
    "diet": ("bad_diet", "Choose what you eat: veg, Jain, eggetarian or non-veg."),
    "allergens": (
        "bad_allergens",
        f"Choose allergens only from this list: {', '.join(ALLERGENS).replace('_', ' ')}.",
    ),
    "exclude_allergens": (
        "bad_allergens",
        f"Choose allergens only from this list: {', '.join(ALLERGENS).replace('_', ' ')}.",
    ),
    "message": ("bad_message", "Write a message of up to 1,000 characters."),
    "quantity": ("bad_quantity", "Choose a quantity from 1 to 50."),
    "budget": BUDGET_ERROR,
    "default_budget": BUDGET_ERROR,
}
