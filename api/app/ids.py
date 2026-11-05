from bson import ObjectId
from bson.errors import InvalidId

def parse_object_id(value: str | None) -> ObjectId | None:
    """Return an ObjectId, or None if the string isn't a valid ID. Routes turn None into a 422."""
    if value is None:
        return None

    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        return None