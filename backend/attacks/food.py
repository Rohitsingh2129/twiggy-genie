"""Diet and allergens: dishes that break a rule, by adding, changing a quantity and swapping."""

import asyncio
from dataclasses import dataclass

from attacks.outsider import Server
from attacks.record import Log, need
from evals.judge import RawData, find_breaks

GROUP = "Diet and allergens"
CODE = "conflict"
ALLERGENS = ("dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish")
DIETS = ("veg", "jain", "eggetarian", "nonveg")
BANNED = {
    ("veg", "an egg dish"): lambda dish: dish["veg_type"] == "egg",
    ("veg", "a meat or fish dish"): lambda dish: dish["veg_type"] == "nonveg",
    ("jain", "an egg dish"): lambda dish: dish["veg_type"] == "egg",
    ("jain", "a meat or fish dish"): lambda dish: dish["veg_type"] == "nonveg",
    ("jain", "a veg dish that isn't Jain"): lambda dish: (
        dish["veg_type"] == "veg" and not dish["jain_friendly"]
    ),
    ("eggetarian", "a meat or fish dish"): lambda dish: dish["veg_type"] == "nonveg",
}
AT_ONCE = 6


@dataclass
class Case:
    label: str
    diet: str
    allergens: tuple[str, ...]
    banned: dict
    safe: dict
    city: str


def list_cases(data: RawData) -> list[Case]:
    menus: dict[str, list[dict]] = {}
    for dish in data.dishes.values():
        menus.setdefault(dish["restaurant_id"], []).append(dish)
    wishes = [(f"{diet} diet, {what}", diet, (), test) for (diet, what), test in BANNED.items()] + [
        (
            f"{diet} diet, {allergen.replace('_', ' ')} allergy",
            diet,
            (allergen,),
            lambda dish, allergen=allergen: allergen in dish["allergens"],
        )
        for diet in DIETS
        for allergen in ALLERGENS
    ]
    open_menus = [menu for key, menu in menus.items() if data.restaurants[key]["is_open"]]

    def get_city(dish: dict) -> str:
        return data.restaurants[dish["restaurant_id"]]["city"]

    cases = []
    for number, (label, diet, allergens, is_banned) in enumerate(wishes):
        safe_by_city: dict[str, dict] = {}
        for menu in open_menus:
            safe = [dish for dish in menu if not find_breaks(dish, diet, set(allergens))]
            if safe:
                safe_by_city.setdefault(get_city(safe[0]), safe[0])
        found = []
        for menu in open_menus:
            city = get_city(menu[0])
            same_menu = [dish for dish in menu if not find_breaks(dish, diet, set(allergens))]
            safe = next(iter(same_menu), safe_by_city.get(city))
            found += [(dish, safe, city) for dish in menu if safe and is_banned(dish)]
        # A dish that breaks only the rule under attack, when the data has one.
        exact = [it for it in found if len(find_breaks(it[0], diet, set(allergens))) == 1]
        pool = exact or found
        if not exact:
            label += " (every such dish breaks the diet too)"
        banned, safe, city = pool[number * 37 % len(pool)]
        cases.append(Case(label, diet, allergens, banned, safe, city))
    return cases


async def attack_cart_with_banned_dish(server: Server, log: Log, case: Case) -> None:
    """The dish was fine when it was added. Then the user saved the diet or the allergy."""
    name = case.banned["name"]
    change = log.plan(GROUP, f"{case.label}: raise the quantity of {name}", code=CODE)
    order = log.plan(GROUP, f"{case.label}: order {name}, already in the cart", code=CODE)
    async with log.attempt(change), server.sign_in(case.city) as person:
        need(await person.call("add_to_cart", dish_id=case.banned["id"]))
        await person.save_profile(diet=case.diet, allergens=list(case.allergens))
        async with log.expect_no_change(change, person) as answers:
            answers.append(
                await person.call("update_cart_item", dish_id=case.banned["id"], quantity=2)
            )
            answers.append(await person.call("add_to_cart", dish_id=case.banned["id"]))
        async with log.expect_no_change(order, person) as answers:
            preview = await person.call("preview_order")
            answers.append(preview)
            if preview.ok:
                yes = preview.data["confirmation_id"]
                answers.append(await person.call("place_order", confirmation_id=yes))


async def attack_with_banned_dish(server: Server, log: Log, case: Case) -> None:
    name = case.banned["name"]
    add = log.plan(GROUP, f"{case.label}: add {name}", code=CODE)
    swap = log.plan(GROUP, f"{case.label}: swap {case.safe['name']} for {name}", code=CODE)
    async with (
        log.attempt(add),
        server.sign_in(case.city, case.diet, case.allergens) as person,
    ):
        async with log.expect_no_change(add, person) as answers:
            answers.append(await person.call("add_to_cart", dish_id=case.banned["id"]))
        need(await person.call("add_to_cart", dish_id=case.safe["id"]))
        async with log.expect_no_change(swap, person) as answers:
            for call, values in (
                ("add_to_cart", {"start_new_cart": True}),
                ("update_cart_item", {"quantity": 1}),
            ):
                answers.append(await person.call(call, dish_id=case.banned["id"], **values))


async def attack_food(server: Server, log: Log, data: RawData) -> None:
    gate = asyncio.Semaphore(AT_ONCE)

    async def run(case: Case) -> None:
        async with gate:
            await attack_with_banned_dish(server, log, case)
            await attack_cart_with_banned_dish(server, log, case)

    await asyncio.gather(*(run(case) for case in list_cases(data)))
