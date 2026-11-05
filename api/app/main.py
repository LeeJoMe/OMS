from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.routes import products, orders, alerts, dashboard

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