import os
import statistics
import time
from datetime import datetime, timezone
from bson import ObjectId
import pytest

pytestmark = pytest.mark.skipif(os.getenv("RUN_PERF") != "1", reason="set RUN_PERF=1 to run")

def test_read_p95_under_two_seconds(client, mongo_db):  # NFR-01
    now = datetime.now(timezone.utc)
    ids = mongo_db.products.insert_many([{
        "name": f"P{i:04d}", "stock_quantity": 10, "low_stock_threshold": 2,
        "created_at": now, "updated_at": now,
    } for i in range(1000)]).inserted_ids
    mongo_db.orders.insert_many([{
        "items": [{"product_id": ids[0], "quantity": 1}], "status": "processed",
        "processing_attempts": 1, "created_at": now, "updated_at": now,
    } for _ in range(1000)])

    times = []
    for _ in range(50):
        for path in ("/api/products", "/api/dashboard"):
            start = time.perf_counter()
            r = client.get(path)
            times.append(time.perf_counter() - start)
            assert r.status_code == 200
    p95 = statistics.quantiles(times, n=20)[18]
    print(f"p95 = {p95:.3f}s")
    assert p95 < 2.0