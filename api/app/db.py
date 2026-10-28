from functools import lru_cache
from pymongo import MongoClient
from pymongo.database import Database
from app.config import settings

@lru_cache
def get_client() -> MongoClient:
    # One client per process; PyMongo manages its own connection pool.
    return MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=5000)

def get_db() -> Database:
    return get_client()[settings.mongodb_db]