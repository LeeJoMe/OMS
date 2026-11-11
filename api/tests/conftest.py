import os
from datetime import datetime, timezone
import pytest
from fastapi.testclient import TestClient
from pymongo import MongoClient
from app.db import ensure_indexes

TEST_MONGO_URI = os.getenv(
    "TEST_MONGODB_URI", "mongodb://localhost:27018/?replicaSet=rs0&directConnection=true"
)
TEST_DB_NAME = "oms_test"   # never the real "oms" database

@pytest.fixture(scope="session")
def mongo_client():
    client = MongoClient(TEST_MONGO_URI, serverSelectionTimeoutMS=3000)
    try:
        client.admin.command("ping")
    except Exception as exc:
        pytest.fail(f"MongoDB is not reachable. Run 'docker compose up -d' first. ({exc})")
    yield client
    client.close()

@pytest.fixture
def mongo_db(mongo_client):
    db = mongo_client[TEST_DB_NAME]
    for name in db.list_collection_names():
        db.drop_collection(name)     # clean slate for every test
    ensure_indexes(db)
    return db

@pytest.fixture
def client(mongo_db):
    from app.main import app          # imported here so early steps don't need the full app
    from app.db import get_db
    app.dependency_overrides[get_db] = lambda: mongo_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()

@pytest.fixture
def make_product(mongo_db):
    def _make(name="Mug", stock=5, threshold=2):
        now = datetime.now(timezone.utc)
        return mongo_db.products.insert_one({
            "name": name, "stock_quantity": stock, "low_stock_threshold": threshold,
            "created_at": now, "updated_at": now,
        }).inserted_id
    return _make

@pytest.fixture
def make_order(mongo_db):
    def _make(items, status="pending"):
        now = datetime.now(timezone.utc)
        return mongo_db.orders.insert_one({
            "items": [{"product_id": pid, "quantity": qty} for pid, qty in items],
            "status": status, "processing_attempts": 0,
            "created_at": now, "updated_at": now,
        }).inserted_id
    return _make

@pytest.fixture
def queued(monkeypatch):
    """Replace the real queue with a list so tests can see what was sent."""
    calls = []
    monkeypatch.setattr(
        "app.routes.orders.publish_order_created",
        lambda order_id, event_id: calls.append((order_id, event_id)),
    )
    return calls