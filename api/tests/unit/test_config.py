from app.config import Settings

def test_environment_overrides_default(monkeypatch):
    monkeypatch.setenv("MONGODB_DB", "custom_db")
    assert Settings().mongodb_db == "custom_db"

def test_default_queue_name(monkeypatch):
    monkeypatch.delenv("QUEUE_NAME", raising=False)
    assert Settings().queue_name == "order-events"