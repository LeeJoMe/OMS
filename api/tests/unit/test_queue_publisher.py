import json
from unittest.mock import MagicMock
from app.messaging import queue_publisher

def test_publish_sends_order_json(monkeypatch):
    fake_queue = MagicMock()
    monkeypatch.setattr(
        queue_publisher.QueueClient, "from_connection_string",
        MagicMock(return_value=fake_queue),
    )
    queue_publisher.publish_order_created("order-1", "event-1")
    sent = fake_queue.send_message.call_args.args[0]
    assert json.loads(sent) == {"order_id": "order-1", "event_id": "event-1"}