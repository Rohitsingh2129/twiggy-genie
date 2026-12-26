from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field

from app.genie.llm import Models
from app.genie.prompt import Profile
from app.genie.record import TurnRecord
from app.genie.twiggy import Twiggy


@dataclass
class Find:
    """What one search found, with the words it looked for."""

    dishes: list[dict]
    query: str | None
    is_over_limit: bool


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
    refusals: list[dict] = field(default_factory=list)
    finds: list[Find] = field(default_factory=list)
    undecided: set[str] = field(default_factory=set)
    preview: dict | None = None
    cart: dict | None = None
    has_changed_cart: bool = False
    has_added: bool = False
    added: set[str] = field(default_factory=set)
    is_change_refused: bool = False
    text: str = ""
    said: list[str] = field(default_factory=list)
    last_reply: str = ""
    wants_others: bool = False
    is_delegated: bool = False
    is_still_vague: bool = False
    picked: dict | None = None
    replaces: dict | None = None
    chosen: dict | None = None
    searches_left: int | None = None
    nothing_found: str | None = None
    steps: int = 0
    is_placing: bool = False

    @property
    def last_find(self) -> Find | None:
        return self.finds[-1] if self.finds else None

    @property
    def found_dishes(self) -> list[dict]:
        return self.finds[-1].dishes if self.finds else []

    def get_find(self, dish_ids: set[str]) -> Find | None:
        """The latest search that found any of these dishes."""
        for find in reversed(self.finds):
            if any(dish["id"] in dish_ids for dish in find.dishes):
                return find
        return None


@dataclass
class Outcome:
    summary: str
    output: dict
    events: list[dict] = field(default_factory=list)
    ok: bool = True


def refuse(code: str, message: str) -> Outcome:
    return Outcome(message, {"refused": message, "code": code}, ok=False)
