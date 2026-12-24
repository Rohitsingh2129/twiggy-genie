from collections.abc import Iterable
from typing import Any

DIETS = {"veg", "jain", "eggetarian", "nonveg"}


def get_dish_conflicts(diet: str | None, allergens: Iterable[str], dish: Any) -> list[str]:
    """Why this diet and these allergens rule the dish out, in words. Empty when it is fine."""
    if diet is None:
        return ["Choose your diet in your profile first"]
    if diet not in DIETS:
        raise ValueError(f"Unknown diet: {diet}")
    conflicts = []

    if diet == "jain" and not dish.jain_friendly:
        conflicts.append("Not Jain-friendly")
    elif diet == "veg" and dish.veg_type != "veg":
        conflicts.append("Not vegetarian")
    elif diet == "eggetarian" and dish.veg_type == "nonveg":
        conflicts.append("Contains meat or fish")

    for allergen in allergens:
        if allergen in dish.allergens:
            conflicts.append(f"Contains {allergen.replace('_', ' ')}")

    return conflicts
