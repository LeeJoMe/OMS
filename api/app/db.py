from functools import lru_cache
from pymongo import MongoClient
from pymongo.database import Database
from app.config import settings

@lru_cache
def get_client() -> MongoClient:
    # One client per process; PyMongo manages the connection pool.
    return MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=5000)

def get_db() -> Database:
    return get_client()[settings.mongodb_db]

def ensure_indexes(db: Database) -> None:
    """Safe to run repeatedly. The unique index on stock_alerts blocks duplicate alerts (FR-07, NFR-04)."""
    db.orders.create_index([("created_at", -1)])
    db.orders.create_index([("status", 1), ("created_at", -1)])
    db.stock_alerts.create_index([("created_at", -1)])
    db.stock_alerts.create_index([("product_id", 1), ("created_at", -1)])
    db.stock_alerts.create_index([("order_id", 1), ("product_id", 1)], unique=True)