from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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
app.include_router(products.router, prefix="/api")
app.include_router(orders.router, prefix="/api")
app.include_router(alerts.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")


@app.get("/health")
def health():
    return {"status": "ok"}


# The React build is copied to api/static during deployment. Local development has no
# static folder, so nothing is mounted and the Vite dev server on port 5173 is used instead.
mount_web(app, Path(__file__).resolve().parent.parent / "static")