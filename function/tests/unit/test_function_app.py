import json
import pytest
import function_app

def test_handle_message_sends_order_id_to_processor(monkeypatch):
    calls = []
    monkeypatch.setattr(function_app, "process_order_event", lambda oid: calls.append(oid))
    function_app.handle_message(json.dumps({"order_id": "abc", "event_id": "e1"}).encode())
    assert calls == ["abc"]

def test_handle_message_rejects_missing_order_id(monkeypatch):
    monkeypatch.setattr(function_app, "process_order_event", lambda oid: None)
    with pytest.raises(ValueError, match="order_id"):
        function_app.handle_message(json.dumps({"event_id": "e1"}).encode())

def test_handle_message_rejects_invalid_json():
    with pytest.raises(json.JSONDecodeError):
        function_app.handle_message(b"not json")