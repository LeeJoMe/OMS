def needs_low_stock_alert(stock_quantity: int, threshold: int) -> bool:
    """Alert only when stock is strictly below the threshold (FR-07)."""
    return stock_quantity < threshold