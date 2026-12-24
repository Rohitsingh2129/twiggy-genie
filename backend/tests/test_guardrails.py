from types import SimpleNamespace

import pytest

from app.guardrails import get_dish_conflicts


def dish(veg_type="veg", jain_friendly=True, allergens=()):
    return SimpleNamespace(
        veg_type=veg_type, jain_friendly=jain_friendly, allergens=list(allergens)
    )


def test_safe_dish_has_no_conflicts():
    assert get_dish_conflicts("veg", ["peanut"], dish()) == []


@pytest.mark.parametrize("veg_type", ["egg", "nonveg"])
def test_veg_blocks_egg_and_meat(veg_type):
    assert get_dish_conflicts("veg", [], dish(veg_type)) == ["Not vegetarian"]


def test_eggetarian_allows_egg_but_not_meat():
    assert get_dish_conflicts("eggetarian", [], dish("egg")) == []
    assert get_dish_conflicts("eggetarian", [], dish("nonveg")) != []


def test_jain_needs_jain_friendly():
    assert get_dish_conflicts("jain", [], dish(jain_friendly=False)) == ["Not Jain-friendly"]


def test_allergens_block_every_diet():
    assert get_dish_conflicts("nonveg", ["tree_nut"], dish(allergens=["tree_nut"])) == [
        "Contains tree nut"
    ]


def test_unknown_diet_stops():
    with pytest.raises(ValueError):
        get_dish_conflicts("vegan", [], dish())


def test_no_diet_chosen_blocks_everything():
    assert get_dish_conflicts(None, [], dish()) != []
