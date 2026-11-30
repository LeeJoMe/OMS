def test_empty_dashboard(client):  # FR-09
    body = client.get("/api/dashboard").json()
    assert body == {"product_count": 0, "low_stock": [], "orders_by_status": {},
                    "recent_orders": [], "recent_alerts": []}

def test_dashboard_reflects_persisted_data(client, make_product, make_order):  # FR-09
    low = make_product(name="Low", stock=1, threshold=3)
    make_product(name="Fine", stock=10, threshold=3)
    make_order([(low, 1)], status="pending")
    body = client.get("/api/dashboard").json()
    assert body["product_count"] == 2
    assert [p["name"] for p in body["low_stock"]] == ["Low"]     # strictly below threshold
    assert body["orders_by_status"] == {"pending": 1}
    assert len(body["recent_orders"]) == 1

def test_exactly_at_threshold_is_not_low_stock(client, make_product):  # FR-07 boundary
    make_product(name="Edge", stock=3, threshold=3)
    assert client.get("/api/dashboard").json()["low_stock"] == []