import json
from azure.storage.queue import QueueClient
from app.config import settings

def publish_order_created(order_id: str, event_id: str) -> None:
    client = QueueClient.from_connection_string(
        settings.storage_connection_string, settings.queue_name
    )
    # Plain JSON text. host.json on the Function side must match this encoding.
    client.send_message(json.dumps({"order_id": order_id, "event_id": event_id}))