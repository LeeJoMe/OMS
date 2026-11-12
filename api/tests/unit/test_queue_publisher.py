import json
from unittest.mock import MagicMock
from azure.core.exceptions import ResourceExistsError
from app.messaging import queue_publisher

def test_publish_sends_order_json(monkeypatch):
    fake_queue = MagicMock()
    monkeypatch.setattr(
        queue_publisher.QueueClient, "from_connection_string",
        MagicMock(return_value=fake_queue),
    )
    queue_publisher.publish_order_created("order-1", "event-1")
    assert (
        queue_publisher.QueueClient.from_connection_string.call_args.kwargs["api_version"]
        == "2025-11-05"
    )
    fake_queue.create_queue.assert_called_once_with()
    sent = fake_queue.send_message.call_args.args[0]
    assert json.loads(sent) == {"order_id": "order-1", "event_id": "event-1"}

def test_publish_uses_existing_queue(monkeypatch):
    fake_queue = MagicMock()
    fake_queue.create_queue.side_effect = ResourceExistsError("Queue already exists")
    monkeypatch.setattr(
        queue_publisher.QueueClient, "from_connection_string",
        MagicMock(return_value=fake_queue),
    )

    queue_publisher.publish_order_created("order-1", "event-1")

    fake_queue.send_message.assert_called_once()