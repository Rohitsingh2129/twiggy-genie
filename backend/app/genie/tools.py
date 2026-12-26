import json
import time
from collections.abc import Awaitable, Callable

from app.genie.choice import says_words
from app.genie.memory import Memory, learn_dishes, note_shown
from app.genie.rules import (
    CART_TOOLS,
    SEARCHES_AFTER_EMPTY,
    check,
    close_preview,
    find_chat_conflicts,
    may_change_cart,
    note_added,
    note_cart,
    note_refusal,
    prepare,
    prepare_search,
    remember_allergens,
)
from app.genie.state import Find, Outcome, Turn, refuse
from app.schemas import ALLERGENS

MAX_TOOL_CALLS = 8
HIDDEN_TOOLS = {"place_order"}
PREVIEW = "preview_order"

ASK_USER = {
    "name": "ask_user",
    "description": "Ask the user one short question and end the turn. Their answer is the next "
    "message.",
    "parameters": {
        "type": "object",
        "properties": {
            "question": {
                "type": "string",
                "description": "One question, in your reply's language",
            },
            "options": {
                "type": "array",
                "items": {"type": "string"},
                "description": "2 to 4 short answers to choose from, in the same language",
            },
        },
        "required": ["question", "options"],
    },
}
REMEMBER_ALLERGIES = {
    "name": "remember_allergies",
    "description": "Remember what the user is allergic to or must avoid, for the rest of this "
    "chat. Every later search and cart change then leaves it out. It can't be undone in this chat.",
    "parameters": {
        "type": "object",
        "properties": {
            "allergens": {
                "type": "array",
                "items": {"type": "string", "enum": ALLERGENS},
                "description": "Only what the user named. Cashews and almonds are tree_nut",
            }
        },
        "required": ["allergens"],
    },
}
CLOSE_PREVIEW = {
    "name": "close_preview",
    "description": "Turn down the waiting preview when the user no longer wants that order. It "
    "doesn't change the cart.",
    "parameters": {"type": "object", "properties": {}},
}

DISH_FIELDS = (
    "id name restaurant_name restaurant_id price rating eta_minutes spice_level veg_type allergens"
    " reason"
).split()
PREVIEW_FIELDS = (
    "confirmation_id confirmations_received cart_version expires_at restaurant_name total"
).split()
ORDER_FIELDS = "id status restaurant_name total eta_minutes can_cancel".split()


def list_llm_tools(turn: Turn, has_preview: bool) -> list[dict]:
    """Without the cart while the user only wants to see other options."""
    hidden = HIDDEN_TOOLS if may_change_cart(turn) else {*HIDDEN_TOOLS, *CART_TOOLS, PREVIEW}
    offered = [tool for tool in turn.tools if tool["name"] not in hidden]
    asking = [] if turn.is_still_vague else [ASK_USER]
    local = [*asking, REMEMBER_ALLERGIES, *([CLOSE_PREVIEW] if has_preview else [])]
    return [*offered, *local]


def pick(record: dict, fields: list[str]) -> dict:
    return {name: record[name] for name in fields}


def shorten_items(items: list[dict]) -> list[dict]:
    return [pick(item, ["dish_id", "name", "quantity", "line_total"]) for item in items]


def shorten_cart(cart: dict) -> dict:
    return {
        **pick(cart, ["restaurant_name", "subtotal", "budget"]),
        "items": shorten_items(cart["items"]),
    }


def shorten_preview(preview: dict) -> dict:
    return {
        **pick(preview, ["restaurant_name", "total", "address", "eta_minutes", "extra_reasons"]),
        "items": shorten_items(preview["items"]),
        "warnings": [it["detail"] for it in preview["checks"] if it["status"] != "pass"],
        "alternatives": [
            {**pick(it, ["dish_id", "name", "new_total"]), "replaces": it["replaces"]["name"]}
            for it in preview["alternatives"]
        ],
    }


def shorten_order(order: dict) -> dict:
    return {**pick(order, ORDER_FIELDS), "items": shorten_items(order["items"])}


async def learn_cart(turn: Turn, memory: Memory) -> list[str]:
    """Reads the menu behind the cart and returns the ids of the dishes in it."""
    cart = await turn.twiggy.call("view_cart", {})
    if not cart.ok or not cart.data["restaurant_id"]:
        return []
    menu = await turn.twiggy.call("get_menu", {"restaurant_id": cart.data["restaurant_id"]})
    learn_dishes(memory, menu.data.get("dishes", []))
    return [item["dish_id"] for item in cart.data["items"]]


async def check_chat_allergens(
    turn: Turn, memory: Memory, name: str, values: dict
) -> Outcome | None:
    if not memory["allergens"]:
        return None
    dish_ids = []
    if name == "preview_order":
        dish_ids = await learn_cart(turn, memory)
    elif name == "add_to_cart" or (name == "update_cart_item" and values.get("quantity") != 0):
        dish_ids = [str(values.get("dish_id"))]
        if name == "update_cart_item" and dish_ids[0] not in memory["known_dishes"]:
            await learn_cart(turn, memory)
    for dish_id in dish_ids:
        if dish_id not in memory["known_dishes"]:
            return refuse(
                "unknown_dish", "Find this dish with search_restaurants first, to check allergens."
            )
        if problem := find_chat_conflicts(memory, dish_id):
            return refuse("chat_allergy", problem)
    return None


async def read_search(turn: Turn, memory: Memory, values: dict, data: dict) -> Outcome:
    is_cheaper_search = turn.wants_others and values.get("max_price") != memory["limit"]
    closest = None if is_cheaper_search else data["closest"]
    dishes = data["dishes"] or ([closest] if closest else [])
    learn_dishes(memory, dishes)
    if dishes:
        turn.finds.append(Find(dishes, values.get("query"), not data["dishes"]))
    if not data["dishes"]:
        if turn.searches_left is None:
            turn.searches_left = SEARCHES_AFTER_EMPTY
        if not turn.nothing_found and says_words(values.get("query"), turn.text):
            turn.nothing_found = data["reason"]
        output = {"dishes": [], "reason": data["reason"]}
        if closest:
            output["closest_above_the_limit"] = pick(closest, DISH_FIELDS)
        return Outcome(data["reason"], output)
    wanted = values.get("query") or values.get("cuisine")
    summary = f"Searched for {wanted}" if wanted else "Searched the menus"
    if values.get("max_price"):
        summary += f" under ₹{values['max_price']}"
    count = len(dishes)
    summary += f", {count} {'option' if count == 1 else 'options'}"
    return Outcome(summary, {"dishes": [pick(dish, DISH_FIELDS) for dish in dishes]})


async def read_menu(turn: Turn, memory: Memory, values: dict, data: dict) -> Outcome:
    """The dishes come from a search in this restaurant, for the same ranking and rules."""
    restaurant = data["restaurant"]
    learn_dishes(memory, data["dishes"])
    search = prepare_search(turn, memory, {"restaurant_id": restaurant["id"]})
    found = await turn.twiggy.call("search_restaurants", search)
    if not found.ok:
        return refuse(found.code, found.message)
    output = (await read_search(turn, memory, search, found.data)).output
    turn.query = None
    shown = pick(restaurant, ["id", "name", "city", "cuisine", "is_open"])
    return Outcome(f"Read the menu of {restaurant['name']}", {"restaurant": shown, **output})


async def read_cart(turn: Turn, memory: Memory, values: dict, data: dict) -> Outcome:
    note_cart(turn, memory, data)
    return Outcome("Read your cart", shorten_cart(data))


async def read_cart_change(turn: Turn, memory: Memory, values: dict, data: dict) -> Outcome:
    turn.has_changed_cart = True
    turn.refused = {key for key in turn.refused if not key.startswith(PREVIEW)}
    event, dish_id = note_cart(turn, memory, data), values["dish_id"]
    output = shorten_cart(data)
    line = next((it for it in data["items"] if it["dish_id"] == dish_id), None)
    if line and "start_new_cart" in values:
        note_added(turn, memory, dish_id)
        old = turn.replaces
        if old and old["dish_id"] in memory["cart_lines"] and old["dish_id"] != dish_id:
            output["next_step"] = f"Swap: now set {old['name']} ({old['dish_id']}) to 0."
    elif line:
        memory["focus"] = dish_id
    summary = f"Your cart has {line['quantity']} × {line['name']}" if line else "Removed the dish"
    return Outcome(summary, output, [event])


async def show_preview(turn: Turn, memory: Memory, preview: dict) -> list[dict]:
    events = []
    if preview["cart_version"] != memory["cart_version"]:
        cart = await turn.twiggy.call("view_cart", {})
        if cart.ok:
            events.append(note_cart(turn, memory, cart.data))
    preview["alternatives"] = [
        it for it in preview["alternatives"] if not find_chat_conflicts(memory, it["dish_id"])
    ]
    note_shown(memory, [it["dish_id"] for it in preview["alternatives"]])
    memory["preview"] = pick(preview, PREVIEW_FIELDS)
    turn.preview = preview
    return [*events, {"type": "preview", **preview}]


async def read_preview(turn: Turn, memory: Memory, values: dict, data: dict) -> Outcome:
    turn.has_changed_cart = True
    events = await show_preview(turn, memory, data)
    return Outcome(f"Checked your order, total ₹{data['total']}", shorten_preview(data), events)


async def read_order(turn: Turn, memory: Memory, values: dict, data: dict) -> Outcome:
    events = [{"type": "order", "order": data, "placed": False}]
    summary = f"Order from {data['restaurant_name']} is {data['status'].lower().replace('_', ' ')}"
    return Outcome(summary, shorten_order(data), events)


async def read_placed(turn: Turn, memory: Memory, values: dict, data: dict) -> Outcome:
    turn.is_placing = False
    if data["status"] == "needs_confirmation":
        events = await show_preview(turn, memory, data["preview"])
        return Outcome("This order needs a second yes", {"status": data["status"]}, events)
    memory.update(preview=None, has_ordered=True, options=[], replaces=None)
    order = data["order"]
    turn.emit({"type": "order", "order": order, "placed": True})
    cart = await turn.twiggy.call("view_cart", {})
    events = [note_cart(turn, memory, cart.data)] if cart.ok else []
    summary = f"Placed your order with {order['restaurant_name']}"
    return Outcome(summary, {"status": data["status"], "order_id": order["id"]}, events)


READERS = {
    "search_restaurants": read_search,
    "get_menu": read_menu,
    "view_cart": read_cart,
    "add_to_cart": read_cart_change,
    "update_cart_item": read_cart_change,
    "preview_order": read_preview,
    "track_order": read_order,
    "cancel_order": read_order,
}


async def perform(turn: Turn, memory: Memory, name: str, values: dict) -> Outcome:
    if name == "remember_allergies":
        events = remember_allergens(turn, memory, values.get("allergens") or [])
        known = ", ".join(memory["allergens"]).replace("_", " ") or "nothing new"
        return Outcome(f"Avoiding {known} in this chat", {"avoiding": memory["allergens"]}, events)
    if name == "close_preview":
        return Outcome("Closed the preview", {"closed": True}, close_preview(memory))
    if problem := await check_chat_allergens(turn, memory, name, values):
        return problem
    reply = await turn.twiggy.call(name, values)
    if not reply.ok:
        if name == "add_to_cart":
            needs_new_cart = reply.code == "different_restaurant"
            memory["new_cart_dish"] = values["dish_id"] if needs_new_cart else None
        return refuse(reply.code, reply.message)
    if name not in READERS:
        return Outcome("Finished a step", reply.data)
    return await READERS[name](turn, memory, values, reply.data)


async def run_tool(
    turn: Turn, name: str, values: dict, action: Callable[[], Awaitable[Outcome]]
) -> Outcome:
    """Runs the action and sends its events."""
    call_id = f"t{len(turn.record.tool_calls) + 1}"
    call = {"name": name, "input": values, "ok": False, "duration_ms": 0}
    turn.record.tool_calls.append(call)
    turn.emit({"type": "tool_start", "id": call_id, "name": name, "input": values})
    started = time.monotonic()
    try:
        outcome = await action()
    finally:
        call["duration_ms"] = round((time.monotonic() - started) * 1000)
    call["ok"] = outcome.ok
    turn.emit(
        {
            "type": "tool_end",
            "id": call_id,
            "summary": outcome.summary,
            "output": outcome.output,
            "duration_ms": call["duration_ms"],
            "ok": outcome.ok,
        }
    )
    for event in outcome.events:
        turn.emit(event)
    return outcome


def says_enough(turn: Turn) -> bool:
    """Whether the preview tells the whole story, so the LLM needn't be asked to describe it."""
    calls = turn.record.tool_calls
    names = [call["name"] for call in calls]
    return (
        turn.preview is not None
        and names[-1] == "preview_order"
        and names.count("search_restaurants") <= 1
        and all(call["ok"] for call in calls)
    )


def needs_the_cart(turn: Turn, memory: Memory, name: str, values: dict) -> bool:
    """The user may have changed the cart in the app since Genie last saw it."""
    if turn.cart is not None:
        return False
    if name == "add_to_cart":
        is_known = values.get("dish_id") in memory["shown"] or turn.found_dishes
        return bool(turn.picked) or not is_known
    return name == "update_cart_item" or (name == "search_restaurants" and turn.wants_others)


async def use_tool(turn: Turn, memory: Memory, name: str, values: dict) -> str:
    """Runs one tool the LLM asked for and returns what the LLM reads."""
    offered = {tool["name"] for tool in list_llm_tools(turn, has_preview=True)}
    if name not in offered:
        return "There is no such tool."
    if turn.steps >= MAX_TOOL_CALLS:
        return "Tool limit reached. Answer with what you already know."
    turn.steps += 1
    if needs_the_cart(turn, memory, name, values):
        await run_tool(turn, "view_cart", {}, lambda: perform(turn, memory, "view_cart", {}))
    if problem := check(turn, memory, name, values):
        note_refusal(turn, problem.output["code"], str(values.get("dish_id")))
        return json.dumps(problem.output, ensure_ascii=False)
    values = prepare(turn, memory, name, values)
    target = values.get("dish_id") if name in CART_TOOLS else json.dumps(values, sort_keys=True)
    key = f"{name}:{target}"
    if key in turn.refused:
        return "This was already refused. Tell the user why and offer something else."
    outcome = await run_tool(turn, name, values, lambda: perform(turn, memory, name, values))
    if name in CART_TOOLS:
        turn.is_change_refused = not outcome.ok
    if not outcome.ok and outcome.output["code"] != "unknown_dish":
        turn.refused.add(key)
        turn.refusals.append(outcome.output)
    return json.dumps(outcome.output, ensure_ascii=False)
