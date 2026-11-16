from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.web import mount_web


def make_build(folder):
    (folder / "index.html").write_text("<html>OMS app</html>")
    (folder / "assets").mkdir()
    (folder / "assets" / "app.js").write_text("console.log('oms')")
    return folder


def test_missing_build_is_not_mounted(tmp_path):
    app = FastAPI()
    assert mount_web(app, tmp_path / "missing") is False


def test_client_route_serves_index_html(tmp_path):
    app = FastAPI()
    mount_web(app, make_build(tmp_path))
    r = TestClient(app).get("/orders")
    assert r.status_code == 200
    assert "OMS app" in r.text


def test_static_asset_is_served(tmp_path):
    app = FastAPI()
    mount_web(app, make_build(tmp_path))
    r = TestClient(app).get("/assets/app.js")
    assert r.status_code == 200
    assert "console.log" in r.text


def test_api_routes_take_precedence_over_the_web_build(tmp_path):
    app = FastAPI()

    @app.get("/products")
    def products():
        return []

    mount_web(app, make_build(tmp_path))
    r = TestClient(app).get("/products")
    assert r.json() == []