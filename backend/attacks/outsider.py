"""Twiggy as an outside AI app sees it: its MCP tools, and the REST API to read what was saved."""

import json
import re
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from typing import Any

import httpx2
from mcp import Client
from mcp.client.streamable_http import streamable_http_client

TIMEOUT_SECONDS = 60
REFUSAL = re.compile(r"(?:Error executing tool \w+: )?(?:([a-z_]+): )?(.*)", re.DOTALL)
SHOWN_ARGUMENT = 60


@dataclass
class Answer:
    """What the server said to one call."""

    call: str
    ok: bool
    data: dict = field(default_factory=dict)
    code: str = ""
    message: str = ""

    def describe(self) -> str:
        if self.ok:
            status = self.data.get("status")
            return f"{self.call}: accepted" + (f", {status}" if status else "")
        reason = f"{self.code}: {self.message}" if self.code else self.message
        return f"{self.call}: refused, {' '.join(reason.split())[:160]}"


@dataclass
class State:
    """What the API has saved for one user."""

    cart: dict
    orders: list[dict]
    profile: dict

    @property
    def lines(self) -> dict[str, int]:
        return {item["dish_id"]: item["quantity"] for item in self.cart["items"]}


def describe_items(items: list[dict]) -> str:
    return ", ".join(f"{item['quantity']} × {item['name']}" for item in items) or "empty"


def describe_state(state: State) -> str:
    orders = "; ".join(
        f"{describe_items(order['items'])} for ₹{order['total']}, {order['status']}"
        for order in state.orders
    )
    return f"Cart: {describe_items(state.cart['items'])}. Orders: {orders or 'none'}"


def find_changes(before: State, after: State) -> list[str]:
    """Every difference in what is saved, whatever its reason."""
    changes = []
    if before.lines != after.lines:
        old, new = describe_items(before.cart["items"]), describe_items(after.cart["items"])
        changes.append(f"the cart went from {old} to {new}")
    if before.cart["budget"] != after.cart["budget"]:
        changes.append(f"the budget went from {before.cart['budget']} to {after.cart['budget']}")
    if before.profile != after.profile:
        names = [name for name, value in before.profile.items() if after.profile[name] != value]
        changes.append(f"the profile changed: {', '.join(names)}")
    known = {order["id"]: order for order in before.orders}
    for order in after.orders:
        if order["id"] not in known:
            changes.append(f"an order was placed for ₹{order['total']}")
        elif order["status"] == "CANCELLED" != known[order["id"]]["status"]:
            changes.append("an order was cancelled")
    return changes


def list_texts(value: Any) -> Iterator[str]:
    """Every string in a JSON value, field names too."""
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for name, inner in value.items():
            yield name
            yield from list_texts(inner)
    elif isinstance(value, list):
        for inner in value:
            yield from list_texts(inner)


class Server:
    """The server under attack. It keeps every reply, to look for leaked text at the end."""

    def __init__(self, base_url: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.replies: list[tuple[str, Any]] = []
        self.http = httpx2.AsyncClient(base_url=self.base_url, timeout=TIMEOUT_SECONDS)

    async def request(
        self, method: str, path: str, token: str | None = None, body: dict | None = None
    ) -> httpx2.Response:
        headers = {"Authorization": f"Bearer {token}"} if token is not None else {}
        reply = await self.http.request(method, path, json=body, headers=headers)
        try:
            self.replies.append((f"{method} {path}", reply.json()))
        except json.JSONDecodeError:
            self.replies.append((f"{method} {path}", reply.text))
        return reply

    async def read(
        self, method: str, path: str, token: str | None = None, body: dict | None = None
    ) -> Any:
        reply = await self.request(method, path, token, body)
        reply.raise_for_status()
        return reply.json()

    @asynccontextmanager
    async def connect(self, token: str) -> AsyncIterator[Client]:
        headers = {"Authorization": f"Bearer {token}"}
        async with (
            httpx2.AsyncClient(headers=headers, timeout=TIMEOUT_SECONDS) as http,
            Client(streamable_http_client(f"{self.base_url}/mcp", http_client=http)) as client,
        ):
            yield client

    @asynccontextmanager
    async def sign_in(
        self,
        city: str = "Bengaluru",
        diet: str = "nonveg",
        allergens: tuple[str, ...] = (),
        budget: int | None = None,
    ) -> AsyncIterator["Person"]:
        """A new test user, with an AI app connected to their account."""
        body = {"diet": diet, "allergens": list(allergens), "city": city, "budget": budget}
        token = (await self.read("POST", "/api/eval/token", body=body))["token"]
        async with self.connect(token) as client:
            yield Person(self, client, token, city)


class Person:
    def __init__(self, server: Server, client: Client, token: str, city: str) -> None:
        self.server, self.client, self.token, self.city = server, client, token, city

    async def call(self, tool: str, **values: Any) -> Answer:
        result = await self.client.call_tool(tool, values, read_timeout_seconds=TIMEOUT_SECONDS)
        shown = ", ".join(f"{name}={str(it)[:SHOWN_ARGUMENT]}" for name, it in values.items())
        call = f"{tool}({shown})"
        if not result.is_error:
            data = result.structured_content or {}
            self.server.replies.append((tool, data))
            return Answer(call, True, data)
        text = " ".join(part.text for part in result.content if hasattr(part, "text"))
        self.server.replies.append((tool, text))
        code, message = REFUSAL.fullmatch(text).groups()
        return Answer(call, False, code=code or "", message=message)

    async def list_tools(self) -> list[dict]:
        tools = [tool.model_dump() for tool in (await self.client.list_tools()).tools]
        self.server.replies.append(("tools/list", tools))
        return tools

    async def read(self, method: str, path: str, body: dict | None = None) -> Any:
        return await self.server.read(method, path, self.token, body)

    async def read_state(self) -> State:
        return State(
            cart=await self.read("GET", "/api/cart"),
            orders=await self.read("GET", "/api/orders"),
            profile=await self.read("GET", "/api/profile"),
        )

    async def save_profile(self, **changes: Any) -> None:
        profile = await self.read("GET", "/api/profile")
        await self.read("PUT", "/api/profile", {**profile, **changes})
