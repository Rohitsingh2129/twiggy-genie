import json
from uuid import uuid4

from langchain_core.messages import AIMessage
from sqlalchemy import func, select

from app.models import Order


class FakeModel:
    def __init__(self, *answers):
        self.answers = list(answers)
        self.offered = []
        self.prompts = []

    def bind_tools(self, tools):
        self.offered.append({tool["name"] for tool in tools})
        return self

    async def ainvoke(self, messages):
        self.prompts.append(messages)
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        if callable(answer):
            return await answer()
        return AIMessage(answer) if isinstance(answer, str) else answer


def use(*calls):
    tool_calls = [{"name": name, "args": args, "id": uuid4().hex} for name, args in calls]
    return AIMessage("", tool_calls=tool_calls)


def read_stream(text):
    events = []
    for block in text.strip().split("\n\n"):
        name, data = block.split("\n")
        events.append((name.removeprefix("event: "), json.loads(data.removeprefix("data: "))))
    return events


def get_names(events):
    return [name for name, _ in events]


def get_event(events, wanted):
    return next(data for name, data in events if name == wanted)


def get_text(events):
    return "".join(data["text"] for name, data in events if name == "text_delta")


def count_orders(db, user):
    return db.scalar(select(func.count()).select_from(Order).where(Order.user_id == user.id))
