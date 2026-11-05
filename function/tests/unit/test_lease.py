from datetime import timedelta
from order_processor import lease_duration

def test_default_lease_is_five_minutes(monkeypatch):
    monkeypatch.delenv("PROCESSING_LEASE_MINUTES", raising=False)
    assert lease_duration() == timedelta(minutes=5)

def test_lease_can_be_configured(monkeypatch):
    monkeypatch.setenv("PROCESSING_LEASE_MINUTES", "10")
    assert lease_duration() == timedelta(minutes=10)