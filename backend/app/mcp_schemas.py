from typing import Literal

from pydantic import BaseModel

VegType = Literal["veg", "egg", "nonveg"]
OrderStatus = Literal[
    "PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"
]


class DishResult(BaseModel):
    id: str
    restaurant_id: str
    restaurant_name: str
    name: str
    veg_type: VegType
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    price: int
    rating: float
    eta_minutes: int
    available: bool
    conflicts: list[str]


class OptionResult(DishResult):
    reason: str


class SearchResult(BaseModel):
    dishes: list[OptionResult]
    reason: str | None
    closest: OptionResult | None


class RestaurantResult(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    rating: float
    is_open: bool
    opens_at: str
    closes_at: str
    price_band: int
    price_from: int
    eta_minutes: int
    veg_dish_count: int
    dish_count: int


class MenuResult(BaseModel):
    restaurant: RestaurantResult
    dishes: list[DishResult]


class ItemResult(BaseModel):
    dish_id: str
    name: str
    veg_type: VegType
    price: int
    quantity: int
    line_total: int
    person: None = None


class CartResult(BaseModel):
    version: int
    restaurant_id: str | None
    restaurant_name: str | None
    items: list[ItemResult]
    subtotal: int
    budget: int | None
    group_code: None = None


class CheckResult(BaseModel):
    name: Literal["diet", "allergens", "budget", "eta", "restaurant_open"]
    status: Literal["pass", "warn", "fail"]
    detail: str


class ReplacedDish(BaseModel):
    dish_id: str
    name: str


class AlternativeResult(BaseModel):
    dish_id: str
    name: str
    veg_type: VegType
    price: int
    quantity: int
    replaces: ReplacedDish
    new_total: int


class PreviewResult(BaseModel):
    confirmation_id: str
    cart_version: int
    restaurant_name: str
    items: list[ItemResult]
    address: str
    eta_minutes: int
    total: int
    requires_extra_confirmation: bool
    extra_reasons: list[Literal["large_order", "over_budget"]]
    alternatives: list[AlternativeResult]
    checks: list[CheckResult]
    expires_at: str
    expires_in_seconds: int
    confirmations_received: int


class TimelineStep(BaseModel):
    status: OrderStatus
    at: str


class OrderResult(BaseModel):
    id: str
    confirmation_id: str
    restaurant_id: str
    restaurant_name: str
    items: list[ItemResult]
    total: int
    address: str
    status: OrderStatus
    placed_at: str
    eta_minutes: int
    timeline: list[TimelineStep]
    can_cancel: bool


class PlaceOrderResult(BaseModel):
    status: Literal["placed", "needs_confirmation"]
    order: OrderResult | None = None
    question: str | None = None
    preview: PreviewResult | None = None
