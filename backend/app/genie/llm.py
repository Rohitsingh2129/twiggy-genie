import asyncio
import logging
from collections.abc import Sequence
from functools import lru_cache
from random import uniform
from typing import Any

from langchain_core.exceptions import ModelError, ModelRateLimitError
from langchain_core.messages import AIMessage, AnyMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_google_genai.chat_models import ChatGoogleGenerativeAIError

from app.config import GEMINI_API_KEY, GENIE_FALLBACK_MODEL, GENIE_MODEL
from app.genie.record import TurnRecord

REQUEST_SECONDS = 20
RETRY_DELAYS = (1, 2)

logger = logging.getLogger("genie")


class GenieError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


class Models:
    """The model to use first, then its fallbacks."""

    def __init__(self, models: Sequence[Any]) -> None:
        self.models = models

    async def ask(
        self, messages: list[AnyMessage], tools: list[dict], record: TurnRecord
    ) -> AIMessage:
        if not self.models:
            raise GenieError("genie_not_configured", "Genie isn't set up on this server yet.")
        for number, model in enumerate(self.models, 1):
            has_fallback = number < len(self.models)
            answer = await self.try_model(model, messages, tools, record, has_fallback)
            if answer:
                return answer
        raise GenieError("genie_busy", "Genie is very busy right now. Try again in a minute.")

    async def try_model(
        self,
        model: Any,
        messages: list[AnyMessage],
        tools: list[dict],
        record: TurnRecord,
        has_fallback: bool,
    ) -> AIMessage | None:
        """Retries what may pass soon. A model over its limit waits only if no other is left."""
        ready = model.bind_tools(tools) if tools else model
        for delay in (*RETRY_DELAYS, None):
            record.llm_requests += 1
            try:
                answer = await ready.ainvoke(messages)
            except (ModelError, ChatGoogleGenerativeAIError) as error:
                logger.warning("The model failed: %s", type(error).__name__)
                is_over_limit = isinstance(error, ModelRateLimitError)
                if not getattr(error, "is_retryable", False) or (is_over_limit and has_fallback):
                    return None
                if delay is not None:
                    await asyncio.sleep(delay * uniform(0.5, 1.5))
                continue
            name = getattr(model, "model", "unknown").removeprefix("models/")
            record.add_usage(name, answer.usage_metadata or {})
            if answer.tool_calls or answer.text.strip():
                record.add_model(name)
                return answer
        return None


@lru_cache
def get_models() -> Models:
    if not GEMINI_API_KEY:
        return Models([])
    return Models(
        [
            ChatGoogleGenerativeAI(
                model=name, google_api_key=GEMINI_API_KEY, max_retries=1, timeout=REQUEST_SECONDS
            )
            for name in (GENIE_MODEL, GENIE_FALLBACK_MODEL)
            if name
        ]
    )
