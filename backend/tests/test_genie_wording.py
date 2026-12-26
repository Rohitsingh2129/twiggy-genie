import pytest
from langchain_core.messages import AIMessage, HumanMessage

from app.genie.memory import copy_memory, keep_recent
from app.genie.wording import (
    claims_an_order,
    correct_saved_allergy,
    find_allergens,
    read_reply,
    remove_markdown,
)


@pytest.mark.parametrize(
    "text",
    ["yes", "Yes!", "haan", "ha", "haan ji", "confirm", "ok order it", "Yes, place it.", "हाँ"]
    + ["yes please", "place order", "order kar do", "haan, confirm"],
)
def test_plain_yes(text):
    assert read_reply(text) == "yes"


@pytest.mark.parametrize("text", ["no", "No thanks.", "nahi", "नहीं", "nope"])
def test_plain_no(text):
    assert read_reply(text) == "no"


@pytest.mark.parametrize(
    "text",
    ["yes but make it 3", "yes and add a coke", "ok", "haha", "no onions", "confirm the address?"]
    + ["yes if it has no peanuts", "don't order it", "not yes", "order it with extra cheese", ""],
)
def test_anything_else_is_a_request(text):
    assert read_reply(text) is None


@pytest.mark.parametrize(
    "text, allergens",
    [
        ("I'm allergic to peanuts", ["peanut"]),
        ("no peanuts, I'm allergic", ["peanut"]),
        ("mujhe kaju se allergy hai", ["tree_nut"]),
        ("मुझे मूंगफली से एलर्जी है", ["peanut"]),
        ("nut allergy, and egg allergy too", ["peanut", "tree_nut", "egg"]),
        ("I'm not allergic to peanuts", []),
        ("no allergies, paneer please", []),
        ("something with peanuts", []),
    ],
)
def test_allergies(text, allergens):
    assert find_allergens(text) == allergens


@pytest.mark.parametrize(
    "text, is_claim",
    [
        ("Your order has been placed!", True),
        ("Done, I've placed your order.", True),
        ("Aapka order ho gaya hai.", True),
        ("आपका ऑर्डर हो गया है।", True),
        ("Your order hasn't been placed yet.", False),
        ("Say yes and your order will be placed.", False),
        ("Here is Masala Dosa for ₹210. Say yes to order.", False),
    ],
)
def test_false_claims(text, is_claim):
    assert claims_an_order(text) is is_claim


@pytest.mark.parametrize(
    "text, is_claim",
    [
        ("Noted, I've saved your peanut allergy.", True),
        ("I have added peanut to your profile.", True),
        ("I've updated your allergies.", True),
        ("Your allergy is now saved.", True),
        ("Aapki allergy save kar di hai.", True),
        ("Got it, I've noted your allergy to peanuts.", False),
        ("Your saved allergies already cover egg.", False),
        ("You can save it to your profile.", False),
        ("I've added Paneer Tikka, which has no listed allergens.", False),
    ],
)
def test_an_allergy_is_never_called_saved(text, is_claim):
    fixed = correct_saved_allergy(f"{text} What would you like?", "english")
    assert ("Tap the button" in fixed) is is_claim and (text in fixed) is not is_claim
    assert fixed.endswith("What would you like?")


def test_markdown_is_removed():
    assert remove_markdown("## Hi\n* **Dosa** for `₹90`") == "Hi\nDosa for ₹90"


def test_only_recent_finished_turns_are_kept():
    call = {"name": "view_cart", "args": {}, "id": "1"}
    turns = [it for n in range(9) for it in (HumanMessage(f"q{n}"), AIMessage(f"a{n}"))]
    cut_off = [HumanMessage("q9"), AIMessage("", tool_calls=[call])]
    kept = keep_recent([*turns, *cut_off])
    assert [message.text for message in kept] == [
        t for n in range(3, 9) for t in (f"q{n}", f"a{n}")
    ]


def test_memory_is_copied():
    saved = copy_memory(None)
    copy_memory(saved)["known_dishes"]["D1"] = {}
    assert saved["known_dishes"] == {}
