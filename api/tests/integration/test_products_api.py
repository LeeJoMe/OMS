from bson import ObjectId
import pytest

def test_create_returns_201_and_persists(client, mongo_db):  # FR-01
    r = client.post("/api/products", json={"name": "Canvas tote", "stock_quantity": 18, "low_stock_threshold": 5})
    assert r.status_code == 201
    assert r.json()["name"] == "Canvas tote"
    assert "id" in r.json()
    assert mongo_db.products.count_documents({}) == 1

@pytest.mark.parametrize("payload", [
    {"name": "", "stock_quantity": 1, "low_stock_threshold": 1},        # empty name
    {"stock_quantity": 1, "low_stock_threshold": 1},                    # missing name
    {"name": "x", "stock_quantity": -1, "low_stock_threshold": 1},      # negative stock
    {"name": "x", "stock_quantity": 1, "low_stock_threshold": -2},      # negative threshold
    {"name": "x", "stock_quantity": 1.5, "low_stock_threshold": 1},     # not whole
    {"name": "x", "stock_quantity": "lots", "low_stock_threshold": 1}, # not a number
])
def test_invalid_product_rejected_and_not_stored(client, mongo_db, payload):  # FR-02, NFR-03
    r = client.post("/api/products", json=payload)
    assert r.status_code == 422
    assert mongo_db.products.count_documents({}) == 0

def test_list_sorted_by_name(client):
    client.post("/api/products", json={"name": "Mug", "stock_quantity": 1, "low_stock_threshold": 0})
    client.post("/api/products", json={"name": "Bag", "stock_quantity": 1, "low_stock_threshold": 0})
    names = [p["name"] for p in client.get("/api/products").json()]
    assert names == ["Bag", "Mug"]

def test_list_empty(client):
    assert client.get("/api/products").json() == []

def test_update_changes_fields(client, make_product):  # FR-01
    pid = make_product(name="Mug", stock=5, threshold=2)
    r = client.put(f"/api/products/{pid}", json={"name": "Big mug", "stock_quantity": 9, "low_stock_threshold": 3})
    assert r.status_code == 200
    assert r.json()["name"] == "Big mug" and r.json()["stock_quantity"] == 9

def test_update_rejects_invalid_values_and_keeps_data(client, mongo_db, make_product):  # FR-02, NFR-03
    pid = make_product(name="Mug", stock=5, threshold=2)
    r = client.put(f"/api/products/{pid}", json={"name": "Mug", "stock_quantity": -1, "low_stock_threshold": 2})
    assert r.status_code == 422
    assert mongo_db.products.find_one({"_id": pid})["stock_quantity"] == 5

def test_update_unknown_product_returns_404(client):
    r = client.put(f"/api/products/{ObjectId()}", json={"name": "x", "stock_quantity": 1, "low_stock_threshold": 1})
    assert r.status_code == 404

def test_delete_removes_product(client, mongo_db, make_product):  # FR-01
    pid = make_product()
    assert client.delete(f"/api/products/{pid}").status_code == 204
    assert mongo_db.products.count_documents({}) == 0

def test_delete_blocked_while_order_is_pending(client, mongo_db, make_product, make_order):  # FR-01
    pid = make_product()
    make_order([(pid, 1)], status="pending")
    assert client.delete(f"/api/products/{pid}").status_code == 409
    assert mongo_db.products.count_documents({}) == 1

def test_delete_allowed_when_only_processed_orders_reference_it(client, make_product, make_order):
    pid = make_product()
    make_order([(pid, 1)], status="processed")
    assert client.delete(f"/api/products/{pid}").status_code == 204

def test_delete_unknown_product_returns_404(client):
    assert client.delete(f"/api/products/{ObjectId()}").status_code == 404