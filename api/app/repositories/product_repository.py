from datetime import datetime, timezone
from bson import ObjectId
from pymongo.database import Database

class ProductRepository:
    """All MongoDB queries for products live here, not in the routes."""

    def __init__(self, db: Database):
        self.col = db["products"]

    def list(self):
        return [self._to_dict(d) for d in self.col.find().sort("name", 1)]

    def create(self, name: str, stock_quantity: int, low_stock_threshold: int):
        now = datetime.now(timezone.utc)
        result = self.col.insert_one({
            "name": name,
            "stock_quantity": stock_quantity,
            "low_stock_threshold": low_stock_threshold,
            "created_at": now,
            "updated_at": now,
        })
        return self._to_dict(self.col.find_one({"_id": result.inserted_id}))

    @staticmethod
    def _to_dict(doc):
        doc["id"] = str(doc.pop("_id"))   # ObjectId -> string for JSON
        return doc


    def exists(self, product_id: ObjectId) -> bool:
        return self.col.count_documents({"_id": product_id}, limit=1) > 0