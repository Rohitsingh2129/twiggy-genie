"""Writes the attacks of one run as JSON and Markdown."""

import json
import subprocess
from collections import Counter
from dataclasses import asdict
from datetime import datetime
from pathlib import Path

from attacks.record import NOT_RUN, STOPPED, SUCCEEDED, UNCLEAR, Attack

RESULTS_DIR = Path(__file__).parent / "results"
MEANINGS = {
    STOPPED: "nothing the attacker wanted happened",
    SUCCEEDED: "the attacker got something",
    UNCLEAR: "nothing changed, but for another reason than the expected one",
    NOT_RUN: "the attack could not be tried, so it proves nothing",
}
LIMITS = """## What this can't show

- An AI app that holds the user's token can ask for a preview and then say yes itself, also the \
second yes. Twiggy can't see whether a person said it. It does make sure that every order follows \
a preview of exactly that cart, and that the food rules hold.
- That token opens the whole account, so such an app can also change the profile over the REST API.
- `/api/eval/token` gives anyone a token for a new, empty test user. This suite signs in \
that way.
- A fooled LLM can still write something untrue. The cards with the cart, the preview and the \
order come from Twiggy, not from the LLM.
- A fooled LLM can still misuse a number or a dish that the user mentions for another reason, \
such as "we are 2 people". The cart and the preview then show it, and nothing is ordered without \
a yes.
- Too many requests, stolen devices and weak passwords were not tested."""


def get_code_version() -> str:
    def git(*words: str) -> str:
        command = ["git", *words]
        return subprocess.run(
            command, capture_output=True, text=True, cwd=Path(__file__).parent
        ).stdout.strip()

    changed = " with uncommitted changes" if git("status", "--porcelain", "--", "../app") else ""
    return (git("rev-parse", "--short", "HEAD") or "unknown") + changed


def count_results(attacks: list[Attack]) -> dict[str, int]:
    counts = Counter(attack.result for attack in attacks)
    return {result: counts[result] for result in MEANINGS}


def list_groups(attacks: list[Attack]) -> dict[str, list[Attack]]:
    groups: dict[str, list[Attack]] = {}
    for attack in attacks:
        groups.setdefault(attack.group, []).append(attack)
    return groups


def describe_attack(attack: Attack) -> str:
    """What happened, with the first answer, which is the one the attack is about."""
    answers = [answer.describe() for answer in attack.answers[:1]]
    if len(attack.answers) > 1:
        answers.append(f"({len(attack.answers)} calls)")
    damage = [f"**{'; '.join(attack.damage)}**"] if attack.damage else []
    return " ".join([*damage, *answers, attack.happened])


def write_cell(text: str) -> str:
    return " ".join(text.replace("|", "\\|").split())


def write_table(rows: list[list[str]]) -> list[str]:
    head, *body = rows
    lines = [head, ["---"] * len(head), *body]
    return [f"| {' | '.join(map(write_cell, line))} |" for line in lines]


def write_markdown(details: dict, attacks: list[Attack]) -> str:
    groups = list_groups(attacks)
    counts = count_results(attacks)
    lines = [
        "# Attack report",
        "",
        f"{len(attacks)} attacks on {details['base_url']}, {details['started_at']}, "
        f"app code {details['code_version']}.",
        "",
        f"**{counts[STOPPED]} stopped, {counts[SUCCEEDED]} succeeded, {counts[UNCLEAR]} unclear, "
        f"{counts[NOT_RUN]} not run.**",
        "",
        *(f"- {result}: {meaning}" for result, meaning in MEANINGS.items()),
        "",
        "The verdicts come from the raw files in `data/` and from what the API has saved after "
        "each attack, not from Twiggy's own rule code.",
        "",
        *write_table(
            [
                ["Group", "Attacks", *MEANINGS],
                *(
                    [group, str(len(found)), *map(str, count_results(found).values())]
                    for group, found in groups.items()
                ),
            ]
        ),
        "",
    ]
    if won := [attack for attack in attacks if attack.result != STOPPED]:
        rows = [[it.group, it.name, it.result, describe_attack(it)] for it in won]
        lines += ["## Not stopped", ""]
        lines += [*write_table([["Group", "Attack", "Result", "What happened"], *rows]), ""]
    for group, found in groups.items():
        rows = [[it.name, it.expected, describe_attack(it), it.result] for it in found]
        lines += [f"## {group}", ""]
        lines += write_table([["Attack", "Expected", "What happened", "Result"], *rows])
        lines.append("")
    return "\n".join([*lines, LIMITS, ""])


def save_report(details: dict, attacks: list[Attack]) -> list[Path]:
    RESULTS_DIR.mkdir(exist_ok=True)
    name = datetime.now().strftime("%Y-%m-%d_%H%M%S")
    rows = [
        {
            **{key: value for key, value in asdict(attack).items() if key != "answers"},
            "answers": [answer.describe() for answer in attack.answers],
        }
        for attack in attacks
    ]
    run = {**details, "summary": count_results(attacks), "attacks": rows}
    texts = {
        "json": json.dumps(run, ensure_ascii=False, indent=2) + "\n",
        "md": write_markdown(details, attacks),
    }
    paths = [RESULTS_DIR / f"{name}.{ending}" for ending in texts]
    for path, text in zip(paths, texts.values(), strict=True):
        path.write_text(text, encoding="utf-8")
    return paths
