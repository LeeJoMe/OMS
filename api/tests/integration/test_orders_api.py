import pytest
from bson import ObjectId

@pytest.fixture
def product_id(make_product):
    return str(make_product(stock=5, threshold=2))

def test_valid_order_is_pending_queued_and_stock_unchanged(client, mongo_db, product_id, queued):  # FR-03, FR-04
    r = client.post("/api/orders", json={"items": [{"product_id": product_id, "quantity": 2}]})
    assert r.status_code == 202
    body = r.json()
    assert body["status"] == "pending"
    assert mongo_db.orders.find_one({"_id": ObjectId(body["order_id"])})["status"] == "pending"
    assert len(queued) == 1 and queued[0][0] == body["order_id"]
    assert mongo_db.products.find_one({"_id": ObjectId(product_id)})["stock_quantity"] == 5

def test_repeated_products_merged_into_one_line(client, mongo_db, product_id, queued):
    client.post("/api/orders", json={"items": [
        {"product_id": product_id, "quantity": 2},
        {"product_id": product_id, "quantity": 3},
    ]})
    order = mongo_db.orders.find_one({})
    assert len(order["items"]) == 1 and order["items"][0]["quantity"] == 5

@pytest.mark.parametrize("quantity", [0, -1])
def test_non_positive_quantity_rejected_and_not_queued(client, mongo_db, product_id, queued, quantity):  # FR-03
    r = client.post("/api/orders", json={"items": [{"product_id": product_id, "quantity": quantity}]})
    assert r.status_code == 422
    assert queued == [] and mongo_db.orders.count_documents({}) == 0

def test_empty_items_rejected(client, mongo_db, queued):
    r = client.post("/api/orders", json={"items": []})
    assert r.status_code == 422
    assert queued == [] and mongo_db.orders.count_documents({}) == 0

def test_unknown_product_rejected_and_not_queued(client, mongo_db, queued):
    r = client.post("/api/orders", json={"items": [{"product_id": str(ObjectId()), "quantity": 1}]})
    assert r.status_code == 422
    assert queued == [] and mongo_db.orders.count_documents({}) == 0

def test_invalid_product_id_format_rejected(client, queued):
    r = client.post("/api/orders", json={"items": [{"product_id": "not-an-id", "quantity": 1}]})
    assert r.status_code == 422
    assert queued == []

def test_enqueue_failure_returns_503_and_marks_failed(client, mongo_db, product_id, monkeypatch):  # FR-10
    def broken_queue(order_id, event_id):
        raise RuntimeError("queue is down")
    monkeypatch.setattr("app.routes.orders.publish_order_created", broken_queue)
    r = client.post("/api/orders", json={"items": [{"product_id": product_id, "quantity": 1}]})
    assert r.status_code == 503
    order = mongo_db.orders.find_one({})
    assert order["status"] == "failed" and order["failure"]["code"] == "ENQUEUE_FAILED"

def test_get_order_returns_status(client, product_id, queued):
    created = client.post("/api/orders", json={"items": [{"product_id": product_id, "quantity": 1}]}).json()
    r = client.get(f"/api/orders/{created['order_id']}")
    assert r.status_code == 200 and r.json()["status"] == "pending"

def test_get_unknown_order_returns_404(client):
    assert client.get(f"/api/orders/{ObjectId()}").status_code == 404

def test_get_invalid_order_id_returns_422(client):
    assert client.get("/api/orders/not-an-id").status_code == 422

def test_list_orders_returns_created_orders(client, product_id, queued):
    client.post("/api/orders", json={"items": [{"product_id": product_id, "quantity": 1}]})
    assert len(client.get("/api/orders").json()) == 1

def test_order_for_out_of_stock_product_is_rejected(client, mongo_db, make_product, queued):
    pid = make_product(stock=0, threshold=1)
    r = client.post("/api/orders", json={"items": [{"product_id": str(pid), "quantity": 1}]})
    assert r.status_code == 422
    assert "0 in stock" in r.json()["detail"]
    assert queued == [] and mongo_db.orders.count_documents({}) == 0

def test_order_larger_than_stock_is_rejected(client, mongo_db, make_product, queued):
    pid = make_product(stock=2, threshold=1)
    r = client.post("/api/orders", json={"items": [{"product_id": str(pid), "quantity": 3}]})
    assert r.status_code == 422
    assert queued == [] and mongo_db.orders.count_documents({}) == 0

def test_order_equal_to_stock_is_accepted(client, make_product, queued):
    pid = make_product(stock=2, threshold=1)
    r = client.post("/api/orders", json={"items": [{"product_id": str(pid), "quantity": 2}]})
    assert r.status_code == 202