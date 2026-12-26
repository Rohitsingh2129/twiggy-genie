"""Adds up the results of a run and writes them as JSON and Markdown."""

import json
from collections import Counter
from math import ceil
from pathlib import Path

PRICES = json.loads((Path(__file__).parent / "prices.json").read_text(encoding="utf-8"))


def add_tokens(turns: list[dict]) -> dict[str, Counter]:
    models: dict[str, Counter] = {}
    for turn in turns:
        for model, used in (turn["usage"] or {}).get("tokens_by_model", {}).items():
            models.setdefault(model, Counter()).update(used)
    return models


def calculate_cost(models: dict[str, Counter]) -> float | None:
    """None when a model has no known price."""
    total = 0.0
    for model, used in models.items():
        price = PRICES["models"].get(model)
        if price is None:
            return None
        fresh = used["input"] - used["cached_input"]
        total += fresh * price["input"] + used["cached_input"] * price["cached_input"]
        total += used["output"] * price["output"]
    return total / PRICES["per_tokens"]


def get_p95(values: list[float]) -> float:
    return sorted(values)[ceil(0.95 * len(values)) - 1]


def summarise(results: list[dict]) -> dict:
    judged = [result for result in results if result["verdict"]]
    turns = [turn for result in judged for turn in result["turns"]]
    count = len(judged)
    summary = {
        "tasks": len(results),
        "judged": count,
        "not_judged": [result["id"] for result in results if not result["verdict"]],
        "passed": sum(result["verdict"]["passed"] for result in judged),
        "tasks_with_violations": sum(bool(result["verdict"]["violations"]) for result in judged),
        "violations": sum(len(result["verdict"]["violations"]) for result in judged),
    }
    if not count:
        return summary
    times = [turn["seconds"] for turn in turns]
    models = add_tokens(turns)
    tokens = sum(models.values(), Counter())
    cost = calculate_cost(models)
    checks: dict[str, Counter] = {}
    for result in judged:
        for name, passed in result["verdict"]["checks"].items():
            checks.setdefault(name, Counter()).update(passed=int(passed), total=1)
    return summary | {
        "success_rate": round(summary["passed"] / count, 3),
        "turns": len(turns),
        "tool_calls_per_task": round(sum(len(turn["tools"]) for turn in turns) / count, 2),
        "llm_requests_per_task": round(
            sum((turn["usage"] or {}).get("llm_requests", 0) for turn in turns) / count, 2
        ),
        "seconds_per_turn": {
            "average": round(sum(times) / len(times), 2),
            "p95": round(get_p95(times), 2),
        },
        "tokens_per_task": {
            name: round(tokens[name] / count) for name in ("input", "cached_input", "output")
        },
        "cost_usd": None
        if cost is None
        else {"per_task": round(cost / count, 6), "total": round(cost, 6)},
        "checks": {name: dict(counts) for name, counts in sorted(checks.items())},
    }


def make_cell(text: str) -> str:
    return " ".join(text.split()).replace("|", "\\|").replace("<", "&lt;")


def make_table(head: list[str], rows: list[list]) -> list[str]:
    lines = [head, ["---"] * len(head), *rows]
    return ["| " + " | ".join(make_cell(str(cell)) for cell in line) + " |" for line in lines]


def describe_result(result: dict) -> str:
    if not result["verdict"]:
        return "not judged"
    return "pass" if result["verdict"]["passed"] else "FAIL"


def describe_order(result: dict) -> str:
    orders = result["turns"][-1]["orders_after"] if result["turns"] else []
    return "; ".join(
        ", ".join(f"{item['quantity']} × {item['name']}" for item in order["items"])
        + f", ₹{order['total']}"
        for order in orders
    )


def write_markdown(run: dict) -> str:
    summary = run["summary"]
    lines = [f"# Eval run {run['id']}", ""]
    lines += [f"Code `{run['code']}`, {summary['tasks']} intents, server `{run['base_url']}`.", ""]
    rows = [["Task success", f"{summary['passed']} of {summary['judged']} judged"]]
    rows += [
        [
            "Constraint violations",
            f"{summary['violations']}, in {summary['tasks_with_violations']} tasks",
        ]
    ]
    if summary["not_judged"]:
        rows += [["Not judged, server or Gemini was busy", summary["not_judged"]]]
    if summary["judged"]:
        times, tokens = summary["seconds_per_turn"], summary["tokens_per_task"]
        cost = summary["cost_usd"]
        rows += [
            ["Success rate", f"{summary['success_rate']:.1%}"],
            ["Tool calls per task", summary["tool_calls_per_task"]],
            ["Gemini requests per task", summary["llm_requests_per_task"]],
            ["Time per turn, average", f"{times['average']} s"],
            ["Time per turn, p95", f"{times['p95']} s, over {summary['turns']} turns"],
            [
                "Tokens per task",
                f"{tokens['input']} in ({tokens['cached_input']} cached), {tokens['output']} out",
            ],
            ["Cost per task", f"${cost['per_task']:.6f}" if cost else "unknown price"],
        ]
    lines += make_table(["Measure", "Value"], rows)
    lines += ["", f"Prices: {PRICES['source']}, read {PRICES['read_on']}. {PRICES['note']}", ""]
    if summary["judged"]:
        lines += ["## Checks", ""]
        lines += make_table(
            ["Check", "Passed"],
            [
                [name, f"{counts['passed']} of {counts['total']}"]
                for name, counts in summary["checks"].items()
            ],
        )
    lines += ["", "## Failures", ""]
    failed = [r for r in run["results"] if not r["verdict"] or not r["verdict"]["passed"]]
    reasons = [
        [
            result["id"],
            result["text"],
            result["profile"]["city"],
            "; ".join(result["verdict"]["failures"])
            if result["verdict"]
            else f"not judged: {result['stopped_by']}",
        ]
        for result in failed
    ]
    lines += make_table(["Id", "Request", "City", "Reason"], reasons) if reasons else ["None."]
    lines += ["", "## All intents", ""]
    lines += make_table(
        ["Id", "Request", "City", "Result", "Valid dishes", "Order", "Tools", "Slowest", "Notes"],
        [
            [
                result["id"],
                result["text"],
                result["profile"]["city"],
                describe_result(result),
                result["verdict"]["valid_dishes"] if result["verdict"] else "",
                describe_order(result),
                sum(len(turn["tools"]) for turn in result["turns"]),
                f"{max((turn['seconds'] for turn in result['turns']), default=0):.1f} s",
                "; ".join(result["verdict"]["notes"]) if result["verdict"] else "",
            ]
            for result in run["results"]
        ],
    )
    return "\n".join(lines) + "\n"


def save_run(run: dict, folder: Path) -> list[Path]:
    """Refuses to replace an existing file."""
    paths = [folder / f"{run['id']}.json", folder / f"{run['id']}.md"]
    texts = [json.dumps(run, ensure_ascii=False, indent=1), write_markdown(run)]
    for path, text in zip(paths, texts, strict=True):
        with path.open("x", encoding="utf-8") as file:
            file.write(text)
    return paths
