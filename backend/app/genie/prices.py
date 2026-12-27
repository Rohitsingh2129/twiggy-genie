"""What Gemini costs, from prices.json. Used for each saved turn and by the evals."""

import json
from collections.abc import Mapping
from pathlib import Path

PRICES = json.loads((Path(__file__).parent / "prices.json").read_text(encoding="utf-8"))


def calculate_cost(tokens_by_model: Mapping[str, Mapping[str, int]]) -> float | None:
    """In US dollars, or None when a model's price is missing or incomplete."""
    total = 0.0
    for model, used in tokens_by_model.items():
        price = PRICES["models"].get(model, {})
        if not used.keys() <= price.keys():
            return None
        fresh = used["input"] - used["cached_input"]
        total += fresh * price["input"] + used["cached_input"] * price["cached_input"]
        total += used["output"] * price["output"]
    return total / PRICES["per_tokens"]
