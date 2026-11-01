from datetime import datetime, timezone
from bson import ObjectId
from pymongo.database import Database

class OrderRepository:
    """All MongoDB queries for orders live here, not in the routes."""

    def __init__(self, db: Database):
        self.col = db["orders"]

    def create_pending(self, items: list[dict]) -> str:
        now = datetime.now(timezone.utc)
        result = self.col.insert_one({
            "items": items,
            "status": "pending",
            "processing_attempts": 0,
            "created_at": now,
            "updated_at": now,
        })
        return str(result.inserted_id)

    def mark_failed(self, order_id: str, code: str, message: str) -> None:
        now = datetime.now(timezone.utc)
        self.col.update_one({"_id": ObjectId(order_id)}, {"$set": {
            "status": "failed",
            "updated_at": now,
            "failure": {"code": code, "message": message, "occurred_at": now},
        }})

    def get(self, order_id: str) -> dict | None:
        doc = self.col.find_one({"_id": ObjectId(order_id)})
        return self._to_dict(doc) if doc else None

    def list_recent(self, limit: int = 50) -> list[dict]:
        return [self._to_dict(d) for d in self.col.find().sort("created_at", -1).limit(limit)]

    @staticmethod
    def _to_dict(doc: dict) -> dict:
        doc["id"] = str(doc.pop("_id"))
        return doc