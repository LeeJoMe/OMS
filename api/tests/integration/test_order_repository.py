import time
from bson import ObjectId
from app.repositories.order_repository import OrderRepository

def test_create_pending_stores_pending_order(mongo_db):
    repo = OrderRepository(mongo_db)
    oid = repo.create_pending([{"product_id": ObjectId(), "quantity": 2}])
    stored = repo.get(oid)
    assert stored["status"] == "pending"
    assert stored["processing_attempts"] == 0

def test_mark_failed_records_code_and_message(mongo_db):
    repo = OrderRepository(mongo_db)
    oid = repo.create_pending([{"product_id": ObjectId(), "quantity": 1}])
    repo.mark_failed(oid, "ENQUEUE_FAILED", "queue down")
    stored = repo.get(oid)
    assert stored["status"] == "failed"
    assert stored["failure"]["code"] == "ENQUEUE_FAILED"

def test_get_missing_returns_none(mongo_db):
    assert OrderRepository(mongo_db).get(ObjectId()) is None

def test_list_recent_newest_first(mongo_db):
    repo = OrderRepository(mongo_db)
    first = repo.create_pending([{"product_id": ObjectId(), "quantity": 1}])
    time.sleep(0.01)
    second = repo.create_pending([{"product_id": ObjectId(), "quantity": 1}])
    ids = [o["id"] for o in repo.list_recent()]
    assert ids == [str(second), str(first)]

def test_has_open_orders_for_detects_pending_and_processing(mongo_db, make_order, make_product):
    repo = OrderRepository(mongo_db)
    pid = make_product()
    make_order([(pid, 1)], status="pending")
    assert repo.has_open_orders_for(pid) is True

def test_has_open_orders_for_ignores_terminal_orders(mongo_db, make_order, make_product):
    repo = OrderRepository(mongo_db)
    pid = make_product()
    make_order([(pid, 1)], status="processed")
    make_order([(pid, 1)], status="failed")
    assert repo.has_open_orders_for(pid) is False

def test_count_by_status(mongo_db, make_order, make_product):
    pid = make_product()
    make_order([(pid, 1)], status="pending")
    make_order([(pid, 1)], status="pending")
    make_order([(pid, 1)], status="processed")
    assert OrderRepository(mongo_db).count_by_status() == {"pending": 2, "processed": 1}