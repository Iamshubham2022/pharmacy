from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from database import SessionLocal, get_db
from models import Medicine, PurchaseOrder, Sale
from routes.dashboard import router as dashboard_router
from routes.inventory import router as inventory_router
from routes.sales import router as sales_router
from seed import init_db, recompute_all_medicine_status, seed_data

app = FastAPI(title="Pharmacy CRM API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:5174"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(dashboard_router)
app.include_router(inventory_router)
app.include_router(sales_router)

@app.on_event("startup")
def on_startup() -> None:
    init_db()
    with SessionLocal() as db:
        seed_data(db)
        recompute_all_medicine_status(db)


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.get("/medicines")
def list_medicines(db: Session = Depends(get_db)):
    return db.query(Medicine).all()


@app.get("/sales")
def list_sales(db: Session = Depends(get_db)):
    return db.query(Sale).all()


@app.get("/purchase-orders")
def list_purchase_orders(db: Session = Depends(get_db)):
    return db.query(PurchaseOrder).all()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)

