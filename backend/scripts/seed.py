"""Create the tables and load the JSON data. Safe to run more than once."""

import json
import sys
from datetime import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from sqlalchemy.dialects.postgresql import insert

from app.db import SessionLocal, engine
from app.models import Base, Dish, Restaurant


def load(filename):
    return json.loads((ROOT / "data" / filename).read_text(encoding="utf-8"))


def upsert(session, model, rows):
    """Insert rows; if an id already exists, update that row instead."""
    stmt = insert(model)
    updates = {c.name: stmt.excluded[c.name] for c in model.__table__.columns if c.name != "id"}
    session.execute(stmt.on_conflict_do_update(index_elements=["id"], set_=updates), rows)


restaurants = load("restaurants.json")
for r in restaurants:
    opens, closes = r.pop("open_hours").split("-")
    r["opens_at"] = time.fromisoformat(opens)
    r["closes_at"] = time.fromisoformat(closes)
dishes = load("dishes.json")

Base.metadata.create_all(engine)
with SessionLocal.begin() as session:
    upsert(session, Restaurant, restaurants)
    upsert(session, Dish, dishes)

print(f"Seeded {len(restaurants)} restaurants and {len(dishes)} dishes.")
