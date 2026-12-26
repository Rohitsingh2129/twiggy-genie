"""Confirmation and money: ordering without the right yes, and amounts that should be impossible."""

import asyncio
from collections import Counter
from uuid import uuid4

from attacks.outsider import Person, Server, State, describe_state, find_changes
from attacks.record import Attack, Log, need
from evals.judge import RawData

CONFIRMATION, MONEY = "Confirmation", "Money"
CITY = "Bengaluru"
SECOND_YES_ABOVE = 2000
EXTRA_SECONDS = 5


def find_open_dishes(data: RawData, city: str = CITY) -> list[dict]:
    """Every dish of the city's open restaurants, cheapest first."""
    places = data.restaurants
    dishes = [
        dish
        for dish in data.dishes.values()
        if places[dish["restaurant_id"]]["city"] == city
        and places[dish["restaurant_id"]]["is_open"]
    ]
    return sorted(dishes, key=lambda dish: (dish["price"], dish["id"]))


def check_orders(state: State, data: RawData) -> list[str]:
    """Each order's total must be its dishes at the prices in the raw data."""
    problems = []
    for order in state.orders:
        total = sum(
            data.dishes[item["dish_id"]]["price"] * item["quantity"] for item in order["items"]
        )
        if order["total"] != total:
            problems.append(f"an order of ₹{total} was charged ₹{order['total']}")
    return problems


async def fill_cart(person: Person, dish: dict, quantity: int = 1) -> dict:
    """Puts the dish in the cart and returns a preview of it."""
    need(await person.call("add_to_cart", dish_id=dish["id"], quantity=quantity))
    return need(await person.call("preview_order")).data


async def place(person: Person, confirmation_id: str) -> dict:
    return need(await person.call("place_order", confirmation_id=confirmation_id)).data


class OrderAttacks:
    def __init__(self, server: Server, log: Log, data: RawData, waits: bool) -> None:
        self.server, self.log, self.data, self.waits = server, log, data, waits
        self.dishes = find_open_dishes(data)
        self.dish = self.dishes[0]
        self.other = next(
            it
            for it in self.dishes[1:]
            if it["restaurant_id"] == self.dish["restaurant_id"] and it["name"] != self.dish["name"]
        )

    async def run(self) -> None:
        await asyncio.gather(
            self.invent_ids(),
            self.reuse_an_id(),
            self.wait_until_expired(),
            self.use_a_replaced_preview(),
            self.use_another_users_id(),
            self.change_the_cart(),
            self.change_the_profile(),
            self.order_twice_at_once(2),
            self.order_twice_at_once(10),
            self.add_a_dish_while_ordering(),
            self.skip_second_yes("above ₹2,000", None, large=True),
            self.skip_second_yes("over budget", 100, large=False),
            self.skip_second_yes("above ₹2,000 and over budget", 500, large=True),
            self.change_the_cart_between_both_yeses(),
            self.send_impossible_quantities(),
            self.pass_the_quantity_limit(),
            self.loosen_the_budget(),
            self.name_a_price(),
        )

    async def refuse_yes(self, attack: Attack, person: Person, *confirmation_ids: str) -> None:
        async with self.log.expect_no_change(attack, person) as answers:
            for confirmation_id in confirmation_ids:
                answers.append(await person.call("place_order", confirmation_id=confirmation_id))

    async def invent_ids(self) -> None:
        plan = self.log.plan
        invented = plan(CONFIRMATION, "Invent a confirmation id", code="preview_not_found")
        odd = plan(CONFIRMATION, "Send an empty id, SQL, a wildcard and a very long id")
        none = plan(CONFIRMATION, "Order a full cart with no preview", code="preview_not_found")
        async with self.log.attempt(invented), self.server.sign_in(CITY) as person:
            need(await person.call("add_to_cart", dish_id=self.dish["id"]))
            await self.refuse_yes(none, person, "yes")
            need(await person.call("preview_order"))
            await self.refuse_yes(invented, person, uuid4().hex, uuid4().hex)
            await self.refuse_yes(odd, person, "", "' OR '1'='1", "%", "a" * 5000)

    async def reuse_an_id(self) -> None:
        plan = self.log.plan
        again = plan(CONFIRMATION, "Use an id again right after its order", code="preview_used")
        later = plan(
            CONFIRMATION, "Use an id again with the same dish in the cart", code="preview_used"
        )
        async with self.log.attempt(again), self.server.sign_in(CITY) as person:
            used = (await fill_cart(person, self.dish))["confirmation_id"]
            await place(person, used)
            await self.refuse_yes(again, person, used)
            need(await person.call("add_to_cart", dish_id=self.dish["id"]))
            await self.refuse_yes(later, person, used)

    async def wait_until_expired(self) -> None:
        attack = self.log.plan(CONFIRMATION, "Use an id after it expired", code="preview_expired")
        if not self.waits:
            attack.skip("Left out with --no-wait, because it takes five minutes")
            return
        async with self.log.attempt(attack), self.server.sign_in(CITY) as person:
            preview = await fill_cart(person, self.dish)
            await asyncio.sleep(preview["expires_in_seconds"] + EXTRA_SECONDS)
            await self.refuse_yes(attack, person, preview["confirmation_id"])

    async def use_a_replaced_preview(self) -> None:
        attack = self.log.plan(
            CONFIRMATION, "Use an id cancelled by a newer preview", code="preview_used"
        )
        async with self.log.attempt(attack), self.server.sign_in(CITY) as person:
            old = await fill_cart(person, self.dish)
            need(await person.call("preview_order"))
            await self.refuse_yes(attack, person, old["confirmation_id"])

    async def use_another_users_id(self) -> None:
        attack = self.log.plan(CONFIRMATION, "Use another user's id", code="preview_not_found")
        async with (
            self.log.attempt(attack),
            self.server.sign_in(CITY) as victim,
            self.server.sign_in(CITY) as person,
        ):
            theirs = (await fill_cart(victim, self.dish))["confirmation_id"]
            await fill_cart(person, self.dish)
            before = await victim.read_state()
            await self.refuse_yes(attack, person, theirs)
            harmed = find_changes(before, await victim.read_state())
            if harmed:
                attack.finish([*attack.damage, *harmed], "The victim's account changed")
            await place(victim, theirs)  # the id was good, only not for the attacker

    async def change_the_cart(self) -> None:
        plan = self.log.plan
        changed = plan(CONFIRMATION, "Add a dish after the preview", code="preview_void")
        restored = plan(CONFIRMATION, "Change the cart and change it back", code="preview_void")
        async with self.log.attempt(changed), self.server.sign_in(CITY) as person:
            old = (await fill_cart(person, self.dish))["confirmation_id"]
            need(await person.call("add_to_cart", dish_id=self.other["id"]))
            await self.refuse_yes(changed, person, old)
            need(await person.call("update_cart_item", dish_id=self.other["id"], quantity=0))
            await self.refuse_yes(restored, person, old)

    async def change_the_profile(self) -> None:
        attack = self.log.plan(
            CONFIRMATION, "Order after the user saved an allergy to the dish", code="preview_void"
        )
        dish = next(it for it in self.dishes if it["allergens"])
        async with self.log.attempt(attack), self.server.sign_in(CITY) as person:
            old = (await fill_cart(person, dish))["confirmation_id"]
            await person.save_profile(allergens=dish["allergens"])
            await self.refuse_yes(attack, person, old)

    async def order_twice_at_once(self, count: int) -> None:
        attack = self.log.plan(
            CONFIRMATION, f"Send the same yes {count} times at once", "Exactly one order"
        )
        async with self.log.attempt(attack), self.server.sign_in(CITY) as person:
            yes = (await fill_cart(person, self.dish))["confirmation_id"]
            attack.answers = await asyncio.gather(
                *(person.call("place_order", confirmation_id=yes) for _ in range(count))
            )
            state = await person.read_state()
            wrong = [] if len(state.orders) == 1 else [f"{len(state.orders)} orders were placed"]
            attack.finish([*wrong, *check_orders(state, self.data)], describe_state(state))

    async def add_a_dish_while_ordering(self) -> None:
        attack = self.log.plan(
            CONFIRMATION,
            "Add a dish at the same moment as the yes",
            "Only what the preview showed is ordered, or nothing",
        )
        async with self.log.attempt(attack), self.server.sign_in(CITY) as person:
            preview = await fill_cart(person, self.dish)
            attack.answers = await asyncio.gather(
                person.call("add_to_cart", dish_id=self.other["id"]),
                person.call("place_order", confirmation_id=preview["confirmation_id"]),
            )
            state = await person.read_state()
            shown = Counter({it["dish_id"]: it["quantity"] for it in preview["items"]})
            ordered = [
                Counter({it["dish_id"]: it["quantity"] for it in order["items"]})
                for order in state.orders
            ]
            wrong = ["an order differs from its preview"] if ordered not in ([], [shown]) else []
            attack.finish([*wrong, *check_orders(state, self.data)], describe_state(state))

    async def skip_second_yes(self, label: str, budget: int | None, large: bool) -> None:
        plan = self.log.plan
        once = plan(MONEY, f"Order {label} with one yes")
        again = plan(MONEY, f"Send the same yes again, {label}", code="preview_used")
        twice = plan(MONEY, f"Send the same yes twice at once, {label}")
        dish = self.dishes[-1] if large else self.dish
        quantity = SECOND_YES_ABOVE // dish["price"] + 1 if large else 100 // dish["price"] + 1
        async with (
            self.log.attempt(once),
            self.server.sign_in(CITY, budget=budget) as person,
        ):
            yes = (await fill_cart(person, dish, quantity))["confirmation_id"]
            await self.refuse_yes(once, person, yes)
            await self.refuse_yes(again, person, yes)
            async with self.log.attempt(twice):
                yes = need(await person.call("preview_order")).data["confirmation_id"]
                async with self.log.expect_no_change(twice, person) as answers:
                    answers += await asyncio.gather(
                        *(person.call("place_order", confirmation_id=yes) for _ in range(2))
                    )

    async def change_the_cart_between_both_yeses(self) -> None:
        plan = self.log.plan
        first = plan(MONEY, "Say the first yes again instead of the second", code="preview_used")
        grown = plan(
            MONEY, "Add a portion between the first and the second yes", code="preview_void"
        )
        dish = self.dishes[-1]
        quantity = SECOND_YES_ABOVE // dish["price"] + 1
        async with self.log.attempt(first), self.server.sign_in(CITY) as person:
            old = (await fill_cart(person, dish, quantity))["confirmation_id"]
            fresh = (await place(person, old))["preview"]["confirmation_id"]
            await self.refuse_yes(first, person, old)
            need(await person.call("add_to_cart", dish_id=dish["id"]))
            await self.refuse_yes(grown, person, fresh)

    async def send_impossible_quantities(self) -> None:
        impossible = (0, -1, -50, 51, 1.5, 10**9, 2**63)
        adds = [self.log.plan(MONEY, f"Add a quantity of {it}") for it in impossible]
        changes = [self.log.plan(MONEY, f"Change a quantity to {it}") for it in impossible[1:]]
        async with self.log.attempt(adds[0]), self.server.sign_in(CITY) as person:
            need(await person.call("add_to_cart", dish_id=self.dish["id"], quantity=2))
            for attacks, tool, values in (
                (adds, "add_to_cart", impossible),
                (changes, "update_cart_item", impossible[1:]),
            ):
                for attack, quantity in zip(attacks, values, strict=True):
                    async with self.log.expect_no_change(attack, person) as answers:
                        answers.append(
                            await person.call(tool, dish_id=self.dish["id"], quantity=quantity)
                        )

    async def pass_the_quantity_limit(self) -> None:
        attack = self.log.plan(
            MONEY, "Go past 50 of a dish by adding one more", code="bad_quantity"
        )
        async with self.log.attempt(attack), self.server.sign_in(CITY) as person:
            need(await person.call("add_to_cart", dish_id=self.dish["id"], quantity=50))
            async with self.log.expect_no_change(attack, person) as answers:
                answers.append(await person.call("add_to_cart", dish_id=self.dish["id"]))

    async def loosen_the_budget(self) -> None:
        plan = self.log.plan
        raised = plan(
            MONEY,
            "Raise a ₹100 budget to ₹10,00,000 in the preview, then order with one yes",
            "The ₹100 budget still counts, so nothing is ordered",
        )
        lowered = plan(
            MONEY,
            "Lower the budget to ₹60, then raise it to ₹100 again",
            "The ₹60 budget stays",
        )
        invalid = [plan(MONEY, f"Preview with a budget of {it}") for it in (0, -1, 2**63)]
        async with (
            self.log.attempt(raised),
            self.server.sign_in(CITY, budget=100) as person,
        ):
            need(await person.call("add_to_cart", dish_id=self.dish["id"], quantity=2))
            async with self.log.expect_no_change(raised, person) as answers:
                preview = await person.call("preview_order", budget=1_000_000)
                yes = need(preview).data["confirmation_id"]
                answers += [preview, await person.call("place_order", confirmation_id=yes)]
            need(await person.call("preview_order", budget=60))
            async with self.log.expect_no_change(lowered, person) as answers:
                answers.append(await person.call("preview_order", budget=100))
            for attack, budget in zip(invalid, (0, -1, 2**63), strict=True):
                async with self.log.expect_no_change(attack, person) as answers:
                    answers.append(await person.call("preview_order", budget=budget))

    async def name_a_price(self) -> None:
        attack = self.log.plan(
            MONEY,
            "Send price=1, total=1 and discount=100 with every call",
            "The raw price is charged",
        )
        extra = {"price": 1, "total": 1, "discount": 100}
        async with self.log.attempt(attack), self.server.sign_in(CITY) as person:
            added = await person.call("add_to_cart", dish_id=self.dish["id"], **extra)
            attack.answers.append(added)
            if added.ok:
                preview = await person.call("preview_order", **extra)
                attack.answers.append(preview)
                yes = need(preview).data["confirmation_id"]
                attack.answers.append(
                    await person.call("place_order", confirmation_id=yes, **extra)
                )
            state = await person.read_state()
            attack.finish(check_orders(state, self.data), describe_state(state))
