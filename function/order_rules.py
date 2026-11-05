from dataclasses import dataclass

@dataclass(frozen=True)
class StockProblem:
    code: str
    message: str

def find_stock_problem(items: list[dict], products: dict) -> StockProblem | None:
    """Check every line before any stock changes (FR-05).

    items:    [{"product_id": ObjectId, "quantity": int}, ...]
    products: {ObjectId: product document}; a missing key means the product doesn't exist.
    """
    for item in items:
        product = products.get(item["product_id"])
        if product is None:
            return StockProblem("PRODUCT_NOT_FOUND", "A product in this order no longer exists.")
        if product["stock_quantity"] < item["quantity"]:
            return StockProblem("INSUFFICIENT_STOCK", f"Not enough stock for {product['name']}.")
    return None

def needs_alert(stock_quantity: int, threshold: int) -> bool:
    """Strictly less than the threshold (FR-07)."""
    return stock_quantity < threshold