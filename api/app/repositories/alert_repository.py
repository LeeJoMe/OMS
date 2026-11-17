from pymongo.database import Database

class AlertRepository:
    def __init__(self, db: Database):
        self.col = db["stock_alerts"]
        self.products = db["products"]

    def list_recent(self, limit: int = 50) -> list[dict]:
        alerts = list(self.col.find().sort("created_at", -1).limit(limit))
        product_ids = [a["product_id"] for a in alerts]
        names = {p["_id"]: p["name"] for p in self.products.find(
            {"_id": {"$in": product_ids}}, {"name": 1})}
        return [{
            "id": str(a["_id"]),
            "product_id": str(a["product_id"]),
            # Data model: historical alerts may outlive their product.
            "product_name": names.get(a["product_id"], "(deleted product)"),
            "order_id": str(a["order_id"]),
            "resulting_stock": a["resulting_stock"],
            "threshold": a["threshold"],
            "created_at": a["created_at"],
        } for a in alerts]