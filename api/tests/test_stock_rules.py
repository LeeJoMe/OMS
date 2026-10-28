from app.domain.stock_rules import needs_low_stock_alert

def test_below_threshold_alerts():
    assert needs_low_stock_alert(stock_quantity=3, threshold=5) is True

def test_exactly_at_threshold_does_not_alert():
    assert needs_low_stock_alert(stock_quantity=5, threshold=5) is False