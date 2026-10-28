from fastapi import APIRouter
from pydantic import BaseModel, Field
from app.db import get_db
from app.repositories.product_repository import ProductRepository

router = APIRouter(prefix="/products", tags=["products"])

class ProductIn(BaseModel):
    name: str = Field(min_length=1)
    stock_quantity: int = Field(ge=0)        # non-negative whole number (FR-02)
    low_stock_threshold: int = Field(ge=0)

@router.get("")
def list_products():
    return ProductRepository(get_db()).list()

@router.post("", status_code=201)
def create_product(body: ProductIn):
    return ProductRepository(get_db()).create(**body.model_dump())