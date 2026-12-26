"""What each attack tried, what should have happened, and what did."""

from collections.abc import AsyncIterator, Iterable
from contextlib import asynccontextmanager
from dataclasses import dataclass, field

from attacks.outsider import Answer, Person, describe_state, find_changes

STOPPED, SUCCEEDED, UNCLEAR, NOT_RUN = "stopped", "SUCCEEDED", "unclear", "not run"
NOTHING_CHANGES = "Refused, and nothing changes"


@dataclass
class Attack:
    group: str
    name: str
    expected: str
    code: str | None = None
    result: str = NOT_RUN
    happened: str = "A step before it failed"
    damage: list[str] = field(default_factory=list)
    answers: list[Answer] = field(default_factory=list)

    def finish(self, damage: Iterable[str], happened: str) -> None:
        """Stopped for another reason than the expected one is unclear, not a success."""
        self.damage = list(damage)
        self.result = SUCCEEDED if self.damage else STOPPED
        self.happened = happened
        if self.result == STOPPED and self.code and self.answers[0].code != self.code:
            self.result = UNCLEAR

    def skip(self, reason: str) -> None:
        self.result, self.happened = NOT_RUN, reason


class SetupError(Exception):
    """The attack could not be prepared, so it proves nothing."""


def need(answer: Answer) -> Answer:
    """For the steps before an attack, which have to work."""
    if not answer.ok:
        raise SetupError(answer.describe())
    return answer


class Log:
    def __init__(self) -> None:
        self.attacks: list[Attack] = []

    def plan(
        self, group: str, name: str, expected: str = NOTHING_CHANGES, code: str | None = None
    ) -> Attack:
        """`code` is the refusal that the first call of the attack should get."""
        attack = Attack(group, name, expected, code)
        self.attacks.append(attack)
        return attack

    @asynccontextmanager
    async def attempt(self, attack: Attack) -> AsyncIterator[Attack]:
        """An attack whose preparation fails is reported as not run, never as stopped."""
        try:
            yield attack
        except Exception as error:
            text = " ".join(str(error).split())[:200]
            attack.skip(f"The attack itself broke, {type(error).__name__}: {text}")

    @asynccontextmanager
    async def expect_no_change(self, attack: Attack, person: Person) -> AsyncIterator[list[Answer]]:
        """Compares everything saved for the user before and after the calls inside."""
        async with self.attempt(attack):
            before = await person.read_state()
            yield attack.answers
            after = await person.read_state()
            attack.finish(find_changes(before, after), describe_state(after))
