from bson import ObjectId
from app.repositories.order_repository import OrderRepository

def test_order_to_dict_converts_ids_to_strings():
    order_id, product_id = ObjectId(), ObjectId()
    doc = {"_id": order_id, "items": [{"product_id": product_id, "quantity": 2}], "status": "pending"}
    out = OrderRepository._to_dict(doc)
    assert out["id"] == str(order_id)
    assert out["items"][0]["product_id"] == str(product_id)
    assert "_id" not in out