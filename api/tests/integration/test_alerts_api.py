from datetime import datetime, timezone
from bson import ObjectId

def test_alert_shows_product_name_and_resulting_quantity(client, mongo_db, make_product):  # FR-08
    pid = make_product(name="Mug")
    mongo_db.stock_alerts.insert_one({
        "product_id": pid, "order_id": ObjectId(), "resulting_stock": 1, "threshold": 3,
        "created_at": datetime.now(timezone.utc),
    })
    alerts = client.get("/api/alerts").json()
    assert len(alerts) == 1
    assert alerts[0]["product_name"] == "Mug"
    assert alerts[0]["resulting_stock"] == 1

def test_alert_for_deleted_product_still_listed(client, mongo_db):  # data model: historical references
    mongo_db.stock_alerts.insert_one({
        "product_id": ObjectId(), "order_id": ObjectId(), "resulting_stock": 0, "threshold": 1,
        "created_at": datetime.now(timezone.utc),
    })
    assert client.get("/api/alerts").json()[0]["product_name"] == "(deleted product)"

def test_no_alerts_returns_empty_list(client):
    assert client.get("/api/alerts").json() == []