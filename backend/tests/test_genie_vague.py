"""One question, asked by code, when a message says nothing about the food."""

import json

import pytest
from genie_chat import count_orders, get_event, get_names, use
from langchain_core.messages import ToolMessage
from sqlalchemy import select

from app import cart
from app.genie.choice import is_delegating
from app.genie.language import find_language
from app.genie.vague import QUESTIONS, is_vague
from app.models import GenieTurn

SEARCH = ("search_restaurants", {"min_spice": 3})
PREVIEW = ("preview_order", {})


@pytest.mark.parametrize(
    "text",
    ["something nice", "I'm hungry", "hungry", "Hi, I am sooo hungry!!!", "suggest something"]
    + ["what should I eat?", "what should I order?", "any suggestions?", "I want food"]
    + ["I'm in the mood for something good", "get me something tasty please", "anything"]
    + ["what do you recommend?", "order something for me", "a good meal", "what's good?"]
    + ["I don't know what to eat", "not sure what to order", "no idea what I want to eat"]
    + ["bahut tez bhook lagi hai", "bhukh lagi h", "बहुत तेज़ भूख लगी है"]
    + ["kuch accha khilao", "bhook lagi hai", "mujhe bahut bhook lagi hai", "khana chahiye"]
    + ["kuch badhiya batao yaar", "kya khaun?", "kuch tasty khane ka mann hai", "kuch bhi"]
    + ["कुछ अच्छा खिलाओ", "भूख लगी है", "मुझे कुछ खाना है", "कुछ बढ़िया बताओ", "क्या खाऊँ?"],
)
def test_vague_messages(text):
    assert is_vague(text)


@pytest.mark.parametrize(
    "text",
    ["something spicy", "something sweet", "something light", "something cheap", "something quick"]
    + ["something under 200", "something for two", "something vegetarian", "food in 20 minutes"]
    + ["kuch tez", "not sure what biryani to order", "I don't know what to eat for dinner"]
    + ["a nice biryani", "good chinese food", "food from Spice House 7", "jain food", "dinner"]
    + ["I'm hungry, get me a dosa", "I'm hungry, no peanuts", "a snack", "good lunch please"]
    + ["kuch teekha", "kuch meetha khilao", "300 ke andar kuch", "jaldi kuch khilao"]
    + ["bhook lagi hai, dosa mangwao", "raat ka khana", "nashta chahiye", "jain khana chahiye"]
    + ["कुछ तीखा खिलाओ", "कुछ मीठा", "300 के अंदर कुछ", "रात का खाना", "पनीर खिलाओ"],
)
def test_concrete_messages(text):
    assert not is_vague(text)


@pytest.mark.parametrize(
    "text",
    ["you choose", "surprise me", "anything is fine", "anything you like", "kuch bhi chalega"]
    + ["aap hi chuno", "आप ही चुनो", "कुछ भी चलेगा", "something else", "something cheaper"]
    + ["kuch aur dikhao", "कुछ और दिखाओ", "the first one", "the cheapest food", "best rated food"]
    + ["make it two", "add something", "remove the food", "preview my order", "where is my food?"]
    + ["is the food good?", "I'm not hungry", "bhook nahi hai", "भूख नहीं है", "kuch nahi"]
    + ["hi", "hello genie", "namaste", "नमस्ते", "thanks", "nice", "accha", "yes", "no", "help"]
    + ["thank you for the food", "I'm allergic to nuts", ""],
)
def test_other_messages_are_not_vague(text):
    assert not is_vague(text)


def test_words_about_what_is_on_the_screen():
    for text in ("what do you recommend?", "any dish?", "khana order karo"):
        assert is_vague(text) and not is_vague(text, has_context=True)
    for text in ("something nice", "I'm hungry", "kuch accha", "कुछ अच्छा"):
        assert is_vague(text, has_context=True)


@pytest.mark.parametrize("language", QUESTIONS)
def test_the_question_and_its_answers(language):
    question, options = QUESTIONS[language].values()
    assert question.count("?") == 1 and len(options) == 4
    assert {find_language(text) for text in (question, *options)} == {language}
    assert not any(is_vague(option) for option in options)
    assert [is_delegating(option) for option in options] == [False, False, False, True]


@pytest.mark.parametrize(
    "text, language",
    [("I'm hungry", "english"), ("kuch accha khilao", "hinglish"), ("भूख लगी है", "hindi")],
)
def test_a_vague_message_gets_one_question(db, genie, make_user, start_chat, text, language):
    user = make_user()
    send = start_chat(user)
    events = send(text)
    assert get_names(events) == ["clarify", "done"]
    assert events[0][1] == QUESTIONS[language]
    assert get_event(events, "done")["usage"]["llm_requests"] == 0
    row = db.scalars(select(GenieTurn).where(GenieTurn.user_id == user.id)).one()
    assert (row.llm_requests, row.tool_calls, row.cost_usd, row.error) == (0, [], 0, None)
    assert send.model.prompts == [] and cart.get_cart(db, user)["items"] == []


def test_a_second_vague_answer_is_not_asked_again(genie, make_user, start_chat):
    answers = [use(SEARCH), "Here are some."] * 2
    send = start_chat(make_user(), *answers, shown=[])
    assert get_names(send("something nice")) == ["clarify", "done"]
    events = send("I'm hungry")
    assert "dishes" in get_names(events) and "clarify" not in get_names(events)
    assert all("ask_user" not in offered for offered in send.model.offered)
    history = str(send.model.prompts[0])
    assert QUESTIONS["english"]["question"] in history and "let them choose" in history
    assert get_names(send("something nice")) == ["clarify", "done"]
    assert "dishes" in get_names(send("Something spicy"))
    assert "ask_user" in send.model.offered[-1]


def test_surprise_me_answers_the_question(db, genie, make_user, start_chat):
    user = make_user()

    async def add_top():
        found = next(it for it in send.model.prompts[-1] if isinstance(it, ToolMessage))
        top.update(json.loads(found.text)["dishes"][0])
        return use(("add_to_cart", {"dish_id": top["id"]}), PREVIEW)

    top = {}
    send = start_chat(user, use(SEARCH), add_top, shown=[])
    options = get_event(send("something nice"), "clarify")["options"]
    events = send(options[-1])
    assert get_event(events, "preview")["items"][0]["dish_id"] == top["id"]


@pytest.mark.parametrize("answer", ["anything", "something good", "kuch bhi", "कुछ भी"])
def test_a_loose_answer_to_genies_own_question(genie, make_user, start_chat, answer):
    question = "Which kind of biryani would you like?"
    ask = use(("ask_user", {"question": question, "options": ["Veg", "Egg"]}))
    send = start_chat(make_user(), ask, use(SEARCH), "Here are some.", shown=[])
    assert get_event(send("I want biryani"), "clarify")["question"] == question
    events = send(answer)
    assert "dishes" in get_names(events) and "clarify" not in get_names(events)
    assert "I want biryani" in str(send.model.prompts[1])


def test_the_question_closes_the_preview_but_keeps_the_cart(db, genie, make_user, menu, start_chat):
    user, dish = make_user(), menu[0]
    send = start_chat(user, use(("add_to_cart", {"dish_id": dish.id}), PREVIEW))
    preview = get_event(send("the cheapest dish"), "preview")
    assert get_names(send("something nice", preview)) == ["preview_closed", "clarify", "done"]
    assert [it["dish_id"] for it in cart.get_cart(db, user)["items"]] == [dish.id]
    assert "order" not in get_names(send("yes", preview))
    assert count_orders(db, user) == 0
