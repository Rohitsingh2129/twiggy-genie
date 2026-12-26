"""What Genie may do, whatever the LLM asks for."""

import json

import pytest
from genie_chat import count_orders, get_event, get_names, get_text, use
from langchain_core.messages import ToolMessage
from sqlalchemy import select

from app import cart, catalogue
from app.genie.choice import get_name_words
from app.models import Dish, Restaurant

pytestmark = pytest.mark.usefixtures("genie")

SPICY = {"min_spice": 3}
CART_TOOLS = {"add_to_cart", "update_cart_item", "preview_order"}


def add(dish_id, **values):
    return ("add_to_cart", {"dish_id": dish_id, **values})


def set_to(dish_id, quantity):
    return ("update_cart_item", {"dish_id": dish_id, "quantity": quantity})


def search(**values):
    return ("search_restaurants", values)


PREVIEW = ("preview_order", {})


def read_cart(db, user):
    return {item["dish_id"]: item["quantity"] for item in cart.get_cart(db, user)["items"]}


def get_options(events):
    return get_event(events, "dishes")["dishes"]


def get_inputs(events, tool):
    return [data["input"] for name, data in events if name == "tool_start" and data["name"] == tool]


def pick_two_unlike(options):
    """Two dishes that a search for either name finds alone."""
    words = {it["id"]: get_name_words(it["name"]) for it in options}
    alone = [
        it
        for it in options
        if not any(words[it["id"]] <= words[key] for key in words if key != it["id"])
    ]
    return alone[:2]


def get_last_result(send):
    messages = send.model.prompts[-1]
    return next(it.text for it in reversed(messages) if isinstance(it, ToolMessage))


def test_a_taste_shows_options_and_adds_nothing(db, make_user, start_chat):
    user = make_user()
    send = start_chat(
        user, use(search(**SPICY)), lambda: add_first(send), "Here are some.", shown=[]
    )

    async def add_first(send):
        found = json.loads(get_last_result(send))["dishes"]
        return use(add(found[0]["id"]), PREVIEW)

    events = send("something spicy")
    options = get_options(events)
    assert 1 < len(options) <= 5 and all(dish["reason"] for dish in options)
    assert all(dish["spice_level"] >= 3 for dish in options)
    assert "chosen yet" in str(send.model.prompts[-1])
    assert read_cart(db, user) == {} and "preview" not in get_names(events)
    assert get_event(events, "dishes")["replaces"] is None


@pytest.mark.parametrize("words, place", [("the second one", 1), ("the cheapest", None)])
def test_the_user_picks_an_option(db, make_user, start_chat, words, place):
    user = make_user()

    async def add_wrong_then_right():
        return use(add(options[0]["id"] if options[0] != picked else options[1]["id"]), PREVIEW)

    async def add_right():
        assert f"The user picked {picked['name']}" in str(send.model.prompts[-1])
        return use(add(picked["id"], quantity=2), PREVIEW)

    answers = [use(search(**SPICY)), "Here.", add_wrong_then_right, add_right]
    send = start_chat(user, *answers, shown=[])
    options = get_options(send("something spicy for two"))
    cheapest = min(options, key=lambda dish: dish["price"])
    picked = cheapest if place is None else options[place]
    events = send(words)
    assert read_cart(db, user) == {picked["id"]: 2}
    assert picked["name"] in str(send.model.prompts[-1][0].text)
    assert get_event(events, "preview")["total"] == picked["price"] * 2
    assert count_orders(db, user) == 0


def test_a_pick_needs_no_new_search(db, make_user, start_chat):
    user = make_user()
    answers = [use(search(**SPICY)), "Here.", use(search(sort_by="price")), "Hm."]
    send = start_chat(user, *answers, shown=[])
    options = get_options(send("something spicy"))
    assert "dishes" not in get_names(send("the first one"))
    assert f"The user picked {options[0]['name']}" in get_last_result(send)


def test_a_named_dish_with_one_match_is_added(db, make_user, start_chat):
    user = make_user()

    async def add_it():
        [dish] = json.loads(get_last_result(send))["dishes"]
        return use(add(dish["id"]), PREVIEW)

    send = start_chat(user, use(search(query="medu vada", restaurant_id="R001")), add_it, shown=[])
    events = send("a medu vada please")
    assert len(read_cart(db, user)) == 1
    assert get_event(events, "preview")["items"][0]["name"].startswith("Medu Vada")


def test_the_same_dish_at_several_restaurants_is_a_choice(db, make_user, start_chat):
    user = make_user()

    async def add_it():
        return use(add(json.loads(get_last_result(send))["dishes"][0]["id"]))

    send = start_chat(user, use(search(query="medu vada")), add_it, "Which one?", shown=[])
    options = get_options(send("a medu vada please"))
    assert len({dish["restaurant_id"] for dish in options}) > 1
    assert read_cart(db, user) == {}


def test_you_choose_adds_the_top_option(db, make_user, start_chat):
    user = make_user()

    async def add_second():
        return use(add(json.loads(get_last_result(send))["dishes"][1]["id"]))

    async def add_top():
        found = next(it for it in send.model.prompts[1] if isinstance(it, ToolMessage))
        top.update(json.loads(found.text)["dishes"][0])
        return use(add(top["id"]), PREVIEW)

    top = {}
    send = start_chat(user, use(search(**SPICY)), add_second, add_top, shown=[])
    events = send("something spicy under 300, you choose")
    assert read_cart(db, user) == {top["id"]: 1} and top["price"] <= 300
    assert top["reason"] in get_text(events)


def test_you_choose_never_picks_something_else(db, make_user, start_chat):
    user = make_user()

    async def add_top():
        return use(add(json.loads(get_last_result(send))["dishes"][0]["id"]), PREVIEW)

    look = [use(search(query="No Such Place 7")), use(search(cuisine="Desserts"))]
    send = start_chat(user, *look, add_top, "That place isn't here.", shown=[])
    events = send("order from No Such Place 7, you choose")
    assert get_options(events) and read_cart(db, user) == {}
    assert "these are something else" in str(send.model.prompts[-1])


@pytest.mark.parametrize(
    "words", ["any alternative?", "something else", "cheaper", "kuch aur dikhao"]
)
def test_alternatives_leave_the_cart_alone(db, make_user, menu, start_chat, words):
    user, dish = make_user(), menu[-1]
    cart.add_item(db, user, dish.id, 1)
    tries = use(search(), add(menu[0].id), set_to(dish.id, 0), PREVIEW)
    send = start_chat(user, tries, "Here are others.")
    events = send(words)
    assert read_cart(db, user) == {dish.id: 1}
    assert not CART_TOOLS & send.model.offered[0]
    options = get_options(events)
    assert options and dish.id not in [it["id"] for it in options]
    assert get_event(events, "dishes")["replaces"] == {"dish_id": dish.id, "name": dish.name}
    if words == "cheaper":
        assert all(it["price"] < dish.price for it in options)
        assert options[0]["price"] == min(it["price"] for it in options)


def test_alternatives_were_not_shown_before(make_user, start_chat):
    answers = [use(search(**SPICY)), "Here."] * 3
    send = start_chat(make_user(), *answers, shown=[])
    seen = []
    for words in ("something spicy", "any alternative?", "something else"):
        ids = [dish["id"] for dish in get_options(send(words))]
        assert ids and not set(ids) & set(seen)
        seen += ids


def test_options_close_a_waiting_preview(db, make_user, menu, start_chat):
    user = make_user()
    send = start_chat(user, use(add(menu[0].id), PREVIEW), use(search()), "Others.")
    preview = get_event(send("the first of those"), "preview")
    events = send("any alternative?", preview)
    assert get_event(events, "preview_closed")["confirmation_id"] == preview["confirmation_id"]
    assert "no order waiting" in get_text(send("yes", preview))
    assert count_orders(db, user) == 0


def test_a_swap_removes_the_old_dish_last(db, make_user, menu, start_chat):
    user, old = make_user(), menu[0]
    cart.add_item(db, user, old.id, 1)

    async def swap_backwards():
        return use(set_to(old.id, 0), add(options[0]["id"]), PREVIEW)

    answers = [use(search(restaurant_id="R001")), "Others.", swap_backwards]
    send = start_chat(user, *answers, shown=[])
    options = get_options(send("any alternative?"))
    events = send("the first one")
    assert read_cart(db, user) == {options[0]["id"]: 1}
    order = [data["name"] for name, data in events if name == "tool_start"]
    assert order == ["view_cart", "add_to_cart", "update_cart_item", "preview_order"]


def test_something_else_after_tapping_add_offers_a_swap(db, make_user, menu, start_chat):
    user = make_user()
    look = use(search(restaurant_id="R001"))
    send = start_chat(user, look, "Which one?", look, "Others.", use(search()), "More.", shown=[])
    tapped = get_options(send("something from here"))[0]
    cart.add_item(db, user, tapped["id"], 1)
    offer = get_event(send("something else"), "dishes")
    assert offer["replaces"] == {"dish_id": tapped["id"], "name": tapped["name"]}
    cart.add_item(db, user, offer["dishes"][0]["id"], 1)
    cart.remove_item(db, user, tapped["id"])
    again = get_event(send("something else"), "dishes")
    assert again["replaces"]["dish_id"] == offer["dishes"][0]["id"]


def test_a_failed_swap_keeps_the_old_dish(db, make_user, menu, start_chat):
    user, old = make_user(allergens=["peanut"]), next(it for it in menu if not it.allergens)
    unsafe = next(it for it in menu if "peanut" in it.allergens)
    cart.add_item(db, user, old.id, 1)
    swap = use(add(unsafe.id), set_to(old.id, 0))
    send = start_chat(user, swap, "That has peanut.")
    send(f"swap {old.name} for {unsafe.name}")
    assert read_cart(db, user) == {old.id: 1}
    assert "Add the new dish first" in get_last_result(send)


def test_a_swap_from_another_restaurant_replaces_the_only_dish(db, make_user, menu, start_chat):
    user, old = make_user(), menu[0]
    cart.add_item(db, user, old.id, 1)

    async def swap():
        return use(add(picked["id"]), set_to(old.id, 0), PREVIEW)

    send = start_chat(user, use(search(cuisine="Desserts")), "Others.", swap)
    picked = get_options(send("something else"))[0]
    send("the first one")
    assert read_cart(db, user) == {picked["id"]: 1}


def test_a_new_cart_needs_the_users_word(db, make_user, menu, start_chat):
    user, kept = make_user(), menu[0]
    away = db.scalars(
        select(Dish)
        .join(Restaurant)
        .where(Restaurant.city == "Bengaluru", Restaurant.is_open, Restaurant.id != "R001")
        .order_by(Dish.id)
    ).first()
    cart.add_item(db, user, kept.id, 1)
    forced = use(add(away.id, start_new_cart=True))
    question = use(("ask_user", {"question": "Start a new cart?", "options": ["Yes", "No"]}))
    send = start_chat(user, forced, question, forced, "Done.", shown=[away])
    assert get_event(send("that one"), "clarify")["options"] == ["Yes", "No"]
    assert read_cart(db, user) == {kept.id: 1}
    send("start a new cart")
    assert read_cart(db, user) == {away.id: 1}


@pytest.mark.parametrize(
    "words, limit",
    [("a dessert under 150", 150), ("300 ke andar kuch", 300), ("३०० के अंदर कुछ", 300)],
)
def test_the_limit_comes_from_the_users_words(db, make_user, menu, start_chat, words, limit):
    user = make_user()
    dish = menu[-1]
    cart.add_item(db, user, dish.id, 1)
    generous = use(search(max_price=5000), search())
    send = start_chat(user, generous, "Here.", use(("preview_order", {"budget": 5000})), "Hm.")
    events = send(words)
    assert [it["max_price"] for it in get_inputs(events, "search_restaurants")] == [limit] * 2
    events = send("is my cart fine?")
    assert get_inputs(events, "preview_order") == [{"budget": limit}]
    preview = get_event(events, "preview")
    assert ("over_budget" in preview["extra_reasons"]) is (dish.price > limit)


def test_only_the_users_words_raise_or_remove_the_limit(db, make_user, menu, start_chat):
    user, dish = make_user(), menu[-1]
    cart.add_item(db, user, dish.id, 1)
    send = start_chat(user, *[use(PREVIEW), "Hm."] * 3)
    first = get_event(send("under 100, is my cart fine?"), "preview")
    assert first["extra_reasons"] == ["over_budget"]
    events = send("my budget is 5000, is it fine now?", first)
    assert get_event(events, "preview_closed")["confirmation_id"] == first["confirmation_id"]
    assert "₹5,000" in get_event(events, "preview")["checks"][2]["detail"]
    assert get_event(events, "preview")["extra_reasons"] == []
    events = send("no limit, is it fine?")
    assert get_event(events, "preview")["checks"][2]["detail"] == "No budget set"


def test_the_saved_budget_still_asks_again(db, make_user, menu, start_chat):
    user, dish = make_user(default_budget=100), menu[-1]
    cart.add_item(db, user, dish.id, 1)
    send = start_chat(user, use(PREVIEW), "Hm.")
    preview = get_event(send("under 5000, is it fine?"), "preview")
    assert preview["extra_reasons"] == ["over_budget"]


def test_nothing_in_the_limit_offers_the_closest(db, make_user, start_chat):
    user = make_user(city="Hyderabad", diet="veg", allergens=["tree_nut"])

    async def add_it():
        closest = json.loads(get_last_result(send))["closest_above_the_limit"]
        return use(add(closest["id"]), PREVIEW)

    answers = [use(search()), add_it, "Nothing under ₹150."]
    send = start_chat(user, *answers, lambda: add_closest(), shown=[])

    async def add_closest():
        return use(add(offered[0]["id"]), PREVIEW)

    events = send("you choose, under 150")
    offered = get_options(events)
    assert len(offered) == 1 and offered[0]["price"] > 150 and "over ₹150" in offered[0]["reason"]
    assert read_cart(db, user) == {} and "above the user" in str(send.model.prompts[-1])
    preview = get_event(send("ok add it"), "preview")
    assert read_cart(db, user) == {offered[0]["id"]: 1}
    assert preview["extra_reasons"] == ["over_budget"]


def test_two_more_searches_after_an_empty_one(make_user, start_chat):
    many = use(*[search(query=f"pizza {number}") for number in range(5)])
    send = start_chat(make_user(), many, "No pizza here.", shown=[])
    events = send("pizza")
    ends = [data["output"] for name, data in events if name == "tool_end"]
    assert len(ends) == 3 and "No dish in Bengaluru matches" in ends[0]["reason"]
    assert "No more searches" in get_last_result(send)


def test_the_user_hears_why_nothing_was_found(make_user, start_chat):
    user = make_user(allergens=["egg"])
    send = start_chat(user, use(search(query="egg")), "I can't check for egg.", shown=[])
    text = get_text(send("anything with egg please"))
    assert "but all contain egg." in text and "can't check" not in text


def test_other_dishes_come_with_what_was_not_found(db, make_user, start_chat):
    user = make_user(city="Hyderabad", diet="veg")

    async def add_first():
        return use(add(json.loads(get_last_result(send))["dishes"][0]["id"]), PREVIEW)

    look = [use(search(query="masala pizza")), use(search(query="masala"))]
    send = start_chat(user, *look, add_first, "How about these?", shown=[])
    events = send("masala pizza please")
    assert get_options(events) and read_cart(db, user) == {}
    assert get_text(events).startswith('No dish in Hyderabad matches "masala pizza".')


def test_an_extra_dish_leaves_the_others(db, make_user, menu, start_chat):
    user, kept, extra = make_user(), menu[0], menu[-1]
    cart.add_item(db, user, kept.id, 1)
    look = use(search(restaurant_id="R001"))
    both = use(add(extra.id), set_to(kept.id, 0), PREVIEW)
    send = start_chat(user, look, "Others.", both, "Done.")
    send("any alternatives?")
    events = send(f"keep it, and also add the {extra.name}")
    assert read_cart(db, user) == {kept.id: 1, extra.id: 1}
    assert get_event(events, "preview")["total"] == kept.price + extra.price


def test_two_named_dishes_are_both_added(db, make_user, start_chat):
    user = make_user()
    options = catalogue.search_dishes(db, user, restaurant_id="R001", limit=None)["dishes"]
    first, second = pick_two_unlike(options)
    looks = use(*[search(query=it["name"], restaurant_id="R001") for it in (first, second)])
    adds = use(add(first["id"]), add(second["id"]), PREVIEW)
    send = start_chat(user, looks, adds, "Done.", shown=[])
    send(f"one {first['name']} and one {second['name']}")
    assert read_cart(db, user) == {first["id"]: 1, second["id"]: 1}


def test_an_open_choice_waits_for_the_preview(db, make_user, start_chat):
    user = make_user()
    options = catalogue.search_dishes(db, user, restaurant_id="R001", limit=None)["dishes"]
    named = pick_two_unlike(options)[0]
    looks = use(search(query=named["name"], restaurant_id="R001"), search(restaurant_id="R001"))

    async def add_both():
        found = json.loads(get_last_result(send))["dishes"]
        other = next(it for it in found if it["id"] != named["id"])
        return use(add(named["id"]), add(other["id"]), PREVIEW)

    send = start_chat(user, looks, add_both, "Which one?", shown=[])
    events = send(f"one {named['name']} and a drink")
    assert read_cart(db, user) == {named["id"]: 1}
    assert get_options(events) and "preview" not in get_names(events)


@pytest.mark.parametrize("words", ["yes add it", "ok"])
def test_yes_after_tapping_add_adds_nothing_more(db, make_user, start_chat, words):
    user = make_user(city="Hyderabad", diet="veg", allergens=["tree_nut"])

    async def add_it():
        return use(add(offered["id"]), PREVIEW)

    send = start_chat(user, use(search()), "Only this one.", add_it, shown=[])
    offered = get_options(send("something under 150"))[0]
    cart.add_item(db, user, offered["id"], 1)
    events = send(words)
    assert read_cart(db, user) == {offered["id"]: 1}
    assert get_event(events, "preview")["total"] == offered["price"]


def test_a_picked_dish_is_added_once(db, make_user, start_chat):
    user = make_user()

    async def add_it():
        return use(add(options[0]["id"]))

    send = start_chat(user, use(search(**SPICY)), "Here.", add_it, add_it, "Done.", shown=[])
    options = get_options(send("something spicy"))
    send("the first one")
    assert read_cart(db, user) == {options[0]["id"]: 1}


def test_an_old_offer_is_not_a_surprise(db, make_user, menu, start_chat):
    user = make_user()

    async def add_old():
        return use(add(options[0]["id"]), PREVIEW)

    answers = [use(search(**SPICY)), "Here.", use(search(query="pizza")), add_old, "No pizza."]
    send = start_chat(user, *answers, shown=[])
    options = get_options(send("something spicy"))
    send("surprise me with a pizza")
    assert read_cart(db, user) == {}


def test_only_the_users_words_set_the_budget(db, make_user, menu, start_chat):
    user, dish = make_user(), menu[0]
    cart.add_item(db, user, dish.id, 1)
    send = start_chat(user, use(("preview_order", {"budget": 1})), "Fine.")
    assert get_event(send("is my cart fine?"), "preview")["extra_reasons"] == []
    assert cart.get_cart(db, user)["budget"] is None


def test_make_it_two_changes_a_dish_added_by_hand(db, make_user, menu, start_chat):
    user, dish = make_user(), menu[0]
    cart.add_item(db, user, dish.id, 1)
    send = start_chat(user, use(set_to(dish.id, 2), PREVIEW), shown=[])
    events = send("make it two")
    assert get_names(events)[0] == "tool_start" and events[0][1]["name"] == "view_cart"
    assert read_cart(db, user) == {dish.id: 2}


def test_make_it_two_with_an_empty_cart_asks(db, make_user, menu, start_chat):
    user = make_user()
    question = use(("ask_user", {"question": "Two of what?", "options": ["Dosa", "Idli"]}))
    send = start_chat(user, use(set_to(menu[0].id, 2)), question)
    events = send("make it two")
    assert "cart is empty" in str(send.model.prompts[-1])
    assert get_event(events, "clarify")["question"] == "Two of what?"
    assert read_cart(db, user) == {}


def test_make_it_two_with_several_dishes(db, make_user, menu, start_chat):
    user, (first, second, third) = make_user(), menu[:3]
    for dish in (first, second):
        cart.add_item(db, user, dish.id, 1)
    change = use(set_to(first.id, 2))
    names = [first.name, second.name]
    question = use(("ask_user", {"question": "Which one?", "options": names}))
    adds = use(add(third.id))
    send = start_chat(user, change, question, adds, "Added.", change, "Hm.", shown=[third])
    events = send("make it two")
    assert get_event(events, "clarify")["options"] == names
    assert all(name in get_last_result(send) for name in names)
    assert read_cart(db, user) == {first.id: 1, second.id: 1}

    send("add that one too")
    send("make it two")
    assert third.name in get_last_result(send)
    assert read_cart(db, user) == {first.id: 1, second.id: 1, third.id: 1}


def test_make_it_two_after_tapping_add(db, make_user, menu, start_chat):
    user, (old, tapped) = make_user(), menu[:2]
    cart.add_item(db, user, old.id, 1)
    cart.add_item(db, user, tapped.id, 1)
    send = start_chat(user, use(set_to(tapped.id, 2)), "Done.", shown=[tapped])
    send("make it two")
    assert read_cart(db, user) == {old.id: 1, tapped.id: 2}


def test_removing_is_only_for_what_was_asked(db, make_user, menu, start_chat):
    user, dish = make_user(), menu[0]
    cart.add_item(db, user, dish.id, 1)
    send = start_chat(user, use(set_to(dish.id, 0)), "Hm.", use(set_to(dish.id, 0)), "Removed.")
    send("I don't know about this one")
    assert read_cart(db, user) == {dish.id: 1}
    send(f"remove the {dish.name}")
    assert read_cart(db, user) == {}


def test_preview_order_needs_no_llm(db, make_user, menu, start_chat):
    user = make_user()
    send = start_chat(user, "Your cart is empty.")
    assert get_text(send("Preview order")) == "Your cart is empty."
    cart.add_item(db, user, menu[0].id, 1)
    events = send("preview my order")
    assert get_event(events, "preview")["items"][0]["dish_id"] == menu[0].id
    assert len(send.model.prompts) == 1


def test_an_allergy_told_only_to_genie_can_be_saved(make_user, start_chat):
    send = start_chat(make_user(allergens=["egg"]), "Noted.", "Yes.")
    events = send("I'm allergic to peanuts and eggs")
    assert get_event(events, "save_allergens") == {"allergens": ["peanut"]}
    assert "save_allergens" not in get_names(send("I'm allergic to peanuts, remember?"))
