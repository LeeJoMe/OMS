from unittest.mock import Mock, call
from uuid import UUID

import pytest
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import HTTPException
from pydantic import ValidationError

from app.routes import orders


PRODUCT_ID = "507f1f77bcf86cd799439011"
OTHER_PRODUCT_ID = "507f1f77bcf86cd799439012"
ORDER_ID = "507f1f77bcf86cd799439013"


def test_order_models_validate_items_and_quantities():
    with pytest.raises(ValidationError):
        orders.OrderIn(items=[])

    with pytest.raises(ValidationError):
        orders.OrderItemIn(product_id=PRODUCT_ID, quantity=0)


def test_create_order_merges_duplicate_items_and_publishes(monkeypatch):
    products = Mock()
    products.exists.return_value = True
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

    expected_items = [
        {"product_id": ObjectId(PRODUCT_ID), "quantity": 5},
        {"product_id": ObjectId(OTHER_PRODUCT_ID), "quantity": 1},
    ]
    assert result == {"order_id": "order-123", "status": "pending"}
    assert products.exists.call_args_list == [
        call(ObjectId(PRODUCT_ID)),
        call(ObjectId(OTHER_PRODUCT_ID)),
    ]
    repository.create_pending.assert_called_once_with(expected_items)

    order_id, event_id = publish.call_args.args
    assert order_id == "order-123"
    UUID(event_id)  # Verifies the event ID is a valid UUID.


def test_create_order_rejects_invalid_product_id(monkeypatch):
    products = Mock()
    repository = Mock()
    monkeypatch.setattr(orders, "ProductRepository", lambda db: products)
    monkeypatch.setattr(orders, "OrderRepository", lambda db: repository)
    monkeypatch.setattr(orders, "publish_order_created", Mock())

    with pytest.raises(HTTPException) as exc_info:
        orders.create_order(
            orders.OrderIn(
                items=[orders.OrderItemIn(product_id="invalid", quantity=1)]
            ),
            db=Mock(),
        )

    assert exc_info.value.status_code == 422
    assert exc_info.value.detail == "Invalid product id: invalid"
    products.exists.assert_not_called()
    repository.create_pending.assert_not_called()


def test_create_order_rejects_missing_product(monkeypatch):
    products = Mock()
    products.exists.return_value = False
    repository = Mock()
    monkeypatch.setattr(orders, "ProductRepository", lambda db: products)
    monkeypatch.setattr(orders, "OrderRepository", lambda db: repository)
    monkeypatch.setattr(orders, "publish_order_created", Mock())

    with pytest.raises(HTTPException) as exc_info:
        orders.create_order(
            orders.OrderIn(
                items=[orders.OrderItemIn(product_id=PRODUCT_ID, quantity=1)]
            ),
            db=Mock(),
        )

    assert exc_info.value.status_code == 422
    assert exc_info.value.detail == f"Product not found: {ObjectId(PRODUCT_ID)}"
    repository.create_pending.assert_not_called()


def test_create_order_marks_order_failed_if_enqueue_fails(monkeypatch):
    products = Mock()
    products.exists.return_value = True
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
            orders.OrderIn(
                items=[orders.OrderItemIn(product_id=PRODUCT_ID, quantity=1)]
            ),
            db=Mock(),
        )

    assert exc_info.value.status_code == 503
    repository.mark_failed.assert_called_once_with(
        "order-123",
        "ENQUEUE_FAILED",
        "The order could not be queued. Please try again.",
    )


def test_get_order_returns_order(monkeypatch):
    expected = {"id": ORDER_ID, "status": "pending"}
    repository = Mock()
    repository.get.return_value = expected
    monkeypatch.setattr(orders, "OrderRepository", lambda db: repository)

    assert orders.get_order(ORDER_ID, db=Mock()) == expected
    repository.get.assert_called_once_with(ObjectId(ORDER_ID))


def test_get_order_rejects_invalid_id(monkeypatch):
    repository = Mock()
    repository.get.side_effect = InvalidId
    monkeypatch.setattr(orders, "OrderRepository", lambda db: repository)

    with pytest.raises(HTTPException) as exc_info:
        orders.get_order("invalid", db=Mock())

    assert exc_info.value.status_code == 422
    assert exc_info.value.detail == "Invalid order id"


def test_get_order_returns_not_found(monkeypatch):
    repository = Mock()
    repository.get.return_value = None
    monkeypatch.setattr(orders, "OrderRepository", lambda db: repository)

    with pytest.raises(HTTPException) as exc_info:
        orders.get_order(PRODUCT_ID, db=Mock())

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "Order not found"


def test_list_orders_returns_recent_orders(monkeypatch):
    expected = [{"id": "order-123"}, {"id": "order-456"}]
    repository = Mock()
    repository.list_recent.return_value = expected
    monkeypatch.setattr(orders, "OrderRepository", lambda db: repository)

    assert orders.list_orders(db=Mock()) == expected
    repository.list_recent.assert_called_once_with()