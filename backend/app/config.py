import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

JWT_SECRET = os.environ.get("JWT_SECRET", "").strip()
if not JWT_SECRET:
    raise RuntimeError("JWT_SECRET is missing. Set it before starting the server.")

TOKEN_DAYS = 7

MCP_ALLOWED_HOSTS = [
    host.strip()
    for host in (os.environ.get("MCP_ALLOWED_HOSTS") or "localhost,127.0.0.1,[::1]").split(",")
    if host.strip()
]

PREVIEW_SECONDS = 5 * 60
# An order above this many rupees needs a second yes.
EXTRA_CONFIRMATION_ABOVE = 2000
# Seconds after an order is placed when it reaches each step.
ORDER_STEP_SECONDS = {
    "ACCEPTED": 20,
    "PREPARING": 120,
    "OUT_FOR_DELIVERY": 240,
    "DELIVERED": 420,
}
