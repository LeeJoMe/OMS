from unittest.mock import Mock

import pytest
from pydantic import ValidationError

from app.routes import products


def test_product_model_accepts_zero_stock_and_threshold():
    product = products.ProductIn(
        name="Keyboard",
        stock_quantity=0,
        low_stock_threshold=0,
    )

    assert product.model_dump() == {
        "name": "Keyboard",
        "stock_quantity": 0,
        "low_stock_threshold": 0,
    }


@pytest.mark.parametrize(
    "values",
    [
        {"name": "", "stock_quantity": 1, "low_stock_threshold": 1},
        {"name": "Keyboard", "stock_quantity": -1, "low_stock_threshold": 1},
        {"name": "Keyboard", "stock_quantity": 1, "low_stock_threshold": -1},
    ],
)
def test_product_model_rejects_invalid_values(values):
    with pytest.raises(ValidationError):
        products.ProductIn(**values)


def test_list_products_returns_repository_results(monkeypatch):
    expected = [{"id": "product-123", "name": "Keyboard"}]
    db = Mock()
    repository = Mock()
    repository.list.return_value = expected

    monkeypatch.setattr(products, "get_db", lambda: db)
    monkeypatch.setattr(products, "ProductRepository", lambda passed_db: repository)

    result = products.list_products()

    assert result == expected
    repository.list.assert_called_once_with()


def test_create_product_passes_fields_to_repository(monkeypatch):
    expected = {"id": "product-123", "name": "Keyboard"}
    db = Mock()
    repository = Mock()
    repository.create.return_value = expected

    monkeypatch.setattr(products, "get_db", lambda: db)
    monkeypatch.setattr(products, "ProductRepository", lambda passed_db: repository)

    body = products.ProductIn(
        name="Keyboard",
        stock_quantity=10,
        low_stock_threshold=3,
    )
    result = products.create_product(body)

    assert result == expected
    repository.create.assert_called_once_with(
        name="Keyboard",
        stock_quantity=10,
        low_stock_threshold=3,
    )