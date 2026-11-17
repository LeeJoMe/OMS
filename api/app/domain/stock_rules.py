def needs_low_stock_alert(stock_quantity: int, threshold: int) -> bool:
    """Alert only when stock is strictly below the threshold (FR-07)."""
    return stock_quantity < threshold

def can_order(stock_quantity: int, requested: int) -> bool:
    """A line can be ordered only if there is stock to take (FR-03, FR-05)."""
    return stock_quantity > 0 and requested <= stock_quantity