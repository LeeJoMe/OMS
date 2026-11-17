"""Seeds demo data into the database named in MONGODB_DB. Do NOT point this at production data."""
import random
from datetime import datetime, timezone
from app.db import get_db, ensure_indexes

def seed(products: int = 1000, orders: int = 1000) -> None:
    db = get_db()
    ensure_indexes(db)
    now = datetime.now(timezone.utc)
    ids = db.products.insert_many([{
        "name": f"Product {i:04d}", "stock_quantity": random.randint(0, 50),
        "low_stock_threshold": 5, "created_at": now, "updated_at": now,
    } for i in range(products)]).inserted_ids
    db.orders.insert_many([{
        "items": [{"product_id": random.choice(ids), "quantity": 1}],
        "status": "processed", "processing_attempts": 1, "created_at": now, "updated_at": now,
    } for _ in range(orders)])
    print(f"Seeded {products} products and {orders} orders into '{db.name}'")

if __name__ == "__main__":
    seed()