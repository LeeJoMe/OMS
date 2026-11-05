from bson import ObjectId
from app.ids import parse_object_id

def test_valid_hex_string_is_parsed():
    oid = ObjectId()
    assert parse_object_id(str(oid)) == oid

def test_invalid_string_returns_none():
    assert parse_object_id("not-an-id") is None

def test_none_returns_none():
    assert parse_object_id(None) is None