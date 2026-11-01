import uuid
from datetime import datetime, timezone
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.db import get_db
from app.messaging.queue_publisher import publish_order_created

router = APIRouter(prefix="/orders", tags=["orders"])

class OrderItemIn(BaseModel):
    product_id: str
    quantity: int = Field(gt=0)          # positive whole number (FR-03)

class OrderIn(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1)

@router.post("", status_code=202)
def create_order(body: OrderIn):
    db = get_db()

    # Merge repeated product IDs so stock is checked once per product.
    merged: dict[str, int] = {}
    for item in body.items:
        merged[item.product_id] = merged.get(item.product_id, 0) + item.quantity

    try:
        items = [{"product_id": ObjectId(pid), "quantity": qty} for pid, qty in merged.items()]
    except InvalidId:
        raise HTTPException(422, "Invalid product id")

    # Reject the whole order if any product is missing. Invalid orders are never queued.
    for item in items:
        if db.products.count_documents({"_id": item["product_id"]}, limit=1) == 0:
            raise HTTPException(422, f"Product not found: {item['product_id']}")

    now = datetime.now(timezone.utc)
    order_id = db.orders.insert_one({
        "items": items,
        "status": "pending",
        "processing_attempts": 0,
        "created_at": now,
        "updated_at": now,
    }).inserted_id

    # Queue it. If queuing fails, record that and don't report success (architecture doc, step 4).
    try:
        publish_order_created(str(order_id), str(uuid.uuid4()))
    except Exception:
        db.orders.update_one({"_id": order_id}, {"$set": {
            "status": "failed",
            "updated_at": datetime.now(timezone.utc),
            "failure": {"code": "ENQUEUE_FAILED",
                        "message": "The order could not be queued. Please try again.",
                        "occurred_at": datetime.now(timezone.utc)},
        }})
        raise HTTPException(503, "The order could not be queued")

    return {"order_id": str(order_id), "status": "pending"}