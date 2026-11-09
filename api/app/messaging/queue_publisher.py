import json
from azure.storage.queue import QueueClient
from app.config import settings

def publish_order_created(order_id: str, event_id: str) -> None:

    queue_client = QueueClient.from_connection_string(
        conn_str=settings.storage_connection_string,
        queue_name=settings.queue_name,
    )   

    # Plain JSON text. host.json on the Function side must match this encoding.
    queue_client.send_message(json.dumps({"order_id": order_id, "event_id": event_id}))