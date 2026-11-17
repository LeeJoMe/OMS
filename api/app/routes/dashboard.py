from fastapi import APIRouter, Depends
from pymongo.database import Database
from app.db import get_db
from app.repositories.alert_repository import AlertRepository
from app.repositories.order_repository import OrderRepository
from app.repositories.product_repository import ProductRepository

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

@router.get("")
def dashboard(db: Database = Depends(get_db)):
    """Every value comes from persisted data, never hard-coded (FR-09)."""
    return {
        "product_count": ProductRepository(db).count(),
        "low_stock": ProductRepository(db).low_stock(),
        "orders_by_status": OrderRepository(db).count_by_status(),
        "recent_orders": OrderRepository(db).list_recent(limit=5),
        "recent_alerts": AlertRepository(db).list_recent(limit=5),
    }