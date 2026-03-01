from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
from models import Medicine, PurchaseOrder, Sale

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/summary", status_code=status.HTTP_200_OK)
def get_dashboard_summary(db: Session = Depends(get_db)):
    """
    Returns:
    {
      today_sales: float,
      items_sold_today: int,
      low_stock_count: int,
      purchase_order_summary: { total: int, pending: int, total_value: float }
    }
    """
    try:
        today = date.today()
        start_of_day = datetime.combine(today, datetime.min.time())
        end_of_day = datetime.combine(today, datetime.max.time())

        today_sales_total = (
            db.query(func.coalesce(func.sum(Sale.total_amount), 0.0))
            .filter(Sale.date >= start_of_day, Sale.date <= end_of_day)
            .scalar()
        )

        items_sold_today = (
            db.query(func.coalesce(func.sum(Sale.items_count), 0))
            .filter(Sale.date >= start_of_day, Sale.date <= end_of_day)
            .scalar()
        )

        # Low stock count comes from status so it always matches the UI badges.
        low_stock_count = (
            db.query(func.count(Medicine.id))
            .filter(Medicine.status == "Low Stock")
            .scalar()
        )

        total_pos = db.query(func.count(PurchaseOrder.id)).scalar()
        pending_pos = (
            db.query(func.count(PurchaseOrder.id))
            .filter(PurchaseOrder.status == "Pending")
            .scalar()
        )
        total_po_value = (
            db.query(func.coalesce(func.sum(PurchaseOrder.amount), 0.0)).scalar()
        )

        return {
            "today_sales": float(today_sales_total or 0.0),
            "items_sold_today": int(items_sold_today or 0),
            "low_stock_count": int(low_stock_count or 0),
            "purchase_order_summary": {
                "total": int(total_pos or 0),
                "pending": int(pending_pos or 0),
                "total_value": float(total_po_value or 0.0),
            },
        }
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch dashboard summary",
        ) from exc


@router.get("/recent-sales", status_code=status.HTTP_200_OK)
def get_recent_sales(db: Session = Depends(get_db)):
    """
    Returns list of recent sales with:
    invoice_no, patient_name, items_count, payment_method, date, total_amount, status
    """
    try:
        sales = (
            db.query(Sale)
            .order_by(Sale.date.desc())
            .limit(10)
            .all()
        )

        return [
            {
                "invoice_no": sale.invoice_no,
                "patient_name": sale.patient_name,
                "items_count": sale.items_count,
                "payment_method": sale.payment_method,
                "date": sale.date.isoformat() if isinstance(sale.date, datetime) else sale.date,
                "total_amount": sale.total_amount,
                "status": sale.status,
            }
            for sale in sales
        ]
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch recent sales",
        ) from exc


@router.get("/low-stock", status_code=status.HTTP_200_OK)
def get_low_stock_medicines(db: Session = Depends(get_db)):
    """
    Returns list of medicines currently marked as Low Stock.
    """
    try:
        medicines = db.query(Medicine).filter(Medicine.status == "Low Stock").all()

        return [
            {
                "id": med.id,
                "name": med.name,
                "quantity": med.quantity,
                "status": med.status,
            }
            for med in medicines
        ]
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch low stock medicines",
        ) from exc

