from datetime import date as _date, datetime
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
from models import Medicine, Sale, SaleItem


router = APIRouter(prefix="/api/sales", tags=["sales"])


class SaleItemCreate(BaseModel):
    medicine_id: int
    quantity: int


class SaleCreate(BaseModel):
    patient_identifier: str
    payment_method: str = "Cash"
    items: List[SaleItemCreate]


def _compute_status(quantity: int, expiry_date):
    """Replicate inventory status: 0=Out of Stock, 1-4=Low Stock, 5+=Active."""
    today = _date.today()
    if expiry_date is not None and expiry_date < today:
        return "Expired"
    if quantity == 0:
        return "Out of Stock"
    if quantity < 5:
        return "Low Stock"
    return "Active"


@router.post(
    "/",
    status_code=status.HTTP_201_CREATED,
)
def create_sale(payload: SaleCreate, db: Session = Depends(get_db)):
    """
    Creates a sale with one or more medicines, updates stock levels,
    and returns a summary that feeds the dashboard widgets.
    """
    if not payload.items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one medicine is required to create a sale.",
        )

    try:
        medicine_ids = [item.medicine_id for item in payload.items]
        medicines = (
            db.query(Medicine)
            .filter(Medicine.id.in_(medicine_ids))
            .all()
        )
        medicines_by_id = {m.id: m for m in medicines}

        if len(medicines_by_id) != len(set(medicine_ids)):
            missing_ids = {
                mid for mid in medicine_ids if mid not in medicines_by_id
            }
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"One or more medicines were not found: {sorted(missing_ids)}",
            )

        total_amount = 0.0
        total_items = 0

        # Validate stock and compute totals
        for item in payload.items:
            if item.quantity <= 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Quantity for each medicine must be at least 1.",
                )

            med = medicines_by_id[item.medicine_id]
            available_qty = med.quantity or 0
            if item.quantity > available_qty:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Not enough stock for {med.name}. "
                        f"Requested {item.quantity}, available {available_qty}."
                    ),
                )

            unit_price = med.mrp or med.cost_price or 0.0
            total_amount += float(unit_price * item.quantity)
            total_items += int(item.quantity)

        # Generate a simple sequential invoice number
        last_id = db.query(func.coalesce(func.max(Sale.id), 0)).scalar() or 0
        invoice_no = f"INV-{1000 + int(last_id) + 1}"

        sale = Sale(
            invoice_no=invoice_no,
            patient_name=payload.patient_identifier,
            items_count=total_items,
            total_amount=total_amount,
            payment_method=payload.payment_method or "Cash",
            status="Completed",
            date=datetime.utcnow(),
        )
        db.add(sale)
        db.flush()

        # Create sale items and update stock
        for item in payload.items:
            med = medicines_by_id[item.medicine_id]
            unit_price = med.mrp or med.cost_price or 0.0

            sale_item = SaleItem(
                sale_id=sale.id,
                medicine_id=med.id,
                quantity=item.quantity,
                price=unit_price,
            )
            db.add(sale_item)

            med.quantity = (med.quantity or 0) - item.quantity
            med.status = _compute_status(
                quantity=med.quantity or 0,
                expiry_date=med.expiry_date,
            )

        db.commit()
        db.refresh(sale)

        return {
            "id": sale.id,
            "invoice_no": sale.invoice_no,
            "patient_name": sale.patient_name,
            "items_count": sale.items_count,
            "total_amount": float(sale.total_amount or 0.0),
            "payment_method": sale.payment_method,
            "date": sale.date.isoformat() if isinstance(sale.date, datetime) else sale.date,
            "status": sale.status,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create sale",
        ) from exc

