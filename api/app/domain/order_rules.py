from collections.abc import Iterable

def consolidate_quantities(lines: Iterable[tuple[str, int]]) -> dict[str, int]:
    """Sum quantities per product so each product is checked and decremented once (data model, section 4)."""
    totals: dict[str, int] = {}
    for product_id, quantity in lines:
        totals[product_id] = totals.get(product_id, 0) + quantity
    return totals