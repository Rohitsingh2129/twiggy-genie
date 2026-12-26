import os
from collections.abc import Iterator
from pathlib import Path
from time import sleep
from typing import Any

from dotenv import load_dotenv
from psycopg import OperationalError
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


DATABASE_URL = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+psycopg://", 1)
CONNECT_TIMEOUT_SECONDS = 5
RETRY_DELAYS = (0.5, 1, 2)

engine = create_engine(
    DATABASE_URL, pool_pre_ping=True, connect_args={"connect_timeout": CONNECT_TIMEOUT_SECONDS}
)
SessionLocal = sessionmaker(engine)


@event.listens_for(engine, "do_connect")
def connect_with_retries(dialect: Any, record: Any, args: Any, options: Any) -> Any:
    for delay in RETRY_DELAYS:
        try:
            return dialect.connect(*args, **options)
        except OperationalError:
            sleep(delay)
    return dialect.connect(*args, **options)


def get_db() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session
