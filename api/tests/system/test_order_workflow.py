import sys
from pathlib import Path

import pytest


PROJECT_ROOT = Path(__file__).resolve().parents[3]
FUNCTION_ROOT = PROJECT_ROOT / "function"
sys.path.insert(0, str(FUNCTION_ROOT))

import order_processor


pytestmark = pytest.mark.system


def test_create_order_is_processed_and_reported_in_dashboard(client, mongo_db, queued, monkeypatch):
    created_product = client.post("/api/products", json={
        "name": "System Test Mug",
        "stock_quantity": 3,
        "low_stock_threshold": 2,
    })
    assert created_product.status_code == 201
    product = created_product.json()

    created_order = client.post("/api/orders", json={
        "items": [{"product_id": product["id"], "quantity": 2}],
    })
    assert created_order.status_code == 202
    order = created_order.json()
    assert order["status"] == "pending"
    assert len(queued) == 1

    monkeypatch.setattr(order_processor, "_get_db", lambda: mongo_db)
    order_processor.process_order_event(order["order_id"])

    processed_order = client.get(f"/api/orders/{order['order_id']}").json()
    assert processed_order["status"] == "processed"

    products = client.get("/api/products").json()
    assert any(
        item["id"] == product["id"] and item["stock_quantity"] == 1
        for item in products
    )

    alerts = client.get("/api/alerts").json()
    assert len(alerts) == 1
    assert alerts[0]["product_name"] == "System Test Mug"
    assert alerts[0]["resulting_stock"] == 1
    assert alerts[0]["threshold"] == 2

    dashboard = client.get("/api/dashboard").json()
    assert dashboard["product_count"] == 1
    assert dashboard["orders_by_status"]["processed"] == 1
    assert dashboard["low_stock"][0]["id"] == product["id"]
    assert dashboard["recent_orders"][0]["id"] == order["order_id"]
    assert dashboard["recent_alerts"][0]["order_id"] == order["order_id"]
