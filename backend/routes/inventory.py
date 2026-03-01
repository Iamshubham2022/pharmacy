from datetime import date, datetime
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session

from database import get_db
from models import Medicine

router = APIRouter(prefix="/api/inventory", tags=["inventory"])


class MedicineBase(BaseModel):
    name: str
    generic_name: Optional[str] = None
    category: Optional[str] = None
    batch_no: Optional[str] = None
    expiry_date: Optional[date] = None
    quantity: int
    cost_price: Optional[float] = None
    mrp: Optional[float] = None
    supplier: Optional[str] = None


class MedicineCreate(MedicineBase):
    pass


class MedicineUpdate(BaseModel):
    name: Optional[str] = None
    generic_name: Optional[str] = None
    category: Optional[str] = None
    batch_no: Optional[str] = None
    expiry_date: Optional[date] = None
    quantity: Optional[int] = None
    cost_price: Optional[float] = None
    mrp: Optional[float] = None
    supplier: Optional[str] = None


class MedicineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    generic_name: Optional[str] = None
    category: Optional[str] = None
    batch_no: Optional[str] = None
    expiry_date: Optional[date] = None
    quantity: int
    cost_price: Optional[float] = None
    mrp: Optional[float] = None
    supplier: Optional[str] = None
    status: Optional[str] = None
    created_at: Optional[datetime] = None


class InventorySummary(BaseModel):
    total_items: int
    active_stock: int
    low_stock: int
    total_value: float


class MarkStatusBody(BaseModel):
    status: Literal["Expired", "Out of Stock"]


def _compute_status(quantity: int, expiry_date: Optional[date]) -> str:
    """Status logic: 0=Out of Stock, 1-4=Low Stock, 5+=Active (unless expired)."""
    today = date.today()
    if expiry_date is not None and expiry_date < today:
        return "Expired"
    if quantity == 0:
        return "Out of Stock"
    if quantity < 5:
        return "Low Stock"
    return "Active"


@router.get("/", response_model=List[MedicineOut], status_code=status.HTTP_200_OK)
def list_inventory(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    category: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    try:
        query = db.query(Medicine)

        if search:
            pattern = f"%{search}%"
            query = query.filter(
                or_(
                    Medicine.name.ilike(pattern),
                    Medicine.generic_name.ilike(pattern),
                )
            )

        conditions = []
        if status_filter:
            conditions.append(Medicine.status == status_filter)
        if category:
            conditions.append(Medicine.category == category)

        if conditions:
            query = query.filter(and_(*conditions))

        medicines = query.order_by(Medicine.name.asc()).all()
        return medicines
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch inventory",
        ) from exc


@router.get("/summary", response_model=InventorySummary, status_code=status.HTTP_200_OK)
def inventory_summary(db: Session = Depends(get_db)):
    try:
        total_items = db.query(func.count(Medicine.id)).scalar() or 0

        active_stock = (
            db.query(func.coalesce(func.sum(Medicine.quantity), 0))
            .filter(Medicine.status == "Active")
            .scalar()
            or 0
        )

        low_stock = (
            db.query(func.count(Medicine.id))
            .filter(Medicine.status == "Low Stock")
            .scalar()
            or 0
        )

        total_value = (
            db.query(
                func.coalesce(
                    func.sum(
                        func.coalesce(Medicine.quantity, 0)
                        * func.coalesce(Medicine.cost_price, 0.0)
                    ),
                    0.0,
                )
            ).scalar()
            or 0.0
        )

        return InventorySummary(
            total_items=int(total_items),
            active_stock=int(active_stock),
            low_stock=int(low_stock),
            total_value=float(total_value),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch inventory summary",
        ) from exc


@router.post(
    "/",
    response_model=MedicineOut,
    status_code=status.HTTP_201_CREATED,
)
def create_medicine(payload: MedicineCreate, db: Session = Depends(get_db)):
    try:
        status_value = _compute_status(
            quantity=payload.quantity,
            expiry_date=payload.expiry_date,
        )

        medicine = Medicine(
            name=payload.name,
            generic_name=payload.generic_name,
            category=payload.category,
            batch_no=payload.batch_no,
            expiry_date=payload.expiry_date,
            quantity=payload.quantity,
            cost_price=payload.cost_price,
            mrp=payload.mrp,
            supplier=payload.supplier,
            status=status_value,
        )

        db.add(medicine)
        db.commit()
        db.refresh(medicine)

        return medicine
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create medicine",
        ) from exc


@router.put(
    "/{medicine_id}",
    response_model=MedicineOut,
    status_code=status.HTTP_200_OK,
)
def update_medicine(
    medicine_id: int,
    payload: MedicineUpdate,
    db: Session = Depends(get_db),
):
    try:
        medicine = db.query(Medicine).get(medicine_id)
        if not medicine:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Medicine not found",
            )

        update_data = payload.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(medicine, key, value)

        status_value = _compute_status(
            quantity=medicine.quantity,
            expiry_date=medicine.expiry_date,
        )
        medicine.status = status_value

        db.commit()
        db.refresh(medicine)
        return medicine
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update medicine",
        ) from exc


@router.patch(
    "/{medicine_id}/mark",
    response_model=MedicineOut,
    status_code=status.HTTP_200_OK,
)
def mark_medicine_status(
    medicine_id: int,
    body: MarkStatusBody,
    db: Session = Depends(get_db),
):
    try:
        medicine = db.query(Medicine).get(medicine_id)
        if not medicine:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Medicine not found",
            )

        medicine.status = body.status
        db.commit()
        db.refresh(medicine)
        return medicine
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to mark medicine status",
        ) from exc

