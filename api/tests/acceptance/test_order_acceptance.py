from bson import ObjectId
import pytest


pytestmark = pytest.mark.acceptance


def test_order_exceeding_available_stock_is_rejected_without_side_effects(
    client, mongo_db, queued
):
    created_product = client.post("/api/products", json={
        "name": "Acceptance Test Mug",
        "stock_quantity": 2,
        "low_stock_threshold": 1,
    })
    assert created_product.status_code == 201
    product = created_product.json()

    response = client.post("/api/orders", json={
        "items": [{"product_id": product["id"], "quantity": 3}],
    })

    assert response.status_code == 422
    assert "2 in stock; 3 requested" in response.json()["detail"]
    assert mongo_db.orders.count_documents({}) == 0
    assert queued == []
    stored_product = mongo_db.products.find_one({"_id": ObjectId(product["id"])})
    assert stored_product["stock_quantity"] == 2
