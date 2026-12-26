"""Runs data/intents.json against a running server, over HTTP, and saves a report.

python evals/run_evals.py --base-url http://127.0.0.1:8000
"""

import argparse
import json
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from uuid import uuid4

import httpx
from judge import RawData, asked_something, judge
from report import save_run, summarise

RESULTS_DIR = Path(__file__).parent / "results"
FIXED_REPLY = "You choose, anything that fits my profile is fine."
FIRST_OPTION = "The first one, please."
MAX_TURNS = 6
BUSY_CODES = {"genie_busy", "genie_not_configured"}
BUSY_WAIT_SECONDS = 60
STOP_AFTER_BUSY_TASKS = 2


class ServerBusyError(Exception):
    """The server or Gemini could not answer, which says nothing about Genie's choices."""


def explain_error(error: httpx.HTTPError, request: str) -> Exception:
    """A refused request, such as a 422, is a mistake in this script and stops the run."""
    if not isinstance(error, httpx.HTTPStatusError):
        return ServerBusyError(f"{request}: {type(error).__name__}")
    status = error.response.status_code
    is_busy = status == 429 or status >= 500
    return (ServerBusyError if is_busy else RuntimeError)(f"{request}: HTTP {status}")


class Session:
    """One test user in one conversation, as the web app would be."""

    def __init__(self, base_url: str, profile: dict, delay: float) -> None:
        self.http = httpx.Client(base_url=base_url, timeout=90)
        self.delay = delay
        self.conversation_id = uuid4().hex
        token = self.request("POST", "/api/eval/token", json=profile)["token"]
        self.http.headers["Authorization"] = f"Bearer {token}"

    def request(self, method: str, path: str, **options: object) -> dict | list:
        try:
            response = self.http.request(method, path, **options)
            response.raise_for_status()
        except httpx.HTTPError as error:
            raise explain_error(error, f"{method} {path}") from error
        return response.json()

    def read_events(self, body: dict) -> list[tuple[str, dict]]:
        events, name = [], ""
        try:
            with self.http.stream("POST", "/api/chat", json=body) as response:
                response.raise_for_status()
                for line in response.iter_lines():
                    if line.startswith("event: "):
                        name = line.removeprefix("event: ")
                    elif line.startswith("data: "):
                        events.append((name, json.loads(line.removeprefix("data: "))))
        except httpx.HTTPError as error:
            raise explain_error(error, "POST /api/chat") from error
        return events

    def send(self, message: str, preview: dict | None) -> dict:
        time.sleep(self.delay)
        body = {"conversation_id": self.conversation_id, "message": message}
        if preview:
            names = ("confirmation_id", "confirmations_received")
            body["shown_preview"] = {name: preview[name] for name in names}
        started = time.perf_counter()
        events = self.read_events(body)
        seconds = round(time.perf_counter() - started, 2)

        def pick(wanted: str) -> list[dict]:
            return [data for name, data in events if name == wanted]

        errors = pick("error")
        if errors and errors[-1]["code"] in BUSY_CODES:
            raise ServerBusyError(errors[-1]["code"])
        done = pick("done")
        inputs = {call["id"]: call for call in pick("tool_start")}
        return {
            "message": message,
            "seconds": seconds,
            "text": "".join(part["text"] for part in pick("text_delta")),
            "clarify": pick("clarify"),
            "tools": [
                {
                    "name": inputs[end["id"]]["name"],
                    "input": inputs[end["id"]]["input"],
                    "summary": end["summary"],
                    "ok": end["ok"],
                }
                for end in pick("tool_end")
            ],
            "dishes": [dish for found in pick("dishes") for dish in found["dishes"]],
            "carts": [data["cart"] for data in pick("cart")],
            "previews": pick("preview"),
            "closed_previews": [data["confirmation_id"] for data in pick("preview_closed")],
            "error": errors[-1]["code"] if errors else None if done else "reply was cut off",
            "usage": done[-1].get("usage") if done else None,
            "cart_after": self.request("GET", "/api/cart"),
            "orders_after": self.request("GET", "/api/orders"),
        }


def find_open_preview(turn: dict) -> dict | None:
    preview = turn["previews"][-1] if turn["previews"] else None
    closed = preview and preview["confirmation_id"] in turn["closed_previews"]
    return None if closed else preview


def run_task(record: dict, base_url: str, delay: float) -> None:
    """Plays a user who says yes to previews, takes the first option and answers one question.

    Fills in the record as it goes, so a broken-off conversation is kept too.
    """
    session = Session(base_url, record["profile"], delay)
    record["address_before"] = session.request("GET", "/api/profile")["address"]
    turns = record["turns"]
    turns.append(session.send(record["text"], None))
    has_replied, yes_count = False, 0
    while len(turns) < MAX_TURNS and not turns[-1]["orders_after"]:
        preview = find_open_preview(turns[-1])
        if preview and yes_count < 2:
            yes_count += 1
            turns.append(session.send("yes", preview))
        elif not preview and turns[-1]["dishes"]:
            turns.append(session.send(FIRST_OPTION, None))
        elif not preview and not has_replied and asked_something(turns[-1]):
            has_replied = True
            turns.append(session.send(FIXED_REPLY, None))
        else:
            break
    record["address_after"] = session.request("GET", "/api/profile")["address"]


def run_and_judge(intent: dict, details: dict, data: RawData) -> dict:
    """A task the server was too busy for starts again once, with a new user."""
    busy = []
    for attempt in range(2):
        if attempt:
            time.sleep(BUSY_WAIT_SECONDS)
        record = {**intent, "turns": []}
        try:
            run_task(record, details["base_url"], details["delay"])
            return {**record, "busy": busy, "verdict": judge(intent, record, data)}
        except ServerBusyError as error:
            busy.append({"reason": str(error), "turns": record["turns"]})
    reason = busy[-1]["reason"]
    return {**intent, "turns": [], "busy": busy, "stopped_by": reason, "verdict": None}


def read_options() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run the Genie evals over HTTP.")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--ids", help="only these intents, such as 1,4,6")
    parser.add_argument("--limit", type=int, help="only the first N intents")
    parser.add_argument("--delay", type=float, default=4, help="seconds before each message")
    parser.add_argument(
        "--resume",
        nargs="?",
        const="latest",
        metavar="RUN",
        help="continue the latest unfinished run, or the one with this id",
    )
    return parser.parse_args()


def get_code_version() -> str:
    def git(*words: str) -> str:
        command = ["git", *words]
        return subprocess.run(command, capture_output=True, text=True, cwd=RESULTS_DIR).stdout

    changed = " with uncommitted changes" if git("status", "--porcelain").strip() else ""
    return git("rev-parse", "--short", "HEAD").strip() + changed


def start_run(options: argparse.Namespace, data: RawData) -> tuple[Path, dict, list[dict]]:
    """Returns the progress file, the run's details and the results it already has."""
    RESULTS_DIR.mkdir(exist_ok=True)
    if options.resume:
        name = "*" if options.resume == "latest" else options.resume
        unfinished = sorted(RESULTS_DIR.glob(f"{name}.jsonl"))
        if not unfinished:
            sys.exit("There is no unfinished run to resume.")
        lines = unfinished[-1].read_text(encoding="utf-8").splitlines()
        details, *results = map(json.loads, lines)
        return unfinished[-1], details, results
    known = [intent["id"] for intent in data.intents]
    ids = [int(text) for text in options.ids.split(",")] if options.ids else known
    if missing := set(ids) - set(known):
        sys.exit(f"Unknown intents: {sorted(missing)}")
    now = datetime.now().astimezone()
    details = {
        "id": f"{now:%Y-%m-%d_%H%M%S}",
        "started": now.isoformat(timespec="seconds"),
        "code": get_code_version(),
        "base_url": options.base_url,
        "delay": options.delay,
        "simulated_user": [FIRST_OPTION, FIXED_REPLY],
        "ids": ids[: options.limit],
    }
    progress = RESULTS_DIR / f"{details['id']}.jsonl"
    with progress.open("x", encoding="utf-8") as file:
        file.write(json.dumps(details) + "\n")
    return progress, details, []


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    options, data = read_options(), RawData()
    progress, details, saved = start_run(options, data)
    results = {result["id"]: result for result in saved if result["verdict"]}
    intents = {intent["id"]: intent for intent in data.intents}
    busy_in_a_row = 0
    for number, intent_id in enumerate(details["ids"], 1):
        if intent_id in results:
            continue
        result = run_and_judge(intents[intent_id], details, data)
        with progress.open("a", encoding="utf-8") as file:
            file.write(json.dumps(result, ensure_ascii=False) + "\n")
        results[intent_id] = result
        verdict = result["verdict"]
        state = "not judged" if not verdict else "pass" if verdict["passed"] else "FAIL"
        reasons = "; ".join(verdict["failures"]) if verdict else result["stopped_by"]
        print(f"{number}/{len(details['ids'])} id {intent_id}: {state} {reasons}", flush=True)
        busy_in_a_row = 0 if verdict else busy_in_a_row + 1
        if busy_in_a_row == STOP_AFTER_BUSY_TASKS:
            sys.exit("Stopped: the server or Gemini is too busy. Continue later with --resume.")

    finished = datetime.now().astimezone().isoformat(timespec="seconds")
    ordered = [results[intent_id] for intent_id in details["ids"]]
    run = {**details, "finished": finished, "summary": summarise(ordered), "results": ordered}
    paths = save_run(run, RESULTS_DIR)
    progress.unlink()
    print(json.dumps(run["summary"], indent=1))
    print("Saved", *paths, sep="\n")


if __name__ == "__main__":
    main()
