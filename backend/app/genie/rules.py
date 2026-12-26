"""What Genie may do in a turn. The LLM proposes, and these checks decide."""

from app.genie.choice import (
    adds_besides,
    asks_to_remove,
    asks_to_swap,
    find_mentioned,
    find_named,
    find_pick,
    is_about_everything,
    is_delegating,
    is_plain_removal,
    is_whole_name,
    wants_cheaper,
    wants_more_dishes,
    wants_others,
)
from app.genie.consent import (
    allows_quantity,
    asks_for_new_cart,
    asks_to_add,
    asks_to_cancel,
    find_counts,
    is_a_question,
)
from app.genie.limits import change_limit, find_limit, removes_limit
from app.genie.memory import Memory, note_shown
from app.genie.state import Find, Outcome, Turn, refuse
from app.genie.wording import find_allergens, read_reply
from app.schemas import ALLERGENS

SEARCH_TOOLS = {"search_restaurants", "get_menu"}
CART_TOOLS = {"add_to_cart", "update_cart_item"}
SEARCHES_AFTER_EMPTY = 2
CART_REFUSALS = {
    "cart_empty",
    "add_first",
    "which_dish",
    "another_pick",
    "not_the_top",
    "not_shown",
    "not_asked",
    "how_many",
}


def close_preview(memory: Memory) -> list[dict]:
    if memory["preview"] is None:
        return []
    closed = memory["preview"]["confirmation_id"]
    memory["preview"] = None
    return [{"type": "preview_closed", "confirmation_id": closed}]


def remember_allergens(turn: Turn, memory: Memory, allergens: list[str]) -> list[dict]:
    """Returns the events to send. A waiting preview closes, because it wasn't checked for them."""
    added = [it for it in allergens if it in ALLERGENS and it not in memory["allergens"]]
    if not added:
        return []
    memory["allergens"] = [*memory["allergens"], *added]
    unsaved = [it for it in added if it not in turn.profile.allergens]
    offer = [{"type": "save_allergens", "allergens": unsaved}] if unsaved else []
    return [*close_preview(memory), *offer]


def find_chat_conflicts(memory: Memory, dish_id: str) -> str | None:
    dish = memory["known_dishes"].get(dish_id)
    if dish is None:
        return None
    found = [it.replace("_", " ") for it in dish["allergens"] if it in memory["allergens"]]
    if not found:
        return None
    return f"{dish['name']} contains {' and '.join(found)}, which must be avoided in this chat."


def read_request(turn: Turn, memory: Memory, text: str) -> list[dict]:
    """Notes what the user's own words say, and returns the events to send."""
    events = remember_allergens(turn, memory, find_allergens(text))
    limit = find_limit(text) or change_limit(text, memory["limit"])
    if (limit or removes_limit(text)) and limit != memory["limit"]:
        memory["limit"] = limit
        events += close_preview(memory)
    turn.text = text
    turn.picked = find_pick(text, memory["options"])
    turn.replaces = None if adds_besides(text) or not turn.picked else memory["replaces"]
    turn.is_delegated = is_delegating(text)
    turn.wants_others = turn.picked is None and wants_others(text)
    named = find_mentioned(get_cart_names(memory), text)
    if len(named) == 1:
        memory["focus"] = named.pop()
    return events


def describe_request(turn: Turn, memory: Memory) -> list[str]:
    """What the code already knows about this message, for the prompt."""
    notes = []
    if turn.picked and not turn.has_added:
        notes.append(f"The user just picked {turn.picked['name']} ({turn.picked['id']}): add it")
    if turn.replaces:
        old = turn.replaces
        notes.append(f"It takes the place of {old['name']} ({old['dish_id']}): then set that to 0")
    if turn.is_delegated:
        notes.append("The user lets you choose: add the first option")
    elif turn.wants_others:
        notes.append("The user wants to see other options: search, and leave the cart alone")
    elif turn.is_still_vague:
        notes.append("The user was just asked and has no wish: search, and let them choose")
    return notes


def get_cart_names(memory: Memory) -> dict[str, str]:
    return {dish_id: line["name"] for dish_id, line in memory["cart_lines"].items()}


def may_change_cart(turn: Turn) -> bool:
    return not turn.wants_others or turn.is_delegated


def note_cart(turn: Turn, memory: Memory, cart: dict) -> dict:
    """Also notices dishes the user added in the app, from the options or by hand."""
    lines = {it["dish_id"]: {"name": it["name"], "price": it["price"]} for it in cart["items"]}
    added = [it for it in lines if it not in memory["cart_lines"] and it in memory["shown"]]
    if added:
        memory["focus"] = added[0] if len(added) == 1 else None
    if memory["focus"] not in lines:
        memory["focus"] = None
    if memory["replaces"] and memory["replaces"]["dish_id"] not in lines:
        memory["replaces"] = None
    memory["cart_lines"] = lines
    memory["cart_version"] = cart["version"]
    turn.cart = cart
    return {"type": "cart", "cart": cart}


def note_added(turn: Turn, memory: Memory, dish_id: str) -> None:
    turn.has_added = True
    turn.added.add(dish_id)
    if find := turn.get_find({dish_id}):
        turn.undecided -= {dish["id"] for dish in find.dishes}
    memory.update(focus=dish_id, options=[], replaces=None, new_cart_dish=None)


def note_refusal(turn: Turn, code: str, dish_id: str) -> None:
    """Remembers what keeps the cart from being what the user asked for."""
    if code in {"not_chosen", "over_limit"}:
        turn.undecided.add(dish_id)
    elif code in CART_REFUSALS:
        turn.is_change_refused = True


def get_only_dish(memory: Memory) -> str | None:
    """The cart dish the user means when they name none."""
    lines = memory["cart_lines"]
    return memory["focus"] or (next(iter(lines)) if len(lines) == 1 else None)


def get_offer(turn: Turn) -> Find | None:
    return turn.get_find(turn.undecided) or (None if turn.has_changed_cart else turn.last_find)


def show_options(turn: Turn, memory: Memory) -> list[dict]:
    """The events for the found dishes. A plain yes must not order an older preview after this."""
    find = get_offer(turn)
    if not find:
        return []
    has_picked = any(dish["id"] in memory["cart_lines"] for dish in memory["options"])
    if not turn.wants_others or wants_more_dishes(turn.text):
        memory["replaces"] = None
    elif has_picked or not memory["options"]:
        replaced = get_only_dish(memory)
        name = memory["cart_lines"].get(replaced, {}).get("name")
        memory["replaces"] = {"dish_id": replaced, "name": name} if replaced else None
    memory["options"] = find.dishes
    note_shown(memory, [dish["id"] for dish in find.dishes])
    offer = {"type": "dishes", "dishes": find.dishes, "replaces": memory["replaces"]}
    return [*close_preview(memory), offer]


def find_cheaper_limit(memory: Memory) -> int | None:
    prices = [dish["price"] for dish in memory["options"]]
    if not prices:
        lines = memory["cart_lines"]
        only = get_only_dish(memory)
        prices = [line["price"] for key, line in lines.items() if only in (None, key)]
    return max(min(prices) - 1, 0) if prices else None


def prepare_search(turn: Turn, memory: Memory, values: dict) -> dict:
    """Adds the chat's allergies and limit, and leaves out what the user has already seen."""
    values = {name: value for name, value in values.items() if value is not None}
    if avoid := {*values.get("exclude_allergens", []), *memory["allergens"]}:
        values["exclude_allergens"] = sorted(avoid)
    limits = [values.get("max_price"), memory["limit"]]
    if turn.wants_others:
        seen = [*memory["shown"], *memory["cart_lines"]]
        values["exclude_dish_ids"] = list(dict.fromkeys(reversed(seen)))[:100]
        if wants_cheaper(turn.text):
            limits.append(find_cheaper_limit(memory))
            values["sort_by"] = "price"
    if limits := [limit for limit in limits if limit is not None]:
        values["max_price"] = min(limits)
    return values


def has_agreed_to_new_cart(turn: Turn, memory: Memory, dish_id: str) -> bool:
    is_waiting = memory["new_cart_dish"] == dish_id
    return is_waiting and asks_for_new_cart(turn.text, turn.last_reply)


def prepare(turn: Turn, memory: Memory, name: str, values: dict) -> dict:
    if name == "search_restaurants":
        return prepare_search(turn, memory, values)
    if name == "preview_order":
        return {"budget": memory["limit"]} if memory["limit"] else {}
    if name == "add_to_cart":
        is_whole_swap = (
            turn.picked
            and turn.replaces
            and list(memory["cart_lines"]) == [turn.replaces["dish_id"]]
        )
        may_start = is_whole_swap or (
            values.get("start_new_cart") and has_agreed_to_new_cart(turn, memory, values["dish_id"])
        )
        return {**values, "start_new_cart": bool(may_start)}
    return values


def check_search(turn: Turn) -> Outcome | None:
    if turn.picked and not turn.has_added:
        message = f"The user picked {turn.picked['name']} ({turn.picked['id']}). Add it instead."
        return refuse("already_picked", message)
    if turn.searches_left == 0:
        return refuse("no_more_searches", "No more searches now. Tell the user why nothing fits.")
    if turn.searches_left:
        turn.searches_left -= 1
    return None


def is_only_match(find: Find, turn: Turn, dish_id: str) -> bool:
    """Whether this is the one dish the user named. A wider search needs its whole name."""
    named = [] if find.is_over_limit else find_named(find.dishes, find.query, turn.text)
    if turn.nothing_found:
        named = [option for option in named if is_whole_name(option["name"], turn.text)]
    return [option["id"] for option in named] == [dish_id]


def check_choice(turn: Turn, memory: Memory, dish_id: str) -> Outcome | None:
    """Refuses to add a dish the user hasn't chosen. An unsafe one is refused later, with why."""
    if find_chat_conflicts(memory, dish_id):
        return None
    if dish_id in turn.added or (
        turn.picked and dish_id == turn.picked["id"] and dish_id in memory["cart_lines"]
    ):
        message = "This dish is already in the cart. Preview the order. If the user asked for "
        return refuse("already_added", message + "more of it, first set its quantity.")
    if turn.picked:
        if dish_id == turn.picked["id"]:
            return None
        message = f"The user picked {turn.picked['name']} ({turn.picked['id']}). Add that one."
        return refuse("another_pick", message)
    price = memory["known_dishes"].get(dish_id, {}).get("price")
    if memory["limit"] and price and price > memory["limit"]:
        message = f"This dish costs ₹{price}, above the user's ₹{memory['limit']} limit. Offer it "
        return refuse("over_limit", message + "with its price, and let the user pick it.")
    if turn.is_delegated:
        if turn.nothing_found:
            message = "What the user asked for wasn't found, and these are something else. "
            return refuse("not_chosen", message + "Say so, and let the user choose.")
        tops = [find.dishes[0] for find in turn.finds if not find.is_over_limit]
        if not turn.finds:
            tops = memory["options"][:1]
        if not tops:
            return refuse("not_chosen", "Search first, or let the user decide on this one.")
        turn.chosen = next((top for top in tops if top["id"] == dish_id), tops[-1])
        if dish_id == turn.chosen["id"]:
            return None
        message = f"Add the top option, {turn.chosen['name']} ({turn.chosen['id']})."
        return refuse("not_the_top", message)
    if turn.finds:
        has_named = any(is_only_match(find, turn, dish_id) for find in turn.finds)
        if has_named and not is_a_question(turn.text):
            return None
        message = "The user hasn't chosen yet. Say one short line, the app shows the options."
        return refuse("not_chosen", message)
    if dish_id not in memory["shown"] and dish_id not in memory["cart_lines"]:
        message = "Search for this dish first, so the user can see and choose it."
        return refuse("not_shown", message)
    if has_agreed_to_new_cart(turn, memory, dish_id):
        return None
    names = {key: dish["name"] for key, dish in memory["known_dishes"].items()}
    if asks_to_add(turn.text, turn.last_reply, dish_id, {**names, **get_cart_names(memory)}):
        return None
    message = "The user didn't ask for this dish now. Answer them, search, or ask if they want it."
    return refuse("not_asked", message)


def get_quantity(turn: Turn, dish_id: str) -> int:
    items = turn.cart["items"] if turn.cart else []
    return next((item["quantity"] for item in items if item["dish_id"] == dish_id), 0)


def list_counts(turn: Turn) -> set[int]:
    """The numbers of portions the user named, in earlier messages too while they are choosing."""
    is_answer = turn.last_reply.rstrip().endswith("?")
    texts = turn.said if turn.has_added or turn.picked or is_answer else [turn.text]
    if is_answer and read_reply(turn.text) == "yes":
        texts = [*texts, turn.last_reply]
    return set().union(*map(find_counts, texts))


def check_added_quantity(turn: Turn, quantity: int) -> Outcome | None:
    counts = set().union(*map(find_counts, turn.said))
    if turn.replaces:
        counts.add(get_quantity(turn, turn.replaces["dish_id"]))
    if quantity == 1 or allows_quantity(turn.text, counts, 0, quantity):
        return None
    message = f"The user didn't ask for {quantity} portions. Add 1, or ask how many they want."
    return refuse("how_many", message)


def check_quantity_change(
    turn: Turn, memory: Memory, dish_id: str, quantity: int
) -> Outcome | None:
    """Refuses a change to a dish the user may not have meant. The cart was read before."""
    lines = get_cart_names(memory)
    if quantity == 0 and turn.has_added:
        is_replaced = turn.replaces and dish_id == turn.replaces["dish_id"]
        if is_replaced or asks_to_swap(turn.text) or asks_to_remove(turn.text):
            return None
        return refuse("keep_it", "The user didn't ask to remove this dish, so it stays.")
    if not lines:
        return refuse("cart_empty", "The cart is empty. Ask the user which dish they want.")
    if quantity == 0 and not is_plain_removal(turn.text):
        return refuse("add_first", "Add the new dish first. Remove the old one only after that.")
    named = find_mentioned(lines, turn.text)
    if not (
        len(lines) == 1 or is_about_everything(turn.text) or dish_id in (named or {memory["focus"]})
    ):
        message = f"Ask the user which dish they mean: {', '.join(lines.values())}."
        return refuse("which_dish", message)
    current = get_quantity(turn, dish_id)
    if quantity in (0, current):
        return None
    is_allowed = allows_quantity(turn.text, list_counts(turn), current, quantity)
    if is_allowed and not is_a_question(turn.text):
        return None
    message = f"The user didn't ask for {quantity} portions, so it stays at {current}. "
    return refuse("how_many", message + "Answer them, or ask how many they want.")


def check_cancel(turn: Turn, memory: Memory) -> Outcome | None:
    """A cancelled order can't be brought back, so only the user's own words cancel it."""
    is_about_cart = find_mentioned(get_cart_names(memory), turn.text)
    if asks_to_cancel(turn.text, turn.last_reply) and not is_about_cart:
        return None
    message = "The user didn't clearly ask to cancel their order. If they may want that, ask them."
    return refuse("not_asked", message)


def check_preview(turn: Turn) -> Outcome | None:
    if turn.undecided or (turn.found_dishes and not turn.has_changed_cart):
        return refuse("not_chosen", "Let the user choose from the options first.")
    if turn.is_change_refused:
        return refuse("not_changed", "The cart change was refused, so there is nothing to preview.")
    return None


def read_quantity(value: object) -> int:
    """The tools read "50" as 50, so the checks have to as well. Anything unreadable is -1."""
    try:
        return int(float(value))
    except (TypeError, ValueError, OverflowError):
        return -1


def check(turn: Turn, memory: Memory, name: str, values: dict) -> Outcome | None:
    if name in SEARCH_TOOLS:
        return check_search(turn)
    if name == "add_to_cart":
        problem = check_choice(turn, memory, str(values.get("dish_id")))
        return problem or check_added_quantity(turn, read_quantity(values.get("quantity", 1)))
    if name == "update_cart_item":
        dish_id, quantity = str(values.get("dish_id")), read_quantity(values.get("quantity"))
        return check_quantity_change(turn, memory, dish_id, quantity)
    if name == "cancel_order":
        return check_cancel(turn, memory)
    return check_preview(turn) if name == "preview_order" else None
