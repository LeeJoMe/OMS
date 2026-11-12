import pytest
from app.domain.stock_rules import needs_low_stock_alert
from app.domain.stock_rules import can_order


@pytest.mark.parametrize("stock, threshold, expected", [
    (3, 5, True),     # below threshold: alert
    (5, 5, False),    # exactly at threshold: no alert (FR-07 boundary)
    (6, 5, False),    # above threshold
    (0, 1, True),     # sold out
    (0, 0, False),    # zero threshold never alerts
])
def test_low_stock_rule(stock, threshold, expected):
    assert needs_low_stock_alert(stock, threshold) is expected


def test_can_order_when_quantity_fits_stock():
    assert can_order(stock_quantity=5, requested=5) is True

def test_cannot_order_zero_stock():
    assert can_order(stock_quantity=0, requested=1) is False

def test_cannot_order_more_than_stock():
    assert can_order(stock_quantity=2, requested=3) is False