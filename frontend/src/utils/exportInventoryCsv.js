import { apiClient } from "../api/client";

function toCsvValue(value) {
  if (value == null) return "";
  const string = String(value);
  if (string.includes('"') || string.includes(",") || string.includes("\n")) {
    return `"${string.replace(/"/g, '""')}"`;
  }
  return string;
}

export async function exportInventoryToCsv() {
  const response = await apiClient.get("/api/inventory/");
  const rows = response.data ?? [];

  if (!rows.length) {
    return { ok: false, message: "No medicines to export." };
  }

  const headers = [
    "ID",
    "Name",
    "Generic Name",
    "Category",
    "Batch No",
    "Expiry Date",
    "Quantity",
    "Cost Price",
    "MRP",
    "Supplier",
    "Status",
    "Created At",
  ];

  const csvLines = [
    headers.join(","),
    ...rows.map((med) =>
      [
        med.id,
        med.name,
        med.generic_name,
        med.category,
        med.batch_no,
        med.expiry_date,
        med.quantity,
        med.cost_price,
        med.mrp,
        med.supplier,
        med.status,
        med.created_at,
      ]
        .map(toCsvValue)
        .join(","),
    ),
  ];

  const blob = new Blob([csvLines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `inventory-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { ok: true };
}

