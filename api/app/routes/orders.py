import uuid
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from pymongo.database import Database
from app.db import get_db
from app.ids import parse_object_id
from app.domain.order_rules import consolidate_quantities
from app.messaging.queue_publisher import publish_order_created
from app.domain.stock_rules import can_order
from app.repositories.order_repository import OrderRepository
from app.repositories.product_repository import ProductRepository

router = APIRouter(prefix="/orders", tags=["orders"])

class OrderItemIn(BaseModel):
    product_id: str
    quantity: int = Field(gt=0)          # FR-03: positive whole number

class OrderIn(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1)

@router.post("", status_code=202)
def create_order(body: OrderIn, db: Database = Depends(get_db)):
    products = ProductRepository(db)
    orders = OrderRepository(db)

    merged = consolidate_quantities((i.product_id, i.quantity) for i in body.items)

    items = []
    for pid, qty in merged.items():
        oid = parse_object_id(pid)
        if oid is None:
            raise HTTPException(422, f"Invalid product id: {pid}")
        product = products.get_by_id(oid)
        if product is None:
            raise HTTPException(422, f"Product not found: {pid}")
        if not can_order(product["stock_quantity"], qty):
            raise HTTPException(
                422,
                f"{product['name']} has {product['stock_quantity']} in stock; {qty} requested",
            )
        items.append({"product_id": oid, "quantity": qty})

    # Invalid orders never reach this line, so they are never queued.
    order_id = orders.create_pending(items)

    try:
        publish_order_created(str(order_id), str(uuid.uuid4()))
    except Exception:
        # Record the failure and never report success for work that wasn't queued (architecture, step 4).
        orders.mark_failed(order_id, "ENQUEUE_FAILED", "The order could not be queued. Please try again.")
        raise HTTPException(503, "The order could not be queued")

    return {"order_id": str(order_id), "status": "pending"}

@router.get("")
def list_orders(db: Database = Depends(get_db)):
    return OrderRepository(db).list_recent()

@router.get("/{order_id}")
def get_order(order_id: str, db: Database = Depends(get_db)):
    oid = parse_object_id(order_id)
    if oid is None:
        raise HTTPException(422, "Invalid order id")
    order = OrderRepository(db).get(oid)
    if order is None:
        raise HTTPException(404, "Order not found")
    return order

@router.delete("/{order_id}", status_code=204)
def delete_order(order_id: str, db: Database = Depends(get_db)):
    oid = parse_object_id(order_id)
    if oid is None:
        raise HTTPException(422, "Invalid order id")
    repo = OrderRepository(db)
    order = repo.get(oid)
    if order is None:
        raise HTTPException(404, "Order not found")
    # Open orders are still in the queue; deleting them would break processing guarantees.
    if order["status"] in ("pending", "processing"):
        raise HTTPException(409, "Order is still being processed and can't be deleted")
    repo.delete(oid)
    return Response(status_code=204)