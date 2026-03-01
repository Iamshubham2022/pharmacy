## Pharmacy CRM – Data & API Guide

This file explains **where data is stored** and **which commands/APIs** you can use to
read/write data for the assignment.

---

## 1. Where data is stored

- **Database file**: `pharmacy-crm/backend/pharmacy.db`
- **Database engine**: SQLite
- **ORM**: SQLAlchemy

**Low stock logic (backend-driven):**
- `quantity == 0` → **Out of Stock**
- `quantity 1–4` → **Low Stock**
- `quantity >= 5` (and not expired) → **Active**
- Past `expiry_date` → **Expired**

Tables (from `backend/models.py`):

- **medicines**
  - Columns: `id, name, generic_name, category, batch_no, expiry_date, quantity, cost_price, mrp, supplier, status, created_at`
  - Used for:
    - Inventory table
    - Status badges (Active / Low Stock / Expired / Out of Stock)
    - Inventory overview cards (Total items, Active stock, Low stock, Total value)
- **sales**
  - Columns: `id, invoice_no, patient_name, items_count, total_amount, payment_method, date, status`
  - Used for:
    - Dashboard cards (Today’s Sales, Items Sold Today)
    - Recent Sales list
- **sale_items**
  - Columns: `id, sale_id, medicine_id, quantity, price`
  - Line items for each sale (bill)
- **purchase_orders**
  - Columns: `id, order_no, supplier, amount, status, date`
  - Used for:
    - Dashboard Purchase Orders card

---

## 2. How to run backend and frontend

From the project root (`pharmacy-crm`):

```bash
# Backend (FastAPI)
cd backend
source .venv/bin/activate           # or python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

```bash
# Frontend (React + Vite)
cd frontend
npm install
npm run dev
```

- Backend base URL: `http://localhost:8000`
- Frontend URL: `http://localhost:5173`
- API docs: `http://localhost:8000/docs`

---

## 3. Dashboard APIs (Sales overview)

### 3.1 Get dashboard summary

**Purpose**: Today’s sales, items sold today, low stock count, purchase order summary.  
**Endpoint**: `GET /api/dashboard/summary`

```bash
curl http://localhost:8000/api/dashboard/summary
```

**Response shape**:

```json
{
  "today_sales": 1450.0,
  "items_sold_today": 12,
  "low_stock_count": 3,
  "purchase_order_summary": {
    "total": 5,
    "pending": 2,
    "total_value": 96250.0
  }
}
```

### 3.2 Get recent sales

**Purpose**: Recent sales list on the dashboard.  
**Endpoint**: `GET /api/dashboard/recent-sales`

```bash
curl http://localhost:8000/api/dashboard/recent-sales
```

### 3.3 Get low stock medicines

**Purpose**: list of low-stock items (quantity \< 50).  
**Endpoint**: `GET /api/dashboard/low-stock`

```bash
curl http://localhost:8000/api/dashboard/low-stock
```

---

## 4. Inventory APIs

Base URL: `/api/inventory`

### 4.1 List medicines (with search & filters)

**Endpoint**: `GET /api/inventory/`

Query parameters:

- `search` – substring match on `name` or `generic_name`
- `status` – one of `"Active" | "Low Stock" | "Expired" | "Out of Stock"`
- `category` – exact category string

**Examples**:

```bash
# All medicines
curl "http://localhost:8000/api/inventory/"

# Search by name/generic
curl "http://localhost:8000/api/inventory/?search=para"

# Only low-stock medicines
curl "http://localhost:8000/api/inventory/?status=Low%20Stock"
```

### 4.2 Get inventory summary

**Purpose**: “Inventory Overview” cards.  
**Endpoint**: `GET /api/inventory/summary`

```bash
curl http://localhost:8000/api/inventory/summary
```

### 4.3 Add new medicine

**Endpoint**: `POST /api/inventory/`  
**Body** (JSON):

```bash
curl -X POST http://localhost:8000/api/inventory/ \
  -H "Content-Type: application/json" \
  -d '{
        "name": "Paracetamol 500mg",
        "generic_name": "Paracetamol",
        "category": "Analgesic",
        "batch_no": "PARA123",
        "expiry_date": "2026-01-01",
        "quantity": 120,
        "cost_price": 0.8,
        "mrp": 1.5,
        "supplier": "HealthCorp Pharma"
      }'
```

Status (`Active/Low Stock/Expired/Out of Stock`) is **computed automatically** from
`quantity` and `expiry_date`.

### 4.4 Update medicine

**Endpoint**: `PUT /api/inventory/{medicine_id}`  
Any fields you send overwrite existing values.

```bash
curl -X PUT http://localhost:8000/api/inventory/1 \
  -H "Content-Type: application/json" \
  -d '{
        "quantity": 80,
        "mrp": 2.0
      }'
```

After update, status is re-computed automatically.

### 4.5 Mark medicine as expired or out of stock

**Endpoint**: `PATCH /api/inventory/{medicine_id}/mark`

Body:

```bash
curl -X PATCH http://localhost:8000/api/inventory/1/mark \
  -H "Content-Type: application/json" \
  -d '{ "status": "Expired" }'
```

Allowed values: `"Expired"` or `"Out of Stock"`.

---

## 5. Sales API (for Bill button)

Base URL: `/api/sales`

### 5.1 Create a sale (bill)

**Endpoint**: `POST /api/sales/`

Body:

```bash
curl -X POST http://localhost:8000/api/sales/ \
  -H "Content-Type: application/json" \
  -d '{
        "patient_identifier": "John Doe",
        "payment_method": "Cash",
        "items": [
          { "medicine_id": 1, "quantity": 2 },
          { "medicine_id": 2, "quantity": 1 }
        ]
      }'
```

What this does:

- Validates:
  - Medicines exist
  - Quantities are ≥ 1 and do not exceed current stock.
- Writes:
  - One row in **`sales`**
  - Multiple rows in **`sale_items`**
  - Decrements **`medicines.quantity`** for each medicine
  - Recomputes each medicine’s `status` based on new quantity + expiry date.

The Dashboard summary and Recent Sales automatically reflect this new data.

---

## 6. Quick “how do I test everything?” checklist

1. **Start backend** (`uvicorn main:app --reload --port 8000`).
2. **Check health**:
   ```bash
   curl http://localhost:8000/health
   ```
3. **Check dashboard summary**:
   ```bash
   curl http://localhost:8000/api/dashboard/summary
   ```
4. **List inventory**:
   ```bash
   curl http://localhost:8000/api/inventory/
   ```
5. **Add a medicine**, then **list inventory** again to confirm.
6. **Create a sale** with `/api/sales/`, then:
   - Re-check `/api/dashboard/summary`
   - Re-check `/api/inventory/` to see reduced stock and updated status.

