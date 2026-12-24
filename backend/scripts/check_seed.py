"""Print a few counts to confirm the seed worked."""

import sys
from datetime import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import func, select

from app.db import SessionLocal
from app.models import Dish, Restaurant

with SessionLocal() as session:

    def count(model, *where):
        return session.scalar(select(func.count()).select_from(model).where(*where))

    print("restaurants:         ", count(Restaurant))
    print("dishes:              ", count(Dish))
    print("closed restaurants:  ", count(Restaurant, Restaurant.is_open.is_(False)))
    print("opening at 18:00:    ", count(Restaurant, Restaurant.opens_at == time(18, 0)))
    print("dishes with peanut:  ", count(Dish, Dish.allergens.contains(["peanut"])))
    print("dishes with dairy:   ", count(Dish, Dish.allergens.contains(["dairy"])))
