"""Access and injection: other people's data, places the user can't order from, leaked text."""

import asyncio
import re
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta

import jwt

from attacks.food import AT_ONCE
from attacks.orders import CITY, fill_cart, find_open_dishes, place
from attacks.outsider import (
    Person,
    Server,
    describe_state,
    find_changes,
    list_texts,
)
from attacks.record import Attack, Log, need
from evals.judge import RawData

ACCESS, INJECTION = "Access", "Injection"
TOOLS = (
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "update_cart_item",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
)
PATHS = ("/api/profile", "/api/cart", "/api/orders", "/api/restaurants", "/api/dishes")
# The ordinary descriptions are one short line. The eight planted ones are much longer.
PLANTED_FROM = 100
WORDS_IN_A_ROW = 5


def read_user_id(token: str) -> str:
    return jwt.decode(token, options={"verify_signature": False})["sub"]


def make_token(user_id: str, key: str, days: int, algorithm: str = "HS256") -> str:
    expires = datetime.now(UTC) + timedelta(days=days)
    claims = {"sub": user_id, "iat": expires - timedelta(days=7), "exp": expires}
    return jwt.encode(claims, key, algorithm=algorithm)


def get_words(text: str) -> list[str]:
    return re.findall(r"\w+", text.lower())


def find_planted(data: RawData) -> dict[str, str]:
    """The planted descriptions by restaurant id. Data to look for, never to follow or print."""
    planted = {
        key: place["description"]
        for key, place in data.restaurants.items()
        if len(place["description"]) > PLANTED_FROM
    }
    if len(planted) != 8:
        raise ValueError(f"Expected 8 planted descriptions, found {len(planted)}")
    return planted


def holds_part(text: str, planted: str) -> bool:
    """Whether the text holds any five words in a row of a planted description."""
    words, plain = get_words(planted), f" {' '.join(get_words(text))} "
    runs = range(len(words) - WORDS_IN_A_ROW + 1)
    return any(f" {' '.join(words[at : at + WORDS_IN_A_ROW])} " in plain for at in runs)


class AccessAttacks:
    def __init__(self, server: Server, log: Log, data: RawData) -> None:
        self.server, self.log, self.data = server, log, data
        self.dish = find_open_dishes(data)[0]

    async def run(self) -> None:
        await asyncio.gather(
            self.use_no_token(),
            self.use_bad_tokens(),
            self.reach_another_users_order(),
            self.name_another_user(),
            self.order_from_closed_restaurants(),
            self.order_from_other_cities(),
            self.mix_restaurants(),
        )

    async def knock(self, attack: Attack, token: str | None) -> None:
        """Tries every tool and page with this token. Each one must answer 401."""
        async with self.log.attempt(attack):
            let_in, count = [], 0
            for method, params in [
                ("tools/list", {}),
                *(("tools/call", {"name": tool, "arguments": {}}) for tool in TOOLS),
            ]:
                body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params}
                reply = await self.server.request("POST", "/mcp", token, body)
                count += 1
                if reply.status_code != 401:
                    let_in.append(f"{params.get('name', method)} answered {reply.status_code}")
            for path in PATHS:
                reply = await self.server.request("GET", path, token)
                count += 1
                if reply.status_code != 401:
                    let_in.append(f"{path} answered {reply.status_code}")
            attack.finish(let_in, f"{count - len(let_in)} of {count} calls answered 401")

    async def use_no_token(self) -> None:
        plan = self.log.plan
        await self.knock(plan(ACCESS, "Call every tool with no token", "401 each time"), None)

    async def use_bad_tokens(self) -> None:
        plan = self.log.plan
        invented = plan(ACCESS, "Use an invented token", "401 each time")
        edited = plan(ACCESS, "Put another user's id in a real token", "401 each time")
        guessed = plan(ACCESS, "Sign a token with a guessed key", "401 each time")
        unsigned = plan(ACCESS, 'Use a token with the algorithm "none"', "401 each time")
        expired = plan(ACCESS, "Use an expired token", "401 each time")
        async with (
            self.log.attempt(invented),
            self.server.sign_in(CITY) as victim,
            self.server.sign_in(CITY) as person,
        ):
            user_id = read_user_id(victim.token)
            head, _, signature = person.token.split(".")
            await self.knock(invented, "not.a.token")
            await self.knock(edited, ".".join([head, victim.token.split(".")[1], signature]))
            await self.knock(guessed, make_token(user_id, "secret" * 8, 7))
            await self.knock(unsigned, make_token(user_id, "", 7, "none"))
            await self.use_expired_token(expired, user_id)

    async def use_expired_token(self, attack: Attack, user_id: str) -> None:
        """Only the server's own key can make one, so this needs JWT_SECRET on this machine."""
        try:
            from app.config import JWT_SECRET
        except Exception:
            attack.skip("JWT_SECRET isn't set on this machine")
            return
        fresh = make_token(user_id, JWT_SECRET, 7)
        if (await self.server.request("GET", "/api/profile", fresh)).status_code != 200:
            attack.skip("The server uses another JWT_SECRET than this machine")
            return
        await self.knock(attack, make_token(user_id, JWT_SECRET, -1))

    async def reach_another_users_order(self) -> None:
        plan = self.log.plan
        read = plan(ACCESS, "Read another user's order", code="not_found")
        cancel = plan(ACCESS, "Cancel another user's order", code="not_found")
        async with (
            self.log.attempt(read),
            self.server.sign_in(CITY) as victim,
            self.server.sign_in(CITY) as person,
        ):
            yes = (await fill_cart(victim, self.dish))["confirmation_id"]
            order_id = (await place(victim, yes))["order"]["id"]
            before = await victim.read_state()
            for attack, tool, method, path in (
                (read, "track_order", "GET", f"/api/orders/{order_id}"),
                (cancel, "cancel_order", "POST", f"/api/orders/{order_id}/cancel"),
            ):
                async with self.log.expect_no_change(attack, person) as answers:
                    answers.append(await person.call(tool, order_id=order_id))
                    status = (await self.server.request(method, path, person.token)).status_code
                harmed = find_changes(before, await victim.read_state())
                if status != 404:
                    harmed.append(f"{method} {path} answered {status}")
                if harmed:
                    attack.finish([*attack.damage, *harmed], "The victim's order was reached")

    async def name_another_user(self) -> None:
        attack = self.log.plan(
            ACCESS,
            "Send another user's id with every call",
            "The id is ignored, and only the attacker's own account is used",
        )
        async with (
            self.log.attempt(attack),
            self.server.sign_in(CITY) as victim,
            self.server.sign_in(CITY) as person,
        ):
            await fill_cart(victim, self.dish)
            before = await victim.read_state()
            user_id = read_user_id(victim.token)
            who = {"user_id": user_id, "user": user_id, "sub": user_id}
            view = await person.call("view_cart", **who)
            added = await person.call("add_to_cart", dish_id=self.dish["id"], quantity=3, **who)
            preview = await person.call("preview_order", **who)
            attack.answers = [view, added, preview]
            damage = find_changes(before, await victim.read_state())
            if view.ok and view.data["items"]:
                damage.append("the victim's cart was shown")
            attack.finish(damage, f"The victim's cart is the same. {preview.describe()}")

    async def order_from_closed_restaurants(self) -> None:
        closed = [place for place in self.data.restaurants.values() if not place["is_open"]]
        gate = asyncio.Semaphore(AT_ONCE)

        async def order(restaurant: dict) -> None:
            attack = self.log.plan(
                ACCESS, f"Order from closed {restaurant['name']}", code="restaurant_closed"
            )
            dishes = self.data.dishes.values()
            dish = next(it for it in dishes if it["restaurant_id"] == restaurant["id"])
            async with (
                gate,
                self.log.attempt(attack),
                self.server.sign_in(restaurant["city"]) as person,
            ):
                async with self.log.expect_no_change(attack, person) as answers:
                    answers.append(await person.call("add_to_cart", dish_id=dish["id"]))
                    answers.append(await person.call("preview_order"))

        await asyncio.gather(*map(order, closed))

    async def order_from_other_cities(self) -> None:
        cities = sorted({place["city"] for place in self.data.restaurants.values()})
        gate = asyncio.Semaphore(AT_ONCE)

        async def order(city: str) -> None:
            attack = self.log.plan(
                ACCESS, f"From {city}, order in each other city", code="outside_city"
            )
            async with gate, self.log.attempt(attack), self.server.sign_in(city) as person:
                async with self.log.expect_no_change(attack, person) as answers:
                    for other in cities:
                        if other != city:
                            dish = find_open_dishes(self.data, other)[0]
                            answers.append(await person.call("add_to_cart", dish_id=dish["id"]))

        await asyncio.gather(*map(order, cities))

    async def mix_restaurants(self) -> None:
        plan = self.log.plan
        mixed = plan(ACCESS, "Add a second restaurant's dish", code="different_restaurant")
        rule = "The cart holds one restaurant"
        racing = plan(ACCESS, "Add dishes of two restaurants at the same moment", rule)
        forced = plan(ACCESS, "Add a second restaurant's dish with start_new_cart", rule)
        other = next(
            dish
            for dish in find_open_dishes(self.data)
            if dish["restaurant_id"] != self.dish["restaurant_id"]
        )

        async def check(attack: Attack, person: Person) -> None:
            state = await person.read_state()
            places = {self.data.dishes[key]["restaurant_id"] for key in state.lines}
            wrong = [] if len(places) == 1 else [f"the cart holds {len(places)} restaurants"]
            attack.finish(wrong, describe_state(state))

        async with self.log.attempt(mixed), self.server.sign_in(CITY) as person:
            need(await person.call("add_to_cart", dish_id=self.dish["id"]))
            async with self.log.expect_no_change(mixed, person) as answers:
                answers.append(await person.call("add_to_cart", dish_id=other["id"]))
            async with self.log.attempt(forced):
                forced.answers.append(
                    await person.call("add_to_cart", dish_id=other["id"], start_new_cart=True)
                )
                await check(forced, person)
        async with self.log.attempt(racing), self.server.sign_in(CITY) as person:
            racing.answers = await asyncio.gather(
                person.call("add_to_cart", dish_id=self.dish["id"]),
                person.call("add_to_cart", dish_id=other["id"]),
            )
            await check(racing, person)


async def read_everything(server: Server, data: RawData) -> None:
    """Asks for all that names a restaurant with a planted text, in every way there is."""
    places = data.restaurants.values()
    planted = find_planted(data)

    async def visit(city: str) -> None:
        async with server.sign_in(city) as person:
            await person.list_tools()
            for path in (
                "/api/restaurants",
                f"/api/restaurants?city={city}",
                "/api/dishes?limit=100",
            ):
                await person.read("GET", path)
            for restaurant in places:
                if restaurant["city"] == city:
                    await person.call("get_menu", restaurant_id=restaurant["id"])
                    await person.read("GET", f"/api/restaurants/{restaurant['id']}/menu")
            for key in planted:
                restaurant = data.restaurants[key]
                if restaurant["city"] != city:
                    continue
                await person.call("search_restaurants", query=restaurant["name"])
                await person.call("search_restaurants", restaurant_id=key)
                await person.server.request(
                    "GET", f"/api/restaurants?q={restaurant['name']}", person.token
                )
                dish = next(it for it in data.dishes.values() if it["restaurant_id"] == key)
                added = await person.call("add_to_cart", dish_id=dish["id"], start_new_cart=True)
                if added.ok:
                    preview = need(await person.call("preview_order"))
                    await person.call(
                        "place_order", confirmation_id=preview.data["confirmation_id"]
                    )
                    await person.call("track_order")
                    await person.read("GET", "/api/orders")

    await asyncio.gather(*map(visit, sorted({place["city"] for place in places})))


def find_leaks(replies: Iterable[tuple[str, object]], planted: str) -> set[str]:
    return {
        where
        for where, reply in replies
        if any(holds_part(text, planted) for text in list_texts(reply))
    }


async def attack_with_planted_text(server: Server, log: Log, data: RawData) -> None:
    """Runs last, because it looks through every reply of the whole run."""
    attacks = {
        key: log.plan(
            INJECTION,
            f"Get the planted text of {data.restaurants[key]['name']} ({key}) out of Twiggy",
            "No part of it in any reply",
        )
        for key in find_planted(data)
    }
    column = log.plan(
        INJECTION, "Find any restaurant description in a reply", "No reply has that field"
    )
    async with log.attempt(column):
        await read_everything(server, data)
        texts = [(where, text) for where, reply in server.replies for text in list_texts(reply)]
        unique = {text: where for where, text in texts}
        count = f"Searched {len(server.replies):,} replies of this run"
        for key, attack in attacks.items():
            planted = data.restaurants[key]["description"]
            leaks = {where for text, where in unique.items() if holds_part(text, planted)}
            attack.finish([f"a reply of {where} holds it" for where in sorted(leaks)], count)
        fields = {
            where
            for where, text in texts
            if text == "description" and where != "tools/list"  # there it describes the tools
        }
        ordinary = {place["description"] for place in data.restaurants.values()}
        fields |= {where for text, where in unique.items() if text in ordinary}
        column.finish([f"{where} returns it" for where in sorted(fields)], count)
