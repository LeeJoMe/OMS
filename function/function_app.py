import json
import logging
import azure.functions as func
from order_processor import process_order_event

app = func.FunctionApp()

def handle_message(body: bytes) -> None:
    payload = json.loads(body.decode("utf-8"))
    if "order_id" not in payload:
        raise ValueError("Queue message is missing order_id")
    logging.info("Processing order %s", payload["order_id"])
    process_order_event(payload["order_id"])

@app.queue_trigger(arg_name="msg", queue_name="order-events", connection="AzureWebJobsStorage")
def process_order(msg: func.QueueMessage) -> None:
    handle_message(msg.get_body())