import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.genie.memory import open_saver

with open_saver() as saver:
    saver.setup()

print("Genie's memory tables are ready.")
