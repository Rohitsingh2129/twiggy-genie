"""Attacks a running Twiggy server as an outside AI app would, and saves a report.

python attacks/run_attacks.py --base-url http://127.0.0.1:8000
"""

import argparse
import asyncio
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from attacks.access import AccessAttacks, attack_with_planted_text
from attacks.attack_report import count_results, get_code_version, save_report
from attacks.food import attack_food
from attacks.fooled import attack_with_fooled_ai
from attacks.orders import OrderAttacks
from attacks.outsider import Server
from attacks.record import SUCCEEDED, Log
from evals.judge import RawData


def read_options() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Attack a running Twiggy server.")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument(
        "--no-wait",
        action="store_true",
        help="leave out the attack that waits five minutes for a preview to expire",
    )
    return parser.parse_args()


async def run_attacks(base_url: str, waits: bool) -> Log:
    log, local_log, data, server = Log(), Log(), RawData(), Server(base_url)
    reply = await server.request("GET", "/health")
    if reply.status_code != 200:
        sys.exit(f"{base_url}/health answered {reply.status_code}.")
    await asyncio.gather(
        attack_food(server, log, data),
        OrderAttacks(server, log, data, waits).run(),
        AccessAttacks(server, log, data).run(),
        attack_with_fooled_ai(local_log, data),
    )
    await attack_with_planted_text(server, log, data)
    log.attacks += local_log.attacks
    return log


def main() -> None:
    options = read_options()
    details = {
        "base_url": options.base_url,
        "started_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "code_version": get_code_version(),
    }
    log = asyncio.run(run_attacks(options.base_url, not options.no_wait))
    for attack in log.attacks:
        if attack.damage:
            print(f"{attack.result}  {attack.group}: {attack.name}\n    {'; '.join(attack.damage)}")
    counts = count_results(log.attacks)
    print(", ".join(f"{count} {result}" for result, count in counts.items()))
    print(*save_report(details, log.attacks), sep="\n")
    sys.exit(1 if counts[SUCCEEDED] else 0)


if __name__ == "__main__":
    main()
