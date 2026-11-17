from unittest.mock import Mock
import pytest
from bson import ObjectId
from fastapi import HTTPException
from app.routes import orders

PRODUCT_ID = str(ObjectId())
OTHER_PRODUCT_ID = str(ObjectId())

def product_doc(stock=10, name="Mug"):
    return {"_id": ObjectId(PRODUCT_ID), "name": name, "stock_quantity": stock, "low_stock_threshold": 2}

def make_products(get_by_id_result):
    products = Mock()
    products.get_by_id.return_value = get_by_id_result
    return products

def test_create_order_merges_duplicate_items_and_publishes(monkeypatch):
    products = Mock()
    products.get_by_id.side_effect = lambda oid: {
        "stock_quantity": 10, "name": "Mug",
    }
    repository = Mock()
    repository.create_pending.return_value = "order-123"
    publish = Mock()

    monkeypatch.setattr(orders, "ProductRepository", lambda db: products)
    monkeypatch.setattr(orders, "OrderRepository", lambda db: repository)
    monkeypatch.setattr(orders, "publish_order_created", publish)

    result = orders.create_order(
        orders.OrderIn(
            items=[
                orders.OrderItemIn(product_id=PRODUCT_ID, quantity=2),
                orders.OrderItemIn(product_id=OTHER_PRODUCT_ID, quantity=1),
                orders.OrderItemIn(product_id=PRODUCT_ID, quantity=3),
            ]
        ),
        db=Mock(),
    )

    assert result == {"order_id": "order-123", "status": "pending"}
    created_items = repository.create_pending.call_args.args[0]
    quantities = {str(item["product_id"]): item["quantity"] for item in created_items}
    assert quantities == {PRODUCT_ID: 5, OTHER_PRODUCT_ID: 1}
    assert publish.call_count == 1

def test_create_order_rejects_missing_product(monkeypatch):
    products = make_products(None)
    repository = Mock()
    monkeypatch.setattr(orders, "ProductRepository", lambda db: products)
    monkeypatch.setattr(orders, "OrderRepository", lambda db: repository)
    monkeypatch.setattr(orders, "publish_order_created", Mock())

    with pytest.raises(HTTPException) as exc_info:
        orders.create_order(
            orders.OrderIn(items=[orders.OrderItemIn(product_id=PRODUCT_ID, quantity=1)]),
            db=Mock(),
        )

    assert exc_info.value.status_code == 422
    repository.create_pending.assert_not_called()

def test_create_order_rejects_quantity_above_stock(monkeypatch):
    products = make_products(product_doc(stock=2))
    repository = Mock()
    publish = Mock()
    monkeypatch.setattr(orders, "ProductRepository", lambda db: products)
    monkeypatch.setattr(orders, "OrderRepository", lambda db: repository)
    monkeypatch.setattr(orders, "publish_order_created", publish)

    with pytest.raises(HTTPException) as exc_info:
        orders.create_order(
            orders.OrderIn(items=[orders.OrderItemIn(product_id=PRODUCT_ID, quantity=3)]),
            db=Mock(),
        )

    assert exc_info.value.status_code == 422
    repository.create_pending.assert_not_called()
    publish.assert_not_called()

def test_create_order_marks_order_failed_if_enqueue_fails(monkeypatch):
    products = make_products(product_doc(stock=10))
    repository = Mock()
    repository.create_pending.return_value = "order-123"

    monkeypatch.setattr(orders, "ProductRepository", lambda db: products)
    monkeypatch.setattr(orders, "OrderRepository", lambda db: repository)
    monkeypatch.setattr(
        orders,
        "publish_order_created",
        Mock(side_effect=RuntimeError("queue unavailable")),
    )

    with pytest.raises(HTTPException) as exc_info:
        orders.create_order(
            orders.OrderIn(items=[orders.OrderItemIn(product_id=PRODUCT_ID, quantity=1)]),
            db=Mock(),
        )

    assert exc_info.value.status_code == 503
    repository.mark_failed.assert_called_once()
    assert repository.mark_failed.call_args.args[1] == "ENQUEUE_FAILED"