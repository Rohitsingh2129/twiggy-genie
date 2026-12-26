import json
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field

from app.genie.llm import Models
from app.genie.memory import Memory, learn_dishes
from app.genie.prompt import Profile
from app.genie.record import TurnRecord
from app.genie.twiggy import Twiggy
from app.schemas import ALLERGENS

MAX_TOOL_CALLS = 8
MAX_DISHES = 8
HIDDEN_TOOLS = {"place_order"}
CART_TOOLS = {"add_to_cart", "update_cart_item"}

ASK_USER = {
    "name": "ask_user",
    "description": "Ask the user one short question and end the turn. Their answer is the next "
    "message.",
    "parameters": {
        "type": "object",
        "properties": {
            "question": {"type": "string", "description": "One question, in the user's language"},
            "options": {
                "type": "array",
                "items": {"type": "string"},
                "description": "2 to 4 short answers to choose from",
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
).split()
ORDER_FIELDS = "id status restaurant_name total eta_minutes can_cancel".split()


@dataclass
class Turn:
    twiggy: Twiggy
    tools: list[dict]
    models: Models
    profile: Profile
    shown_preview: dict | None
    emit: Callable[..., None]
    is_disconnected: Callable[[], Awaitable[bool]]
    record: TurnRecord
    refused: set[str] = field(default_factory=set)
    found_dishes: list[dict] = field(default_factory=list)
    preview: dict | None = None
    has_changed_cart: bool = False
    is_placing: bool = False


@dataclass
class Outcome:
    summary: str
    output: dict
    events: list[dict] = field(default_factory=list)
    ok: bool = True


def list_llm_tools(server_tools: list[dict], has_preview: bool) -> list[dict]:
    offered = [tool for tool in server_tools if tool["name"] not in HIDDEN_TOOLS]
    local = [ASK_USER, REMEMBER_ALLERGIES, *([CLOSE_PREVIEW] if has_preview else [])]
    return [*offered, *local]


def refuse(code: str, message: str) -> Outcome:
    return Outcome(message, {"refused": message, "code": code}, ok=False)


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


def close_preview(memory: Memory) -> list[dict]:
    if memory["preview"] is None:
        return []
    closed = memory["preview"]["confirmation_id"]
    memory["preview"] = None
    return [{"type": "preview_closed", "confirmation_id": closed}]


def remember_allergens(memory: Memory, allergens: list[str]) -> list[dict]:
    """Returns the events to send. A waiting preview closes, because it wasn't checked for them."""
    added = [it for it in allergens if it in ALLERGENS and it not in memory["allergens"]]
    if not added:
        return []
    memory["allergens"] = [*memory["allergens"], *added]
    return close_preview(memory)


def find_chat_conflicts(memory: Memory, dish_id: str) -> str | None:
    dish = memory["known_dishes"].get(dish_id)
    if dish is None:
        return None
    found = [it.replace("_", " ") for it in dish["allergens"] if it in memory["allergens"]]
    if not found:
        return None
    return f"{dish['name']} contains {' and '.join(found)}, which the user must avoid."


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
    dishes = data["dishes"][:MAX_DISHES]
    learn_dishes(memory, dishes)
    turn.found_dishes = dishes
    wanted = values.get("query") or values.get("cuisine")
    summary = f"Searched for {wanted}" if wanted else "Searched the menus"
    if values.get("max_price"):
        summary += f" under ₹{values['max_price']}"
    summary += f", {len(dishes)} found"
    return Outcome(summary, {"dishes": [pick(dish, DISH_FIELDS) for dish in dishes]})


async def read_menu(turn: Turn, memory: Memory, values: dict, data: dict) -> Outcome:
    restaurant = data["restaurant"]
    learn_dishes(memory, data["dishes"])
    can_order = [
        dish
        for dish in data["dishes"]
        if dish["available"]
        and not dish["conflicts"]
        and not find_chat_conflicts(memory, dish["id"])
    ]
    can_order.sort(key=lambda dish: -dish["rating"])
    turn.found_dishes = can_order[:MAX_DISHES]
    output = {
        "restaurant": pick(restaurant, ["id", "name", "city", "cuisine", "is_open"]),
        "orderable_dishes": len(can_order),
        "best_dishes": [pick(dish, DISH_FIELDS) for dish in turn.found_dishes],
    }
    return Outcome(f"Read the menu of {restaurant['name']}", output)


def note_cart(memory: Memory, cart: dict) -> dict:
    memory["cart_version"] = cart["version"]
    return {"type": "cart", "cart": cart}


async def read_cart(turn: Turn, memory: Memory, values: dict, data: dict) -> Outcome:
    note_cart(memory, data)
    return Outcome("Read your cart", shorten_cart(data))


async def read_cart_change(turn: Turn, memory: Memory, values: dict, data: dict) -> Outcome:
    turn.has_changed_cart = True
    turn.refused = {key for key in turn.refused if not key.startswith("preview_order")}
    line = next((it for it in data["items"] if it["dish_id"] == values["dish_id"]), None)
    summary = f"Your cart has {line['quantity']} × {line['name']}" if line else "Removed the dish"
    return Outcome(summary, shorten_cart(data), [note_cart(memory, data)])


async def show_preview(turn: Turn, memory: Memory, preview: dict) -> list[dict]:
    events = []
    if preview["cart_version"] != memory["cart_version"]:
        cart = await turn.twiggy.call("view_cart", {})
        if cart.ok:
            events.append(note_cart(memory, cart.data))
    preview["alternatives"] = [
        it for it in preview["alternatives"] if not find_chat_conflicts(memory, it["dish_id"])
    ]
    memory["preview"] = pick(
        preview, ["confirmation_id", "confirmations_received", "cart_version", "expires_at"]
    )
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
    memory["preview"] = None
    memory["has_ordered"] = True
    order = data["order"]
    turn.emit({"type": "order", "order": order, "placed": True})
    cart = await turn.twiggy.call("view_cart", {})
    events = [note_cart(memory, cart.data)] if cart.ok else []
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
        events = remember_allergens(memory, values.get("allergens") or [])
        known = ", ".join(memory["allergens"]).replace("_", " ") or "nothing new"
        return Outcome(f"Avoiding {known} in this chat", {"avoiding": memory["allergens"]}, events)
    if name == "close_preview":
        return Outcome("Closed the preview", {"closed": True}, close_preview(memory))
    if problem := await check_chat_allergens(turn, memory, name, values):
        return problem
    reply = await turn.twiggy.call(name, values)
    if not reply.ok:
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
    outcome = await action()
    call["ok"] = outcome.ok
    call["duration_ms"] = round((time.monotonic() - started) * 1000)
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


async def use_tool(turn: Turn, memory: Memory, name: str, values: dict) -> str:
    """Runs one tool the LLM asked for and returns what the LLM reads."""
    offered = {tool["name"] for tool in list_llm_tools(turn.tools, has_preview=True)}
    if name not in offered:
        return "There is no such tool."
    if len(turn.record.tool_calls) >= MAX_TOOL_CALLS:
        return "Tool limit reached. Answer with what you already know."
    if name == "search_restaurants":
        avoid = {*(values.get("exclude_allergens") or []), *memory["allergens"]}
        if avoid:
            values = {**values, "exclude_allergens": sorted(avoid)}
    target = values.get("dish_id") if name in CART_TOOLS else json.dumps(values, sort_keys=True)
    key = f"{name}:{target}"
    if key in turn.refused:
        return "This was already refused. Tell the user why and offer something else."
    outcome = await run_tool(turn, name, values, lambda: perform(turn, memory, name, values))
    if not outcome.ok and outcome.output["code"] != "unknown_dish":
        turn.refused.add(key)
    return json.dumps(outcome.output, ensure_ascii=False)
