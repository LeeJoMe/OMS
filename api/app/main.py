from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from app.config import settings
from app.routes import products, orders, alerts, dashboard
from app.web import mount_web

app = FastAPI(title="OMS API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(products.router)
app.include_router(orders.router)
app.include_router(alerts.router)
app.include_router(dashboard.router)


@app.get("/health")
def health():
    return {"status": "ok"}


static_dir = Path(__file__).resolve().parent.parent / "static"
index_file = static_dir / "index.html"


@app.middleware("http")
async def spa_html_fallback(request: Request, call_next):
    # Browser page refreshes send Accept: text/html; serve the SPA instead of JSON API routes.
    if (
        request.method == "GET"
        and "text/html" in request.headers.get("accept", "")
        and request.url.path not in ("/health", "/docs", "/redoc", "/openapi.json")
        and index_file.is_file()
    ):
        return FileResponse(index_file)
    return await call_next(request)


# The React build is copied to api/static during deployment. Local development has no
# static folder, so nothing is mounted and the Vite dev server on port 5173 is used instead.
mount_web(app, static_dir)