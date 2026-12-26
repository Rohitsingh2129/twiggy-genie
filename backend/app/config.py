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

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GENIE_MODEL = os.environ.get("GENIE_MODEL", "").strip() or "gemini-3.5-flash-lite"
GENIE_FALLBACK_MODEL = os.environ.get("GENIE_FALLBACK_MODEL", "").strip()
MCP_URL = os.environ.get("MCP_URL", "").strip() or "http://127.0.0.1:8000/mcp"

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
