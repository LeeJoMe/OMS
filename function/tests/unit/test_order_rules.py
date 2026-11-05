from bson import ObjectId
from order_rules import find_stock_problem, needs_alert

def test_enough_stock_has_no_problem():
    pid = ObjectId()
    products = {pid: {"name": "Mug", "stock_quantity": 5}}
    assert find_stock_problem([{"product_id": pid, "quantity": 3}], products) is None

def test_exact_stock_is_enough():                       # boundary: quantity equal to stock
    pid = ObjectId()
    products = {pid: {"name": "Mug", "stock_quantity": 5}}
    assert find_stock_problem([{"product_id": pid, "quantity": 5}], products) is None

def test_missing_product_is_reported():
    pid = ObjectId()
    problem = find_stock_problem([{"product_id": pid, "quantity": 1}], {})
    assert problem.code == "PRODUCT_NOT_FOUND"

def test_short_stock_is_reported_with_product_name():
    pid = ObjectId()
    products = {pid: {"name": "Vase", "stock_quantity": 1}}
    problem = find_stock_problem([{"product_id": pid, "quantity": 2}], products)
    assert problem.code == "INSUFFICIENT_STOCK" and "Vase" in problem.message

def test_first_problem_wins_and_no_partial_check_is_reported():
    ok, short = ObjectId(), ObjectId()
    products = {ok: {"name": "Mug", "stock_quantity": 9},
                short: {"name": "Vase", "stock_quantity": 0}}
    items = [{"product_id": ok, "quantity": 1}, {"product_id": short, "quantity": 1}]
    assert find_stock_problem(items, products).code == "INSUFFICIENT_STOCK"

def test_alert_below_threshold():
    assert needs_alert(2, 3) is True

def test_no_alert_at_threshold():
    assert needs_alert(3, 3) is False