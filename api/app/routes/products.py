from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from pymongo.database import Database
from app.db import get_db
from app.ids import parse_object_id
from app.repositories.order_repository import OrderRepository
from app.repositories.product_repository import ProductRepository

router = APIRouter(prefix="/products", tags=["products"])

class ProductIn(BaseModel):
    name: str = Field(min_length=1)
    stock_quantity: int = Field(ge=0)        # non-negative whole number (FR-02)
    low_stock_threshold: int = Field(ge=0)

@router.get("")
def list_products(db: Database = Depends(get_db)):
    return ProductRepository(db).list()

@router.post("", status_code=201)
def create_product(body: ProductIn, db: Database = Depends(get_db)):
    return ProductRepository(db).create(**body.model_dump())

@router.put("/{product_id}")
def update_product(product_id: str, body: ProductIn, db: Database = Depends(get_db)):
    oid = parse_object_id(product_id)
    if oid is None:
        raise HTTPException(422, "Invalid product id")
    updated = ProductRepository(db).update(oid, **body.model_dump())
    if updated is None:
        raise HTTPException(404, "Product not found")
    return updated

@router.delete("/{product_id}", status_code=204)
def delete_product(product_id: str, db: Database = Depends(get_db)):
    oid = parse_object_id(product_id)
    if oid is None:
        raise HTTPException(422, "Invalid product id")
    # Historical orders keep their references, but an open order must finish first (data model, section 3).
    if OrderRepository(db).has_open_orders_for(oid):
        raise HTTPException(409, "Product is used by a pending or processing order")
    if not ProductRepository(db).delete(oid):
        raise HTTPException(404, "Product not found")
    return Response(status_code=204)