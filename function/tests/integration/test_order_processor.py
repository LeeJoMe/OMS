import logging
from datetime import datetime, timedelta, timezone
import pytest
from bson import ObjectId
import order_processor
from order_processor import OrderBusy, process_order_event

@pytest.fixture(autouse=True)
def use_test_db(mongo_db, monkeypatch):
    monkeypatch.setattr(order_processor, "_get_db", lambda: mongo_db)

@pytest.fixture
def make_product(mongo_db):
    def _make(name="Mug", stock=10, threshold=2):
        now = datetime.now(timezone.utc)
        return mongo_db.products.insert_one({
            "name": name, "stock_quantity": stock, "low_stock_threshold": threshold,
            "created_at": now, "updated_at": now,
        }).inserted_id
    return _make

@pytest.fixture
def make_order(mongo_db):
    def _make(items, status="pending", started_at=None):
        now = datetime.now(timezone.utc)
        doc = {
            "items": [{"product_id": pid, "quantity": qty} for pid, qty in items],
            "status": status, "processing_attempts": 0,
            "created_at": now, "updated_at": now,
        }
        if started_at:
            doc["processing_started_at"] = started_at
        return mongo_db.orders.insert_one(doc).inserted_id
    return _make

def stock_of(db, pid):
    return db.products.find_one({"_id": pid})["stock_quantity"]

def test_successful_order_decrements_stock_and_marks_processed(mongo_db, make_product, make_order):  # FR-05
    pid = make_product(stock=10)
    oid = make_order([(pid, 3)])
    process_order_event(str(oid))
    assert stock_of(mongo_db, pid) == 7
    assert mongo_db.orders.find_one({"_id": oid})["status"] == "processed"

def test_stock_below_threshold_creates_alert(mongo_db, make_product, make_order):  # FR-07
    pid = make_product(stock=5, threshold=4)
    oid = make_order([(pid, 3)])                      # 5 -> 2, below 4
    process_order_event(str(oid))
    alert = mongo_db.stock_alerts.find_one({"order_id": oid})
    assert alert["resulting_stock"] == 2 and alert["threshold"] == 4

def test_stock_exactly_at_threshold_creates_no_alert(mongo_db, make_product, make_order):  # FR-07
    pid = make_product(stock=5, threshold=3)
    oid = make_order([(pid, 2)])                      # 5 -> 3, equal to threshold
    process_order_event(str(oid))
    assert mongo_db.stock_alerts.count_documents({}) == 0

def test_insufficient_stock_fails_without_partial_decrement(mongo_db, make_product, make_order):  # FR-05, NFR-03
    plenty = make_product(name="Mug", stock=10)
    scarce = make_product(name="Vase", stock=1)
    oid = make_order([(plenty, 2), (scarce, 5)])
    process_order_event(str(oid))
    assert stock_of(mongo_db, plenty) == 10
    assert stock_of(mongo_db, scarce) == 1
    order = mongo_db.orders.find_one({"_id": oid})
    assert order["status"] == "failed" and order["failure"]["code"] == "INSUFFICIENT_STOCK"
    assert mongo_db.stock_alerts.count_documents({}) == 0

def test_missing_product_fails_without_changes(mongo_db, make_product, make_order):  # FR-05
    real = make_product(stock=10)
    oid = make_order([(real, 1), (ObjectId(), 1)])
    process_order_event(str(oid))
    assert stock_of(mongo_db, real) == 10
    assert mongo_db.orders.find_one({"_id": oid})["failure"]["code"] == "PRODUCT_NOT_FOUND"

def test_duplicate_delivery_applies_stock_once(mongo_db, make_product, make_order):  # FR-06
    pid = make_product(stock=10)
    oid = make_order([(pid, 3)])
    process_order_event(str(oid))
    process_order_event(str(oid))                     # the queue redelivers
    assert stock_of(mongo_db, pid) == 7

def test_processed_or_failed_order_is_skipped(mongo_db, make_product, make_order):  # FR-06
    pid = make_product(stock=10)
    done = make_order([(pid, 3)], status="processed")
    failed = make_order([(pid, 3)], status="failed")
    process_order_event(str(done))
    process_order_event(str(failed))
    assert stock_of(mongo_db, pid) == 10

def test_stale_claim_is_reclaimed(mongo_db, make_product, make_order):  # NFR-04
    pid = make_product(stock=10)
    old = datetime.now(timezone.utc) - timedelta(hours=1)
    oid = make_order([(pid, 3)], status="processing", started_at=old)
    process_order_event(str(oid))
    assert stock_of(mongo_db, pid) == 7
    assert mongo_db.orders.find_one({"_id": oid})["status"] == "processed"

def test_fresh_claim_raises_busy_so_queue_retries(mongo_db, make_product, make_order):  # NFR-04
    pid = make_product(stock=10)
    oid = make_order([(pid, 3)], status="processing", started_at=datetime.now(timezone.utc))
    with pytest.raises(OrderBusy):
        process_order_event(str(oid))
    assert stock_of(mongo_db, pid) == 10

def test_shorter_lease_reclaims_sooner(mongo_db, make_product, make_order, monkeypatch):  # NFR-04, config
    monkeypatch.setenv("PROCESSING_LEASE_MINUTES", "1")
    pid = make_product(stock=10)
    two_min_ago = datetime.now(timezone.utc) - timedelta(minutes=2)
    oid = make_order([(pid, 3)], status="processing", started_at=two_min_ago)
    process_order_event(str(oid))
    assert stock_of(mongo_db, pid) == 7

def test_transient_error_leaves_order_for_retry(mongo_db, make_product, make_order, monkeypatch):  # NFR-04
    pid = make_product(stock=10)
    oid = make_order([(pid, 3)])
    def dropped_connection(*args, **kwargs):
        raise ConnectionError("database connection dropped")
    monkeypatch.setattr(order_processor, "_apply_order", dropped_connection)
    with pytest.raises(ConnectionError):
        process_order_event(str(oid))
    assert mongo_db.orders.find_one({"_id": oid})["status"] == "processing"
    assert stock_of(mongo_db, pid) == 10

def test_missing_order_is_dropped_without_error(mongo_db):
    process_order_event(str(ObjectId()))              # must not raise

def test_failure_is_logged_with_order_id_and_code(mongo_db, make_product, make_order, caplog):  # NFR-09
    caplog.set_level(logging.WARNING)
    pid = make_product(stock=1)
    oid = make_order([(pid, 5)])
    process_order_event(str(oid))
    assert str(oid) in caplog.text and "INSUFFICIENT_STOCK" in caplog.text