import pytest
from app.domain.stock_rules import needs_low_stock_alert

@pytest.mark.parametrize("stock, threshold, expected", [
    (3, 5, True),     # below threshold: alert
    (5, 5, False),    # exactly at threshold: no alert (FR-07 boundary)
    (6, 5, False),    # above threshold
    (0, 1, True),     # sold out
    (0, 0, False),    # zero threshold never alerts
])
def test_low_stock_rule(stock, threshold, expected):
    assert needs_low_stock_alert(stock, threshold) is expected