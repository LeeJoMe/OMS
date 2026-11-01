import uuid
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo.database import Database
from app.db import get_db
from app.messaging.queue_publisher import publish_order_created
from app.repositories.order_repository import OrderRepository
from app.repositories.product_repository import ProductRepository

router = APIRouter(prefix="/orders", tags=["orders"])

class OrderItemIn(BaseModel):
    product_id: str
    quantity: int = Field(gt=0)

class OrderIn(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1)

@router.post("", status_code=202)
def create_order(body: OrderIn, db: Database = Depends(get_db)):
    products = ProductRepository(db)
    orders = OrderRepository(db)

    merged: dict[str, int] = {}
    for item in body.items:
        merged[item.product_id] = merged.get(item.product_id, 0) + item.quantity

    try:
        items = [{"product_id": ObjectId(pid), "quantity": qty} for pid, qty in merged.items()]
    except InvalidId:
        raise HTTPException(422, "Invalid product id")

    for item in items:
        if not products.exists(item["product_id"]):
            raise HTTPException(422, f"Product not found: {item['product_id']}")

    order_id = orders.create_pending(items)

    try:
        publish_order_created(order_id, str(uuid.uuid4()))
    except Exception:
        orders.mark_failed(order_id, "ENQUEUE_FAILED", "The order could not be queued. Please try again.")
        raise HTTPException(503, "The order could not be queued")

    return {"order_id": order_id, "status": "pending"}

@router.get("/{order_id}")
def get_order(order_id: str, db: Database = Depends(get_db)):
    try:
        order = OrderRepository(db).get(order_id)
    except InvalidId:
        raise HTTPException(422, "Invalid order id")
    if order is None:
        raise HTTPException(404, "Order not found")
    return order

@router.get("")
def list_orders(db: Database = Depends(get_db)):
    return OrderRepository(db).list_recent()