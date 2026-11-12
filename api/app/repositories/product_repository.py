from __future__ import annotations

from datetime import datetime, timezone
from bson import ObjectId
from pymongo import ReturnDocument
from pymongo.database import Database

class ProductRepository:
    """All MongoDB queries for products live here, not in the routes."""

    def __init__(self, db: Database):
        self.col = db["products"]

    def list(self) -> list[dict]:
        return [self._to_dict(d) for d in self.col.find().sort("name", 1)]

    def count(self) -> int:
        return self.col.count_documents({})

    def exists(self, product_id: ObjectId) -> bool:
        return self.col.count_documents({"_id": product_id}, limit=1) > 0

    def create(self, name: str, stock_quantity: int, low_stock_threshold: int) -> dict:
        now = datetime.now(timezone.utc)
        result = self.col.insert_one({
            "name": name,
            "stock_quantity": stock_quantity,
            "low_stock_threshold": low_stock_threshold,
            "created_at": now,
            "updated_at": now,
        })
        return self._to_dict(self.col.find_one({"_id": result.inserted_id}))

    def update(self, product_id: ObjectId, name: str, stock_quantity: int,
               low_stock_threshold: int) -> dict | None:
        doc = self.col.find_one_and_update(
            {"_id": product_id},
            {"$set": {
                "name": name,
                "stock_quantity": stock_quantity,
                "low_stock_threshold": low_stock_threshold,
                "updated_at": datetime.now(timezone.utc),
            }},
            return_document=ReturnDocument.AFTER,
        )
        return self._to_dict(doc) if doc else None

    def delete(self, product_id: ObjectId) -> bool:
        return self.col.delete_one({"_id": product_id}).deleted_count == 1

    def low_stock(self) -> list[dict]:
        cursor = self.col.find({"$expr": {"$lt": ["$stock_quantity", "$low_stock_threshold"]}})
        return [self._to_dict(d) for d in cursor]

    def get_by_id(self, product_id: ObjectId) -> dict | None:
        doc = self.col.find_one({"_id": product_id})
        return self._to_dict(doc) if doc else None
    
    @staticmethod
    def _to_dict(doc: dict) -> dict:
        doc["id"] = str(doc.pop("_id"))   # ObjectId becomes a string for JSON
        return doc