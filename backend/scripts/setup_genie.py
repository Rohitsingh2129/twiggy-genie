import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.db import engine
from app.genie.memory import open_saver
from app.models import GenieTurn

with open_saver() as saver:
    saver.setup()

GenieTurn.__table__.create(engine, checkfirst=True)

print("Genie's tables are ready.")
