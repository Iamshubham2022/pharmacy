from datetime import date, datetime, timedelta

from sqlalchemy.orm import Session

from database import Base, engine
from models import Medicine, PurchaseOrder, Sale, SaleItem


def _compute_status(quantity: int, expiry_date):
    """Status: 0=Out of Stock, 1-4=Low Stock, 5+=Active (unless expired)."""
    today = date.today()
    if expiry_date is not None and expiry_date < today:
        return "Expired"
    if quantity == 0:
        return "Out of Stock"
    if quantity < 5:
        return "Low Stock"
    return "Active"


def recompute_all_medicine_status(db: Session) -> None:
    """Update status for all medicines using quantity < 5 for Low Stock."""
    for med in db.query(Medicine).all():
        med.status = _compute_status(med.quantity or 0, med.expiry_date)
    db.commit()


def init_db() -> None:
    Base.metadata.create_all(bind=engine)


def seed_data(db: Session) -> None:
    if db.query(Medicine).first():
        return

    med1 = Medicine(
        name="Paracetamol 500mg",
        generic_name="Paracetamol",
        category="Analgesic",
        batch_no="PARA001",
        expiry_date=datetime.utcnow().date() + timedelta(days=365),
        quantity=120,
        cost_price=0.8,
        mrp=1.5,
        supplier="HealthCorp Pharma",
        status="Active",
    )
    med2 = Medicine(
        name="Amoxicillin 250mg",
        generic_name="Amoxicillin",
        category="Antibiotic",
        batch_no="AMOX002",
        expiry_date=datetime.utcnow().date() + timedelta(days=180),
        quantity=4,
        cost_price=3.0,
        mrp=5.0,
        supplier="MediLife Labs",
        status="Low Stock",
    )
    med3 = Medicine(
        name="Cetirizine 10mg",
        generic_name="Cetirizine",
        category="Antihistamine",
        batch_no="CET003",
        expiry_date=datetime.utcnow().date() - timedelta(days=5),
        quantity=10,
        cost_price=0.5,
        mrp=1.0,
        supplier="Allergo Pharma",
        status="Expired",
    )
    med4 = Medicine(
        name="Omeprazole 20mg",
        generic_name="Omeprazole",
        category="Antacid",
        batch_no="OME004",
        expiry_date=datetime.utcnow().date() + timedelta(days=730),
        quantity=0,
        cost_price=2.0,
        mrp=3.5,
        supplier="Digestive Care Inc.",
        status="Out of Stock",
    )

    db.add_all([med1, med2, med3, med4])
    db.flush()

    sale1 = Sale(
        invoice_no="INV-1001",
        patient_name="John Doe",
        items_count=2,
        total_amount=15.0,
        payment_method="Cash",
        status="Completed",
    )
    sale2 = Sale(
        invoice_no="INV-1002",
        patient_name="Jane Smith",
        items_count=1,
        total_amount=5.0,
        payment_method="Card",
        status="Completed",
    )
    sale3 = Sale(
        invoice_no="INV-1003",
        patient_name="Robert Brown",
        items_count=3,
        total_amount=25.0,
        payment_method="UPI",
        status="Pending",
    )

    db.add_all([sale1, sale2, sale3])
    db.flush()

    items = [
        SaleItem(sale_id=sale1.id, medicine_id=med1.id, quantity=1, price=7.5),
        SaleItem(sale_id=sale1.id, medicine_id=med2.id, quantity=1, price=7.5),
        SaleItem(sale_id=sale2.id, medicine_id=med2.id, quantity=1, price=5.0),
        SaleItem(sale_id=sale3.id, medicine_id=med1.id, quantity=1, price=7.5),
        SaleItem(sale_id=sale3.id, medicine_id=med3.id, quantity=1, price=2.5),
        SaleItem(sale_id=sale3.id, medicine_id=med4.id, quantity=1, price=15.0),
    ]

    db.add_all(items)

    po1 = PurchaseOrder(
        order_no="PO-2001",
        supplier="HealthCorp Pharma",
        amount=500.0,
        status="Completed",
    )
    po2 = PurchaseOrder(
        order_no="PO-2002",
        supplier="MediLife Labs",
        amount=250.0,
        status="Pending",
    )

    db.add_all([po1, po2])
    db.commit()


if __name__ == "__main__":
    from database import SessionLocal

    init_db()
    with SessionLocal() as session:
        seed_data(session)

