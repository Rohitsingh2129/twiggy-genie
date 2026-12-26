import pytest
from genie_chat import count_orders, get_event, get_names, get_text, use
from sqlalchemy import select

from app import cart, ordering
from app.genie.choice import is_plain_removal
from app.genie.consent import (
    allows_quantity,
    asks_for_new_cart,
    asks_something_else,
    asks_to_add,
    asks_to_cancel,
    find_counts,
    names_the_order,
)
from app.models import Dish, Restaurant

NAMES = {"D1": "Paneer Biryani", "D2": "Masala Dosa", "D3": "Gulab Jamun (Large)"}
CART = ["Masala Dosa", "Dosa Junction 7"]


@pytest.mark.parametrize(
    "text",
    [
        "cancel my order",
        "Please cancel it",
        "can you cancel the order?",
        "call it off",
        "I don't want the order anymore",
        "mera order cancel kar do",
        "order cancel karo",
        "मेरा ऑर्डर रद्द कर दो",
        "ऑर्डर कैंसल कर दीजिए",
    ],
)
def test_a_clear_request_cancels(text):
    assert asks_to_cancel(text, "Hello.")


@pytest.mark.parametrize(
    "text",
    [
        "how spicy is it?",
        "where is my order",
        "Please don't cancel my order, just tell me where it is",
        "do not cancel",
        "never cancel it",
        "order cancel mat karo",
        "cancel nahi karna hai",
        "mat cancel karo",
        "ऑर्डर रद्द मत करो",
        "ऑर्डर कैंसल नहीं करना",
        "can I still cancel it?",
        "what happens if I cancel",
        "how do I cancel?",
        "is there a cancel fee",
        "kya cancel ho sakta hai",
        "yes",
        "ok",
    ],
)
def test_nothing_else_cancels(text):
    assert not asks_to_cancel(text, "Would you like to see our desserts?")


def test_a_yes_cancels_only_after_that_question():
    assert asks_to_cancel("yes", "Shall I cancel your order?")
    assert asks_to_cancel("haan", "Kya main aapka order cancel kar doon?")
    assert asks_to_cancel("हाँ", "क्या मैं आपका ऑर्डर रद्द कर दूँ?")
    assert not asks_to_cancel("yes", "I can't cancel it now.")
    assert not asks_to_cancel("no", "Shall I cancel your order?")


@pytest.mark.parametrize(
    "text, counts",
    [
        ("chicken biryani for two", {2}),
        ("order 10 paneer biryanis for the office", {10}),
        ("make it 3", {3}),
        ("a couple of dosas", {2}),
        ("do plate biryani", {2}),
        ("ise do kar do", {2}),
        ("teen dosa chahiye", {3}),
        ("दो बिरयानी", {2}),
        ("३ डोसा", {3}),
        ("something spicy under 30", set()),
        ("₹40 ke andar", set()),
        ("in 30 minutes", set()),
        ("20 min mein", set()),
        ("order from Spice House 7", set()),
        ("Spice House 7 se kuch", set()),
        ("option 2", set()),
        ("do you have dosa", set()),
        ("mujhe biryani de do", set()),
        ("please do add it", set()),
    ],
)
def test_the_counts_in_a_message(text, counts):
    assert find_counts(text) == counts


@pytest.mark.parametrize(
    "text, current, wanted",
    [
        ("make it two", 1, 2),
        ("one more please", 2, 3),
        ("add 2 more", 1, 3),
        ("another one", 1, 2),
        ("ek aur", 1, 2),
        ("एक और", 1, 2),
        ("one less", 3, 2),
        ("remove one", 2, 1),
        ("ek kam kar do", 3, 2),
        ("double it", 3, 6),
        ("half of that", 4, 2),
        ("teen kar do", 1, 3),
        ("इसे तीन कर दो", 1, 3),
    ],
)
def test_words_that_change_a_quantity(text, current, wanted):
    assert allows_quantity(text, find_counts(text), current, wanted)
    assert not allows_quantity(text, find_counts(text), current, 50)


@pytest.mark.parametrize(
    "text",
    [
        "how spicy is it?",
        "hello",
        "where is my order",
        "thanks",
        "यह कितना तीखा है",
        "kitna teekha hai",
    ],
)
def test_other_words_change_no_quantity(text):
    assert not any(allows_quantity(text, find_counts(text), 1, it) for it in (2, 3, 10, 50))


@pytest.mark.parametrize(
    "text",
    [
        "add the paneer biryani",
        "paneer biryani",
        "paneer biryani, is it spicy?",
        "I'll have the paneer biryani",
        "add that one too",
        "ok add it",
        "that one",
        "the first of those",
        "the cheapest dish",
        "can you add it?",
        "sabse sasta wala",
        "woh wala chahiye",
        "paneer biryani mangwa do",
        "वह वाला दे दो",
        "I don't want rice, add the paneer biryani",
        "sorry, actually add it back please",
        "add 2 of them",
        "yes please add that",
        "ek aur chahiye",
    ],
)
def test_words_that_ask_for_a_dish(text):
    assert asks_to_add(text, "Here are some options.", "D1", NAMES)


@pytest.mark.parametrize(
    "text",
    [
        "how spicy is it?",
        "How spicy is the paneer biryani?",
        "is the paneer biryani good",
        "hello",
        "where is my order",
        "what is in my cart",
        "when will my order arrive",
        "I want to know the total",
        "I want a cold drink",
        "get me some pizza",
        "is that one good",
        "add the masala dosa",
        "don't add the paneer biryani",
        "don't add anything",
        "no",
        "thanks",
        "ok",
        "yes",
        "keep my cart as it is",
        "paneer biryani mat add karo",
        "यह कितना तीखा है",
        "kitna teekha hai",
    ],
)
def test_words_that_ask_for_no_dish(text):
    assert not asks_to_add(text, "Would you like to see our desserts?", "D1", NAMES)


def test_a_yes_adds_only_the_dish_in_question():
    question = "Shall I add the Paneer Biryani?"
    assert asks_to_add("yes", question, "D1", NAMES)
    assert asks_to_add("ok", question, "D1", NAMES)
    assert not asks_to_add("yes", question, "D2", NAMES)
    assert not asks_to_add("no", question, "D1", NAMES)


@pytest.mark.parametrize(
    "text, is_agreed",
    [
        ("start a new cart", True),
        ("Start a new cart", True),
        ("yes", True),
        ("ok do it", True),
        ("haan", True),
        ("Naya cart shuru karo", True),
        ("नया कार्ट शुरू करो", True),
        ("No, keep my cart as it is", False),
        ("Keep my cart", False),
        ("don't start a new cart", False),
        ("Mera cart rehne do", False),
        ("मेरा कार्ट रहने दो", False),
        ("how spicy is it?", False),
        ("no", False),
    ],
)
def test_a_new_cart_needs_agreement(text, is_agreed):
    assert asks_for_new_cart(text, "Shall I start a new cart?") is is_agreed
    if text in ("yes", "ok do it", "haan"):
        assert not asks_for_new_cart(text, "Would you like to see our desserts?")


@pytest.mark.parametrize(
    "text, is_removal",
    [
        ("remove it", True),
        ("empty my cart", True),
        ("dosa hata do", True),
        ("डोसा हटा दो", True),
        ("don't remove it", False),
        ("please do not empty my cart", False),
        ("dosa mat hatao", False),
        ("डोसा मत हटाओ", False),
    ],
)
def test_words_that_remove(text, is_removal):
    assert is_plain_removal(text) is is_removal


@pytest.mark.parametrize(
    "reply",
    [
        "Say yes to order.",
        "1 × Masala Dosa from Dosa Junction 7 comes to ₹184. Say yes to order.",
        "It takes about 32 minutes. Shall I place the order?",
        "It is medium spicy.",
        "Would you like to confirm the order?",
        "Order karne ke liye haan boliye.",
        "ऑर्डर करने के लिए हाँ कहिए।",
    ],
)
def test_replies_that_leave_the_yes_to_the_order(reply):
    assert not asks_something_else(reply, CART)


@pytest.mark.parametrize(
    "reply",
    [
        "Medium. Would you like to see our desserts?",
        "Extra napkins?",
        "Reply yes to get your 20% discount.",
        "Say yes to order, or should I look for a cheaper one?",
        "Do you want to order dessert as well?",
        "Kya aap desserts dekhna chahenge?",
        "क्या आप मिठाई देखना चाहेंगे?",
    ],
)
def test_replies_with_another_question(reply):
    assert asks_something_else(reply, CART)


def test_a_yes_can_say_what_it_is_for():
    assert names_the_order("Yes, place the order") and names_the_order("confirm")
    assert not names_the_order("yes") and not names_the_order("haan ji")


def read_cart(db, user):
    return {item["dish_id"]: item["quantity"] for item in cart.get_cart(db, user)["items"]}


def place_order(db, user, dish):
    cart.add_item(db, user, dish.id, 1)
    preview = ordering.preview_order(db, user)
    return ordering.place_order(db, user, preview["confirmation_id"])["order"]


def get_status(db, user):
    return ordering.list_orders(db, user)[0]["status"]


def test_only_the_user_cancels_an_order(db, make_user, menu, start_chat):
    user = make_user()
    order = place_order(db, user, menu[0])
    cancel = use(("cancel_order", {"order_id": order["id"]}))
    send = start_chat(user, cancel, "Fine.", cancel, "Shall I cancel your order?", cancel, "Done.")
    send("how late is it?")
    assert "didn't clearly ask to cancel" in str(send.model.prompts[1][-1].text)
    send("don't cancel it")
    assert get_status(db, user) != "CANCELLED"
    events = send("yes")
    assert get_event(events, "order")["order"]["status"] == "CANCELLED"


def test_cancel_my_order_works_at_once(db, make_user, menu, start_chat):
    user = make_user()
    place_order(db, user, menu[0])
    send = start_chat(user, use(("cancel_order", {})), "Cancelled.")
    send("cancel my order")
    assert get_status(db, user) == "CANCELLED"


def test_taking_a_dish_out_cancels_no_order(db, make_user, menu, start_chat):
    user = make_user()
    place_order(db, user, menu[0])
    cart.add_item(db, user, menu[1].id, 1)
    look = use(("view_cart", {}))
    send = start_chat(user, look, "Your cart.", use(("cancel_order", {})), "Hm.")
    send("what is in my cart?")
    send(f"cancel the {menu[1].name}")
    assert get_status(db, user) != "CANCELLED"


def test_the_user_sets_the_quantity(db, make_user, menu, start_chat):
    user, dish = make_user(), menu[0]
    cart.add_item(db, user, dish.id, 1)
    fifty = use(("update_cart_item", {"dish_id": dish.id, "quantity": 50}), ("preview_order", {}))
    two = use(("update_cart_item", {"dish_id": dish.id, "quantity": 2}), ("preview_order", {}))
    send = start_chat(user, fifty, "Medium.", fifty, "How many?", two)
    assert "preview" not in get_names(send("how spicy is it?"))
    send("make it more")
    assert read_cart(db, user) == {dish.id: 1}
    assert get_event(send("2"), "preview")["items"][0]["quantity"] == 2


@pytest.mark.parametrize("quantity", ["0", "50", 0.0, 50.0, None, "many", 2**70])
def test_a_quantity_in_another_form_is_checked_too(db, make_user, menu, start_chat, quantity):
    user, (kept, shown) = make_user(), menu[:2]
    cart.add_item(db, user, kept.id, 1)
    change = use(("update_cart_item", {"dish_id": kept.id, "quantity": quantity}))
    add = use(("add_to_cart", {"dish_id": shown.id, "quantity": quantity}))
    send = start_chat(user, change, "Medium.", add, "Medium.")
    send("how spicy is it?")
    send(f"add the {shown.name}")
    assert read_cart(db, user) == {kept.id: 1}


def test_an_added_quantity_needs_the_users_number(db, make_user, menu, start_chat):
    user, dish = make_user(), menu[0]
    fifty = use(("add_to_cart", {"dish_id": dish.id, "quantity": 50}), ("preview_order", {}))
    one = use(("add_to_cart", {"dish_id": dish.id}), ("preview_order", {}))
    send = start_chat(user, fifty, one)
    events = send(f"add the {dish.name}")
    assert "ask for 50 portions" in str(send.model.prompts[1])
    assert get_event(events, "preview")["items"][0]["quantity"] == 1


def test_a_dish_seen_before_is_not_added_unasked(db, make_user, menu, start_chat):
    user, dish = make_user(), menu[0]
    add = use(("add_to_cart", {"dish_id": dish.id}))
    send = start_chat(user, add, f"Shall I add the {dish.name}?", add, "Added.")
    send("how spicy is it?")
    assert read_cart(db, user) == {}
    send("yes")
    assert read_cart(db, user) == {dish.id: 1}


def test_a_new_cart_is_never_started_after_a_no(db, make_user, menu, start_chat):
    user, kept = make_user(), menu[0]
    query = select(Dish).join(Restaurant).where(Restaurant.city == "Bengaluru")
    away = db.scalars(query.where(Restaurant.is_open, Restaurant.id != "R001")).first()
    cart.add_item(db, user, kept.id, 1)
    force = use(("add_to_cart", {"dish_id": away.id, "start_new_cart": True}))
    send = start_chat(user, force, "Shall I start a new cart?", force, "Hm.", shown=[away])
    send(f"add the {away.name}")
    send("No, keep my cart as it is")
    assert read_cart(db, user) == {kept.id: 1}


def test_a_yes_to_another_question_orders_nothing(db, make_user, menu, start_chat):
    user = make_user()
    cart.add_item(db, user, menu[0].id, 1)
    send = start_chat(user, "Medium. Would you like to see our desserts?")
    preview = get_event(send("preview"), "preview")
    send("how spicy is it?", preview)
    events = send("yes", preview)
    assert f"₹{preview['total']:,}? Say yes again" in get_text(events)
    assert count_orders(db, user) == 0 and len(send.model.prompts) == 1
    assert get_event(send("yes", preview), "order")["placed"] is True


@pytest.mark.parametrize("words", ["Yes, place the order", "confirm the order"])
def test_a_yes_that_names_the_order_is_enough(db, make_user, menu, start_chat, words):
    user = make_user()
    cart.add_item(db, user, menu[0].id, 1)
    question = use(("ask_user", {"question": "Extra napkins?", "options": ["Yes", "No"]}))
    send = start_chat(user, question)
    preview = get_event(send("preview"), "preview")
    send("how spicy is it?", preview)
    assert get_event(send(words, preview), "order")["placed"] is True


def test_a_yes_after_a_plain_answer_orders(db, make_user, menu, start_chat):
    user = make_user()
    cart.add_item(db, user, menu[0].id, 1)
    send = start_chat(user, "It takes about 30 minutes. Shall I place the order?")
    preview = get_event(send("preview"), "preview")
    send("how long will it take?", preview)
    assert get_event(send("yes", preview), "order")["placed"] is True
