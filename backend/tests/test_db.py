import pytest
from psycopg import OperationalError

from app import db


class SleepingDatabase:
    def __init__(self, failures):
        self.failures = failures
        self.calls = 0

    def connect(self, *args, **options):
        self.calls += 1
        if self.calls <= self.failures:
            raise OperationalError("asleep")
        return "connection"


@pytest.fixture
def delays(monkeypatch):
    seen = []
    monkeypatch.setattr(db, "sleep", seen.append)
    return seen


def test_a_sleeping_database_is_tried_again(delays):
    database = SleepingDatabase(failures=2)
    assert db.connect_with_retries(database, None, [], {}) == "connection"
    assert (database.calls, delays) == (3, [0.5, 1])


def test_a_database_that_stays_down_is_an_error(delays):
    database = SleepingDatabase(failures=99)
    with pytest.raises(OperationalError):
        db.connect_with_retries(database, None, [], {})
    assert database.calls == 4


def test_the_engine_retries(delays, monkeypatch):
    real_connect, calls = db.engine.dialect.connect, []

    def connect(*args, **options):
        calls.append(options["connect_timeout"])
        if len(calls) == 1:
            raise OperationalError("asleep")
        return real_connect(*args, **options)

    monkeypatch.setattr(db.engine.dialect, "connect", connect)
    db.engine.dispose()
    with db.engine.connect() as connection:
        assert connection.exec_driver_sql("SELECT 1").scalar() == 1
    assert calls[0] == calls[1] == db.CONNECT_TIMEOUT_SECONDS
