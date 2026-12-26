import re
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass, field

import httpx2
from mcp import Client
from mcp.client.streamable_http import streamable_http_client

from app import config

CALL_SECONDS = 20
REFUSAL = re.compile(r"(?:Error executing tool \w+: )?(?:([a-z_]+): )?(.*)", re.DOTALL)


@dataclass
class Reply:
    ok: bool
    data: dict = field(default_factory=dict)
    code: str = ""
    message: str = ""


class Twiggy:
    """Twiggy's MCP tools, called as the signed-in user."""

    def __init__(self, client: Client) -> None:
        self.client = client

    async def list_tools(self) -> list[dict]:
        tools = (await self.client.list_tools()).tools
        return [
            {"name": it.name, "description": it.description, "parameters": it.input_schema}
            for it in tools
        ]

    async def call(self, name: str, values: dict) -> Reply:
        result = await self.client.call_tool(name, values, read_timeout_seconds=CALL_SECONDS)
        if not result.is_error:
            return Reply(ok=True, data=result.structured_content or {})
        text = result.content[0].text if result.content else ""
        code, message = REFUSAL.fullmatch(text).groups()
        return Reply(ok=False, code=code or "refused", message=message[:300])


@asynccontextmanager
async def open_twiggy(token: str) -> AsyncIterator[Twiggy]:
    headers = {"Authorization": f"Bearer {token}"}
    async with (
        httpx2.AsyncClient(headers=headers, timeout=CALL_SECONDS) as http,
        Client(streamable_http_client(config.MCP_URL, http_client=http)) as client,
    ):
        yield Twiggy(client)
