from fastapi import APIRouter, Depends
from pymongo.database import Database
from app.db import get_db
from app.repositories.alert_repository import AlertRepository

router = APIRouter(prefix="/alerts", tags=["alerts"])

@router.get("")
def list_alerts(db: Database = Depends(get_db)):
    return AlertRepository(db).list_recent()