from datetime import datetime, timezone
from bson import ObjectId
from pymongo.database import Database

class OrderRepository:
    """All MongoDB queries for orders live here, not in the routes."""

    def __init__(self, db: Database):
        self.col = db["orders"]

    def create_pending(self, items: list[dict]) -> ObjectId:
        now = datetime.now(timezone.utc)
        return self.col.insert_one({
            "items": items,
            "status": "pending",
            "processing_attempts": 0,
            "created_at": now,
            "updated_at": now,
        }).inserted_id

    def mark_failed(self, order_id: ObjectId, code: str, message: str) -> None:
        now = datetime.now(timezone.utc)
        self.col.update_one({"_id": order_id}, {"$set": {
            "status": "failed",
            "updated_at": now,
            "failure": {"code": code, "message": message, "occurred_at": now},
        }})

    def get(self, order_id: ObjectId) -> dict | None:
        doc = self.col.find_one({"_id": order_id})
        return self._to_dict(doc) if doc else None

    def list_recent(self, limit: int = 50) -> list[dict]:
        return [self._to_dict(d) for d in self.col.find().sort("created_at", -1).limit(limit)]

    def count_by_status(self) -> dict[str, int]:
        pipeline = [{"$group": {"_id": "$status", "count": {"$sum": 1}}}]
        return {row["_id"]: row["count"] for row in self.col.aggregate(pipeline)}

    def has_open_orders_for(self, product_id: ObjectId) -> bool:
        """True if a pending or processing order uses this product. Used to block deletes (data model, section 3)."""
        return self.col.count_documents(
            {"status": {"$in": ["pending", "processing"]}, "items.product_id": product_id},
            limit=1,
        ) > 0

    def delete(self, order_id: ObjectId) -> bool:
        return self.col.delete_one({"_id": order_id}).deleted_count == 1
    
    @staticmethod
    def _to_dict(doc: dict) -> dict:
        doc["id"] = str(doc.pop("_id"))
        for item in doc.get("items", []):
            item["product_id"] = str(item["product_id"])   # JSON can't carry ObjectId
        return doc