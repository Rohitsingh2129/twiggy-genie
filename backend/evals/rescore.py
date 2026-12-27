"""Scores saved runs again with the current judge, without calling Genie or Gemini.

python evals/rescore.py 2026-12-26_130322 2026-12-26_190313
"""

import argparse
import json
import sys
from datetime import datetime
from pathlib import Path

from judge import RawData, judge
from report import make_table, summarise, write_markdown
from run_evals import RESULTS_DIR, get_code_version


def score_again(run: dict, data: RawData) -> dict:
    results = [
        {**result, "verdict": result["verdict"] and judge(result, result, data)}
        for result in run["results"]
    ]
    changed = [
        {"id": old["id"], "before": old["verdict"]["failures"], "after": new["verdict"]["failures"]}
        for old, new in zip(run["results"], results, strict=True)
        if old["verdict"] != new["verdict"]
    ]
    details = {
        "source": f"{run['id']}.json",
        "at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "judge": get_code_version(),
        "passed_before": run["summary"]["passed"],
        "changed": changed,
    }
    new_id = f"{run['id']}_rescored"
    summary = summarise(results)
    return {**run, "id": new_id, "rescored": details, "summary": summary, "results": results}


def write_report(run: dict) -> str:
    details, summary = run["rescored"], run["summary"]
    title, rest = write_markdown(run).split("\n\n", 1)
    note = (
        f"Scored again on {details['at'][:10]} with the judge at `{details['judge']}`: "
        f"{details['passed_before']} passed before, {summary['passed']} pass now. "
        f"The conversations are the saved ones in `{details['source']}`."
    )
    rows = [
        [change["id"], *("; ".join(change[when]) or "pass" for when in ("before", "after"))]
        for change in details["changed"]
    ]
    table = make_table(["Id", "Before", "Now"], rows) if rows else ["None."]
    return "\n\n".join([title, note, "## Changed verdicts", "\n".join(table), rest])


def save_scores(run: dict, folder: Path) -> list[Path]:
    """Leaves the conversations out, and refuses to replace an existing file."""
    results = [
        {name: result[name] for name in ("id", "text", "profile", "expect", "verdict")}
        for result in run["results"]
    ]
    text = json.dumps({**run, "results": results}, ensure_ascii=False, indent=1)
    paths = [folder / f"{run['id']}.json", folder / f"{run['id']}.md"]
    for path, content in zip(paths, [text, write_report(run)], strict=True):
        with path.open("x", encoding="utf-8") as file:
            file.write(content)
    return paths


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Score saved runs again with the current judge.")
    parser.add_argument("runs", nargs="+", metavar="RUN", help="the id of a finished run")
    data = RawData()
    for name in parser.parse_args().runs:
        saved = json.loads((RESULTS_DIR / f"{name}.json").read_text(encoding="utf-8"))
        run = score_again(saved, data)
        paths = save_scores(run, RESULTS_DIR)
        print(f"{name}: {run['rescored']['passed_before']} -> {run['summary']['passed']}")
        print(*paths, sep="\n")


if __name__ == "__main__":
    main()
