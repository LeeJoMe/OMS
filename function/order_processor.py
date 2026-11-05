import logging
import os
from datetime import datetime, timedelta, timezone
from bson import ObjectId
from pymongo import MongoClient, ReturnDocument
from pymongo.database import Database
from order_rules import find_stock_problem, needs_alert

DEFAULT_LEASE_MINUTES = 5
_client: MongoClient | None = None

class OrderFailed(Exception):
    """A permanent business failure: missing product or not enough stock."""
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code, self.message = code, message

class OrderBusy(Exception):
    """Another worker holds a fresh claim. Raising makes the queue retry later instead of dropping the message."""

def lease_duration() -> timedelta:
    return timedelta(minutes=int(os.environ.get("PROCESSING_LEASE_MINUTES", DEFAULT_LEASE_MINUTES)))

def _get_db() -> Database:
    global _client
    if _client is None:
        _client = MongoClient(os.environ["MONGODB_URI"], serverSelectionTimeoutMS=5000)
    return _client[os.environ.get("MONGODB_DB", "oms")]

def process_order_event(order_id: str) -> None:
    db = _get_db()
    oid = ObjectId(order_id)
    now = datetime.now(timezone.utc)
    lease_start = now - lease_duration()

    # 1. Claim. Only one delivery can move an order from pending to processing (FR-06).
    #    A claim older than the lease is considered abandoned and may be taken over (NFR-04).
    claimed = db.orders.find_one_and_update(
        {"_id": oid, "$or": [
            {"status": "pending"},
            {"status": "processing", "processing_started_at": {"$lt": lease_start}},
        ]},
        {"$set": {"status": "processing", "processing_started_at": now, "updated_at": now},
         "$inc": {"processing_attempts": 1}},
        return_document=ReturnDocument.AFTER,
    )

    if claimed is None:
        current = db.orders.find_one({"_id": oid}, {"status": 1})
        if current is None:
            logging.error("Order %s does not exist; dropping message", order_id)
            return
        if current["status"] in ("processed", "failed"):
            logging.info("Order %s already %s; skipping duplicate delivery", order_id, current["status"])
            return
        # Someone else is working on it right now. Retry later, don't drop.
        raise OrderBusy(f"Order {order_id} is claimed by another worker")

    # 2. Stock, alerts, and final status in ONE transaction (FR-05, NFR-03).
    try:
        with db.client.start_session() as session:
            session.with_transaction(lambda s: _apply_order(db, s, claimed))
    except OrderFailed as failure:
        # Nothing changed, so record a terminal failure (FR-10).
        db.orders.update_one({"_id": oid}, {"$set": {
            "status": "failed",
            "updated_at": datetime.now(timezone.utc),
            "failure": {"code": failure.code, "message": failure.message,
                        "occurred_at": datetime.now(timezone.utc)},
        }})
        logging.warning("Order %s failed: %s", order_id, failure.code)   # NFR-09
    # Any other exception (for example a dropped connection) propagates. The message is retried,
    # and the order stays "processing" until the lease expires and a retry can reclaim it.

def _apply_order(db: Database, session, order: dict) -> None:
    now = datetime.now(timezone.utc)

    product_ids = [item["product_id"] for item in order["items"]]
    products = {p["_id"]: p for p in db.products.find({"_id": {"$in": product_ids}}, session=session)}
    problem = find_stock_problem(order["items"], products)
    if problem:
        raise OrderFailed(problem.code, problem.message)

    # Decrement. The filter re-checks stock, so a concurrent change can't drive it negative.
    for item in order["items"]:
        res = db.products.update_one(
            {"_id": item["product_id"], "stock_quantity": {"$gte": item["quantity"]}},
            {"$inc": {"stock_quantity": -item["quantity"]}, "$set": {"updated_at": now}},
            session=session,
        )
        if res.matched_count != 1:
            raise OrderFailed("INSUFFICIENT_STOCK", "Stock changed while processing this order.")

    # Alerts use the stock value after the decrement. The unique index prevents duplicates (FR-07).
    for item in order["items"]:
        product = db.products.find_one({"_id": item["product_id"]}, session=session)
        if needs_alert(product["stock_quantity"], product["low_stock_threshold"]):
            db.stock_alerts.update_one(
                {"order_id": order["_id"], "product_id": item["product_id"]},
                {"$setOnInsert": {
                    "resulting_stock": product["stock_quantity"],
                    "threshold": product["low_stock_threshold"],
                    "created_at": now,
                }},
                upsert=True,
                session=session,
            )

    # The final status commits together with the inventory changes.
    db.orders.update_one(
        {"_id": order["_id"]},
        {"$set": {"status": "processed", "processed_at": now, "updated_at": now}},
        session=session,
    )
    
DEFAULT_LEASE_MINUTES = 5
_client: MongoClient | None = None

def lease_duration() -> timedelta:
    """Read at call time so tests and config changes take effect without a restart."""
    return timedelta(minutes=int(os.environ.get("PROCESSING_LEASE_MINUTES", DEFAULT_LEASE_MINUTES)))