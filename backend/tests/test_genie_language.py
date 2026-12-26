"""Genie answers in the language of the user's latest message."""

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from genie_chat import get_event, get_names, get_text, use
from langchain_core.messages import AIMessage, HumanMessage
from sqlalchemy import select

from app.genie.language import find_language, get_language, is_readable, keep_readable
from app.genie.memory import copy_memory
from app.genie.prompt import Profile, build_prompt
from app.genie.record import TurnRecord
from app.genie.reply import fix_language, fix_question
from app.genie.state import Find, Turn
from app.genie.vague import QUESTIONS
from app.genie.wording import TEXTS
from app.models import Dish, Restaurant

DATA = Path(__file__).parents[2] / "data"
HINDI = "यह लीजिए, आपके लिए कुछ तीखा।"
HINGLISH = "Yeh lijiye, aapke liye kuch teekha."
ENGLISH = "Here are some spicy options."


def make_turn(text="something spicy", allergens=(), **changes):
    profile = Profile("u1", "Pune", "veg", list(allergens), None)
    empty = dict.fromkeys(["twiggy", "models", "shown_preview", "emit", "is_disconnected"])
    return Turn(**empty, tools=[], profile=profile, record=TurnRecord(), text=text, **changes)


@pytest.mark.parametrize(
    "text, language",
    [
        ("Something spicy under 30", "english"),
        ("do you have a dosa to go, for me", "english"),
        ("chow mein under 200", "english"),
        ("I want Kadai Paneer", "english"),
        ("order from Khana Khazana", "english"),
        ("bhai, something spicy", "english"),
        ("the second one", "english"),
        ("make it two", "english"),
        ("300 ke andar kuch", "hinglish"),
        ("teekha biryani bhejo", "hinglish"),
        ("mujhe something spicy chahiye", "hinglish"),
        ("paneer tikka de do", "hinglish"),
        ("doosra wala", "hinglish"),
        ("haan", "hinglish"),
        ("कुछ तीखा", "hindi"),
        ("मुझे pizza चाहिए", "hindi"),
        ("yes", None),
        ("yes please", None),
        ("2", None),
        ("ok", None),
        ("₹300", None),
        ("👍", None),
        ("Dal Makhani", None),
        ("Aloo Paratha", None),
        ("Kadai Paneer", None),
        ("preview my order", None),
    ],
)
def test_the_language_of_one_message(text, language):
    assert find_language(text) == language


def test_names_on_the_menus_are_not_hinglish():
    files = [DATA / name for name in ("dishes.json", "restaurants.json")]
    names = {it["name"] for file in files for it in json.loads(file.read_text(encoding="utf-8"))}
    assert [name for name in names if find_language(name) in ("hindi", "hinglish")] == []
    assert [name for name in names if not is_readable(name, "english")] == []


@pytest.mark.parametrize(
    "texts, language",
    [
        (["something spicy", "yes"], "english"),
        (["kuch teekha chahiye", "yes"], "hinglish"),
        (["kuch teekha chahiye", "2"], "hinglish"),
        (["कुछ तीखा", "ok"], "hindi"),
        (["कुछ तीखा", "Masala Dosa", "yes"], "hindi"),
        (["something spicy", "haan"], "hinglish"),
        (["कुछ तीखा", "300 ke andar kuch", "Something spicy under 30"], "english"),
        (["something spicy", "कुछ तीखा"], "hindi"),
        (["yes"], "english"),
        (["Dal Makhani"], "english"),
    ],
)
def test_the_latest_message_decides(texts, language):
    replies = [HINDI, HINGLISH, ENGLISH]
    turns = zip(texts, replies, strict=False)
    messages = [it for text, reply in turns for it in (HumanMessage(text), AIMessage(reply))]
    assert get_language(messages) == language


@pytest.mark.parametrize(
    "language, name",
    [("english", "English"), ("hinglish", "Hinglish, which"), ("hindi", "Hindi in Devanagari")],
)
def test_the_model_is_told_the_language(language, name):
    prompt = build_prompt(make_turn().profile, copy_memory(None), [], False, language)
    assert f"Reply only in {name}" in prompt.splitlines()[-1]


@pytest.mark.parametrize(
    "text, language, kept",
    [
        (ENGLISH, "english", ENGLISH),
        ("Here is Dal Makhani from Desi Darbar 12, ₹210.", "english", None),
        ("The koi fish isn't here.", "english", None),
        ("Masala Dosa, ₹210.", "english", None),
        (HINDI, "english", ""),
        (HINGLISH, "english", ""),
        ("Dekhiye!", "english", ""),
        (f"{ENGLISH} {HINDI}", "english", ENGLISH),
        (f"Masala Dosa, ₹210. {HINGLISH}", "english", ""),
        (HINDI, "hinglish", ""),
        (HINGLISH, "hinglish", None),
        (ENGLISH, "hinglish", None),
        (HINDI, "hindi", None),
        (ENGLISH, "hindi", None),
    ],
)
def test_sentences_in_another_language(text, language, kept):
    assert keep_readable(text, language) == (text if kept is None else kept)


@pytest.mark.parametrize("texts", TEXTS.values(), ids=TEXTS)
def test_the_codes_own_lines_are_in_their_language(texts):
    language = next(name for name, it in TEXTS.items() if it is texts)
    fallbacks = "no_answer options closest cart_changed order_status what_else which_one new_cart"
    for name in fallbacks.split():
        assert find_language(texts[name]) == language, name


def test_a_refusal_survives_a_wrong_language():
    refusal = {"refused": "Bhel Puri can't be ordered. Contains peanut.", "code": "conflict"}
    turn = make_turn(refusals=[refusal])
    fixed = fix_language(turn, copy_memory(None), HINGLISH, "english")
    assert fixed == f"{refusal['refused']} What else would you like?"


def test_an_allergy_survives_a_wrong_language():
    memory = {**copy_memory(None), "allergens": ["peanut"]}
    turn = make_turn("I'm allergic to peanuts and mustard")
    fixed = fix_language(turn, memory, HINDI, "english")
    assert TEXTS["english"]["chat_only"] in fixed
    assert "can only check for dairy" in fixed
    saved = make_turn("I'm allergic to mustard", allergens=["peanut"])
    fixed = fix_language(saved, memory, HINDI, "english")
    assert "can only check for dairy" in fixed and "Tap the button" not in fixed


def test_a_replaced_reply_suits_the_turn():
    memory, dish = copy_memory(None), {"id": "D1"}

    def fix(text=HINDI, language="english", **changes):
        return fix_language(make_turn(**changes), memory, text, language)

    texts = TEXTS["english"]
    assert fix() == texts["no_answer"]
    assert fix(finds=[Find([dish], None, False)]) == texts["options"]
    assert fix(finds=[Find([dish], None, True)]) == texts["closest"]
    assert fix(has_changed_cart=True) == texts["cart_changed"]
    assert fix(f"{ENGLISH} {HINDI}", finds=[Find([dish], None, False)]) == ENGLISH
    assert fix(language="hinglish") == TEXTS["hinglish"]["no_answer"]
    assert fix(language="hindi") == HINDI


def test_a_warning_is_never_dropped():
    dish = {"id": "D1", "name": "Egg Biryani (Large)", "allergens": ["egg"]}
    memory = {**copy_memory(None), "known_dishes": {"D1": dish}}
    found = {"finds": [Find([dish], None, False)]}

    def fix(text, language="english", **changes):
        return fix_language(make_turn(**changes), memory, text, language)

    warning = "Haan, isme dairy aur peanut hai."
    options = TEXTS["english"]["options"]
    assert fix(warning) == warning
    assert fix(warning, **found) == f"{options} {warning}"
    assert fix(f"It has dairy. {warning}") == f"It has dairy. {warning}"
    assert "मूंगफली" in fix("इसमें मूंगफली है।", **found)
    assert "डेयरी" in fix("इसमें डेयरी है।", "hinglish", **found)
    assert fix("Yeh Egg Biryani sabse accha hai.", **found) == options
    assert fix("Yeh paneer wale options hain.", **found) == options
    refusal = {"refused": "It can't be ordered. Contains dairy and peanut.", "code": "conflict"}
    assert "isme" not in fix(warning, refusals=[refusal])

    asked = "This has dairy and tree nuts. Kya yeh chalega aapko?"
    question, _ = fix_question(make_turn(), memory, asked, ["Dal Makhani", "Jeera Rice"], "english")
    assert question == "This has dairy and tree nuts. Which one would you like?"


def test_a_preview_is_described_only_while_it_waits():
    expires_at = datetime.now(UTC) + timedelta(minutes=5)
    waiting = {"cart_version": 1, "expires_at": expires_at.isoformat()}
    memory = {**copy_memory(None), "cart_version": 1, "preview": waiting}
    preview = {
        "items": [{"quantity": 1, "name": "Masala Dosa"}],
        "restaurant_name": "Dosa Hub",
        "total": 450,
        "eta_minutes": 30,
        "extra_reasons": ["over_budget"],
        "alternatives": [],
    }
    turn = make_turn(preview=preview, has_changed_cart=True)
    fixed = fix_language(turn, memory, HINDI, "english")
    assert "₹450" in fixed and "over your budget" in fixed and fixed.endswith("Say yes to order.")
    closed = {**memory, "preview": None}
    assert fix_language(turn, closed, HINDI, "english") == TEXTS["english"]["cart_changed"]


def test_a_question_in_a_wrong_language():
    memory = copy_memory(None)

    def fix(question, options, **changes):
        return fix_question(make_turn(**changes), memory, question, options, "english")

    dishes = ["Dal Makhani", "Kadai Paneer"]
    assert fix("Kaun sa chahiye aapko?", dishes) == ("Which one would you like?", dishes)
    assert fix("Which one?", [*dishes, "Kuch teekha"]) == ("Which one?", dishes)
    assert fix("आप क्या खाएंगे?", ["कुछ तीखा"]) == tuple(QUESTIONS["english"].values())
    refusal = {"refused": "Your cart has dishes from Dosa Hub.", "code": "different_restaurant"}
    question, options = fix("Naya cart shuru karein?", ["Haan", "Nahi"], refusals=[refusal])
    assert question == f"{refusal['refused']} Shall I start a new cart?"
    assert options == ["Start a new cart", "Keep my cart"]


@pytest.mark.parametrize("reply", [HINDI, HINGLISH])
def test_english_gets_english_after_hinglish(genie, make_user, start_chat, reply):
    look = ("search_restaurants", {"max_price": 30, "min_spice": 3})
    send = start_chat(make_user(), HINGLISH, use(look), reply, shown=[])
    assert get_text(send("300 ke andar kuch teekha")) == HINGLISH
    assert "Reply only in Hinglish" in send.model.prompts[-1][0].text
    events = send("Something spicy under 30")
    assert "Reply only in English" in send.model.prompts[-1][0].text
    text = get_text(events)
    assert is_readable(text, "english") and "cost more than ₹30" in text
    assert text.endswith("This is the closest option.") and "dishes" in get_names(events)


def test_a_refused_dish_is_explained_in_english(db, genie, make_user, start_chat):
    query = select(Dish).join(Restaurant).where(Dish.allergens.contains(["peanut"]))
    query = query.where(Restaurant.city == "Bengaluru", Restaurant.is_open)
    dish = db.scalars(query.order_by(Dish.id)).first()
    add = use(("add_to_cart", {"dish_id": dish.id}))
    user = make_user(allergens=["peanut"])
    send = start_chat(user, add, "Isme peanut hai, kuch aur chahiye?", shown=[dish])
    events = send(f"add the {dish.name}")
    refusal = get_event(events, "tool_end")["summary"]
    assert get_text(events) == f"{refusal} What else would you like?"
