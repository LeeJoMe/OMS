from app.db import get_client

def test_can_reach_mongodb():
    assert get_client().admin.command("ping")["ok"] == 1.0