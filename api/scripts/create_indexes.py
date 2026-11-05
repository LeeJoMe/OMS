"""Creates the indexes from the data model. Safe to run repeatedly.

Run locally:  python -m scripts.create_indexes
Run on Atlas: MONGODB_URI="<atlas uri>" python -m scripts.create_indexes
"""
from app.db import get_db, ensure_indexes

if __name__ == "__main__":
    db = get_db()
    ensure_indexes(db)
    print(f"Indexes ensured on database '{db.name}'")