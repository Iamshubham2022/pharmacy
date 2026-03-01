## Project Overview

Pharmacy CRM is a full-stack application for managing a pharmacy’s daily operations, including sales, inventory, and purchase orders. The backend exposes a clean REST API for dashboards and inventory, and the frontend provides a modern, responsive UI for pharmacists to monitor stock, process sales, and keep data up to date.

## Tech Stack

- **Backend**: FastAPI, SQLite, SQLAlchemy, Pydantic
- **Frontend**: React, Vite, Tailwind CSS
- **HTTP Client**: Axios

## How to Run Locally

### Backend

```bash
cd backend
python -m venv .venv        # optional, but recommended
source .venv/bin/activate   # on Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

The API will be available at `http://localhost:8000`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The app will be available at `http://localhost:5173`.

## API Contracts

### Health & Base Data

- **GET** `/health`  
  - **Request body**: none  
  - **Response**:  
    - `{ "status": "ok" }`

- **GET** `/medicines`  
  - **Request body**: none  
  - **Response**: `200 OK`  
    - Array of full `Medicine` objects:
      - `{ id, name, generic_name, category, batch_no, expiry_date, quantity, cost_price, mrp, supplier, status, created_at }`

- **GET** `/sales`  
  - **Request body**: none  
  - **Response**: `200 OK`  
    - Array of `Sale` objects:
      - `{ id, invoice_no, patient_name, items_count, total_amount, payment_method, date, status }`

- **GET** `/purchase-orders`  
  - **Request body**: none  
  - **Response**: `200 OK`  
    - Array of `PurchaseOrder` objects:
      - `{ id, order_no, supplier, amount, status, date }`

### Dashboard

- **GET** `/api/dashboard/summary`  
  - **Request body**: none  
  - **Response**: `200 OK`  
    ```json
    {
      "today_sales": number,
      "items_sold_today": number,
      "low_stock_count": number,
      "purchase_order_summary": {
        "total": number,
        "pending": number,
        "total_value": number
      }
    }
    ```

- **GET** `/api/dashboard/recent-sales`  
  - **Request body**: none  
  - **Response**: `200 OK`  
    - Array of recent sales:
      ```json
      [
        {
          "invoice_no": "INV-1001",
          "patient_name": "John Doe",
          "items_count": 2,
          "payment_method": "Cash",
          "date": "2024-01-01T10:00:00Z",
          "total_amount": 150.0,
          "status": "Completed"
        }
      ]
      ```

- **GET** `/api/dashboard/low-stock`  
  - **Request body**: none  
  - **Response**: `200 OK`  
    - Array of low-stock medicines:
      ```json
      [
        {
          "id": 1,
          "name": "Paracetamol 500mg",
          "quantity": 20,
          "status": "Low Stock"
        }
      ]
      ```

### Inventory

- **GET** `/api/inventory/`  
  - **Query params** (all optional):
    - `search`: string, matches `name` or `generic_name` (contains, case-insensitive)
    - `status`: `"Active" | "Low Stock" | "Expired" | "Out of Stock"`
    - `category`: string
  - **Request body**: none  
  - **Response**: `200 OK`  
    - Array of full `Medicine` objects:
      ```json
      [
        {
          "id": 1,
          "name": "Paracetamol 500mg",
          "generic_name": "Paracetamol",
          "category": "Analgesic",
          "batch_no": "BATCH-001",
          "expiry_date": "2025-01-01",
          "quantity": 120,
          "cost_price": 0.8,
          "mrp": 1.5,
          "supplier": "HealthCorp Pharma",
          "status": "Active",
          "created_at": "2024-01-01T10:00:00Z"
        }
      ]
      ```

- **GET** `/api/inventory/summary`  
  - **Request body**: none  
  - **Response**: `200 OK`  
    ```json
    {
      "total_items": number,
      "active_stock": number,
      "low_stock": number,
      "total_value": number
    }
    ```

- **POST** `/api/inventory/`  
  - **Request body** (`application/json`):  
    ```json
    {
      "name": "Paracetamol 500mg",
      "generic_name": "Paracetamol",
      "category": "Analgesic",
      "batch_no": "BATCH-001",
      "expiry_date": "2025-01-01",
      "quantity": 120,
      "cost_price": 0.8,
      "mrp": 1.5,
      "supplier": "HealthCorp Pharma"
    }
    ```
  - **Response**: `201 Created`  
    - Created `Medicine` object (all fields, including `status` and `created_at`).

- **PUT** `/api/inventory/{medicine_id}`  
  - **Path params**:
    - `medicine_id`: integer ID of the medicine.
  - **Request body** (`application/json` – all fields optional):  
    ```json
    {
      "name": "Updated name",
      "generic_name": "Updated generic",
      "category": "Updated category",
      "batch_no": "NEW-BATCH",
      "expiry_date": "2025-06-01",
      "quantity": 80,
      "cost_price": 1.0,
      "mrp": 2.0,
      "supplier": "New Supplier"
    }
    ```
  - **Response**:  
    - `200 OK` with updated `Medicine` object.  
    - `404 Not Found` if `medicine_id` does not exist.  
    - `422 Unprocessable Entity` for validation errors.

- **PATCH** `/api/inventory/{medicine_id}/mark`  
  - **Path params**:
    - `medicine_id`: integer ID.
  - **Request body** (`application/json`):  
    ```json
    {
      "status": "Expired"
    }
    ```
    - `status` must be `"Expired"` or `"Out of Stock"`.
  - **Response**:  
    - `200 OK` with updated `Medicine`.  
    - `404 Not Found` if `medicine_id` does not exist.  
    - `422 Unprocessable Entity` for invalid `status`.

## Data Consistency

- **Automatic status calculation**  
  - For all inventory creates and updates, the backend computes `status` using quantity and expiry date:
    - If `expiry_date` is in the past → status is `"Expired"`.
    - Else if `quantity == 0` → status is `"Out of Stock"`.
    - Else if `quantity < 50` → status is `"Low Stock"`.
    - Otherwise → status is `"Active"`.
  - This logic runs on:
    - `POST /api/inventory/` when a new medicine is created.
    - `PUT /api/inventory/{medicine_id}` after any update.
  - The manual status override endpoint (`PATCH /api/inventory/{medicine_id}/mark`) is the only way to bypass this logic.

- **Atomic updates with SQLAlchemy sessions**  
  - Each request handler uses a SQLAlchemy session that is committed only after all changes succeed.
  - On error, the session is rolled back, which prevents partial writes (for example, updating quantity without updating status).
  - This ensures that inventory counts, monetary values, and status fields remain in sync.

- **Expiry and quantity thresholds**  
  - Status derivation always evaluates **expiry first**, then quantity:
    - An expired medicine is always `"Expired"`, regardless of quantity.
    - Non-expired medicines are then classified based on quantity:
      - `0` units → `"Out of Stock"`.
      - `1–4` units → `"Low Stock"`.
      - `50+` units → `"Active"`.
  - Dashboard and inventory summary endpoints rely on these statuses for accurate counts and low-stock indicators.

