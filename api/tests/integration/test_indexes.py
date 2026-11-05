import pytest
from datetime import datetime, timezone
from bson import ObjectId
from pymongo.errors import DuplicateKeyError
from app.db import ensure_indexes

def test_ensure_indexes_is_safe_to_run_twice(mongo_db):
    ensure_indexes(mongo_db)
    ensure_indexes(mongo_db)

def test_unique_alert_index_exists(mongo_db):
    ensure_indexes(mongo_db)
    keys = [info["key"] for info in mongo_db.stock_alerts.index_information().values() if info.get("unique")]
    assert [("order_id", 1), ("product_id", 1)] in keys

def test_duplicate_alert_for_same_order_and_product_is_rejected(mongo_db):  # FR-06, FR-07
    ensure_indexes(mongo_db)
    doc = {"order_id": ObjectId(), "product_id": ObjectId(), "resulting_stock": 1,
           "threshold": 3, "created_at": datetime.now(timezone.utc)}
    mongo_db.stock_alerts.insert_one(dict(doc))
    with pytest.raises(DuplicateKeyError):
        mongo_db.stock_alerts.insert_one(dict(doc))