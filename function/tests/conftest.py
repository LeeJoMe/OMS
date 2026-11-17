import os
import pytest
from pymongo import MongoClient

TEST_MONGO_URI = os.getenv(
    "TEST_MONGODB_URI", "mongodb://localhost:27017/?replicaSet=rs0&directConnection=true"
)

@pytest.fixture(scope="session")
def mongo_client():
    client = MongoClient(TEST_MONGO_URI, serverSelectionTimeoutMS=3000)
    try:
        client.admin.command("ping")
    except Exception as exc:
        pytest.fail(f"MongoDB is not reachable. Run 'docker compose up -d'. ({exc})")
    yield client
    client.close()

@pytest.fixture
def mongo_db(mongo_client):
    db = mongo_client["oms_test"]
    for name in db.list_collection_names():
        db.drop_collection(name)
    db["stock_alerts"].create_index([("order_id", 1), ("product_id", 1)], unique=True)
    return db