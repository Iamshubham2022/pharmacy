import { useMemo, useState } from "react";
import { useApi } from "../hooks/useApi";
import { apiClient } from "../api/client";
import { exportInventoryToCsv } from "../utils/exportInventoryCsv";

const STATUS_OPTIONS = ["All", "Active", "Low Stock", "Expired", "Out of Stock"];

function formatCurrency(value) {
  if (value == null || Number.isNaN(Number(value))) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function Spinner() {
  return (
    <div className="flex items-center justify-center py-6">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
    </div>
  );
}

function StatusBadge({ status }) {
  const base =
    "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium";

  if (status === "Active") {
    return (
      <span className={`${base} bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-100`}>
        Active
      </span>
    );
  }
  if (status === "Low Stock") {
    return (
      <span className={`${base} bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-100`}>
        Low Stock
      </span>
    );
  }
  if (status === "Expired") {
    return (
      <span className={`${base} bg-red-50 text-red-700 ring-1 ring-inset ring-red-100`}>
        Expired
      </span>
    );
  }
  if (status === "Out of Stock") {
    return (
      <span className={`${base} bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200`}>
        Out of Stock
      </span>
    );
  }
  return (
    <span className={`${base} bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200`}>
      {status || "Unknown"}
    </span>
  );
}

function EditIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M4 20h4l10.5-10.5a1.5 1.5 0 0 0-4.5-4.5L4 15.5V20z" />
    </svg>
  );
}

const emptyForm = {
  name: "",
  generic_name: "",
  category: "",
  batch_no: "",
  expiry_date: "",
  quantity: "",
  cost_price: "",
  mrp: "",
  supplier: "",
};

export default function Inventory({ onDataChange }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [refreshKey, setRefreshKey] = useState(0);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState(null);
  const [formValues, setFormValues] = useState(emptyForm);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const inventorySummaryUrl = useMemo(
    () => `/api/inventory/summary?refresh=${refreshKey}`,
    [refreshKey],
  );
  const {
    data: inventorySummary,
    loading: invSummaryLoading,
    error: invSummaryError,
  } = useApi(inventorySummaryUrl);

  const inventoryUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (statusFilter && statusFilter !== "All") params.set("status", statusFilter);
    params.set("refresh", String(refreshKey));
    const qs = params.toString();
    return `/api/inventory/${qs ? `?${qs}` : ""}`;
  }, [search, statusFilter, refreshKey]);

  const {
    data: inventory,
    loading: inventoryLoading,
    error: inventoryError,
  } = useApi(inventoryUrl);

  const invSummary = inventorySummary ?? {
    total_items: 0,
    active_stock: 0,
    low_stock: 0,
    total_value: 0,
  };

  async function handleExportInventory() {
    try {
      const result = await exportInventoryToCsv();
      if (!result.ok && result.message) {
        // eslint-disable-next-line no-alert
        window.alert(result.message);
      }
    } catch {
      // eslint-disable-next-line no-alert
      window.alert("Failed to export inventory. Please try again.");
    }
  }

  function openAddModal() {
    setEditingMedicine(null);
    setFormValues(emptyForm);
    setSubmitError("");
    setIsModalOpen(true);
  }

  function openEditModal(med) {
    setEditingMedicine(med);
    setFormValues({
      name: med.name ?? "",
      generic_name: med.generic_name ?? "",
      category: med.category ?? "",
      batch_no: med.batch_no ?? "",
      expiry_date: med.expiry_date ? String(med.expiry_date).slice(0, 10) : "",
      quantity: med.quantity != null ? String(med.quantity) : "",
      cost_price: med.cost_price != null ? String(med.cost_price) : "",
      mrp: med.mrp != null ? String(med.mrp) : "",
      supplier: med.supplier ?? "",
    });
    setSubmitError("");
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setEditingMedicine(null);
    setFormValues(emptyForm);
    setSubmitError("");
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setFormValues((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitLoading(true);
    setSubmitError("");

    try {
      const payload = {
        name: formValues.name.trim(),
        generic_name: formValues.generic_name.trim() || null,
        category: formValues.category.trim() || null,
        batch_no: formValues.batch_no.trim() || null,
        expiry_date: formValues.expiry_date || null,
        quantity: formValues.quantity ? Number(formValues.quantity) : 0,
        cost_price: formValues.cost_price ? Number(formValues.cost_price) : null,
        mrp: formValues.mrp ? Number(formValues.mrp) : null,
        supplier: formValues.supplier.trim() || null,
      };

      if (!payload.name) {
        setSubmitError("Medicine name is required.");
        setSubmitLoading(false);
        return;
      }

      if (!Number.isFinite(payload.quantity) || payload.quantity < 0) {
        setSubmitError("Quantity must be a non-negative number.");
        setSubmitLoading(false);
        return;
      }

      if (editingMedicine?.id) {
        await apiClient.put(`/api/inventory/${editingMedicine.id}`, payload);
      } else {
        await apiClient.post("/api/inventory/", payload);
      }

      setRefreshKey((k) => k + 1);
      onDataChange?.();
      closeModal();
    } catch (error) {
      setSubmitError("Failed to save medicine. Please check the details and try again.");
    } finally {
      setSubmitLoading(false);
    }
  }

  return (
    <div className="space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Inventory Overview */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Inventory Overview</h2>
          </div>

          {invSummaryLoading ? (
            <Spinner />
          ) : invSummaryError ? (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              Failed to load inventory summary. Please try again.
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-600">
                  <svg
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <circle cx="12" cy="12" r="8" />
                    <path d="M12 8v4l3 2" />
                  </svg>
                </div>
                <div>
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Total Items
                  </div>
                  <div className="mt-0.5 text-lg font-semibold text-slate-900">
                    {invSummary.total_items}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
                  <svg
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <path d="M4 17l4-8 5 5 4-7 3 10" />
                    <path d="M3 18h18" />
                  </svg>
                </div>
                <div>
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Active Stock
                  </div>
                  <div className="mt-0.5 text-lg font-semibold text-slate-900">
                    {invSummary.active_stock}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                  <svg
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <path d="M12 4 3 20h18L12 4z" />
                    <path d="M12 10v5" />
                    <path d="M12 17.5v.5" />
                  </svg>
                </div>
                <div>
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Low Stock
                  </div>
                  <div className="mt-0.5 text-lg font-semibold text-slate-900">
                    {invSummary.low_stock}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
                  <svg
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <path d="M12 3v18M8 7h4.5a3.5 3.5 0 0 1 0 7H10" />
                    <path d="M10 17h4" />
                  </svg>
                </div>
                <div>
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Total Value
                  </div>
                  <div className="mt-0.5 text-lg font-semibold text-slate-900">
                    {formatCurrency(invSummary.total_value)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Complete Inventory table */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-slate-900">Complete Inventory</h2>
              <p className="text-xs text-slate-500">
                View and manage all medicines in your pharmacy.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setStatusFilter((prev) => (prev === "Low Stock" ? "All" : "Low Stock"))
                }
                className={`inline-flex items-center gap-1.5 rounded-full border bg-white px-3.5 py-1.5 text-xs font-medium ${
                  statusFilter === "Low Stock"
                    ? "border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                    : "border-slate-300 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                Filter
              </button>
              <button
                type="button"
                onClick={handleExportInventory}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path d="M9 21h6" />
                  <path d="M12 17v4" />
                  <rect x="4" y="3" width="16" height="12" rx="2" />
                  <path d="M8 7h8" />
                  <path d="M8 11h5" />
                </svg>
                Export
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 rounded-full bg-sky-500 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-600"
              >
                <span className="text-base leading-none">＋</span>
                Add Medicine
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[200px]">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search by medicine or generic name…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <circle cx="11" cy="11" r="6" />
                    <path d="m16 16 3 3" />
                  </svg>
                </span>
              </div>
            </div>

            <div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200">
            {inventoryLoading ? (
              <Spinner />
            ) : inventoryError ? (
              <div className="px-4 py-6 text-center text-sm text-red-600">
                Failed to load inventory. Please try again.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-2 text-left">Medicine Name</th>
                    <th className="px-4 py-2 text-left">Generic Name</th>
                    <th className="px-4 py-2 text-left">Category</th>
                    <th className="px-4 py-2 text-left">Batch No</th>
                    <th className="px-4 py-2 text-left">Expiry Date</th>
                    <th className="px-4 py-2 text-right">Quantity</th>
                    <th className="px-4 py-2 text-right">Cost Price</th>
                    <th className="px-4 py-2 text-right">MRP</th>
                    <th className="px-4 py-2 text-left">Supplier</th>
                    <th className="px-4 py-2 text-left">Status</th>
                    <th className="px-4 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {(inventory ?? []).map((med) => (
                    <tr key={med.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 text-sm font-medium text-slate-900">
                        {med.name}
                      </td>
                      <td className="px-4 py-2 text-sm text-slate-600">
                        {med.generic_name || "—"}
                      </td>
                      <td className="px-4 py-2 text-sm text-slate-600">
                        {med.category || "—"}
                      </td>
                      <td className="px-4 py-2 text-sm text-slate-600">
                        {med.batch_no || "—"}
                      </td>
                      <td className="px-4 py-2 text-sm text-slate-600">
                        {med.expiry_date
                          ? new Date(med.expiry_date).toLocaleDateString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })
                          : "—"}
                      </td>
                      <td className="px-4 py-2 text-right text-sm text-slate-700">
                        {med.quantity}
                      </td>
                      <td className="px-4 py-2 text-right text-sm text-slate-700">
                        {med.cost_price != null ? formatCurrency(med.cost_price) : "—"}
                      </td>
                      <td className="px-4 py-2 text-right text-sm text-slate-700">
                        {med.mrp != null ? formatCurrency(med.mrp) : "—"}
                      </td>
                      <td className="px-4 py-2 text-sm text-slate-600">
                        {med.supplier || "—"}
                      </td>
                      <td className="px-4 py-2 text-sm">
                        <StatusBadge status={med.status} />
                      </td>
                      <td className="px-4 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(med)}
                          className="inline-flex items-center justify-center rounded-lg border border-transparent bg-transparent px-2 py-1 text-slate-500 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-800"
                          aria-label="Edit medicine"
                        >
                          <EditIcon />
                        </button>
                      </td>
                    </tr>
                  ))}

                  {!inventory?.length && !inventoryLoading && !inventoryError && (
                    <tr>
                      <td
                        colSpan={11}
                        className="px-4 py-6 text-center text-sm text-slate-400"
                      >
                        No medicines found. Try adjusting your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Add / Edit Medicine Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 px-4 py-6">
          <div className="max-h-[90vh] w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingMedicine ? "Edit Medicine" : "Add Medicine"}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {editingMedicine
                    ? "Update medicine details and stock status will adjust automatically."
                    : "Add a new medicine to your inventory."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <span className="text-lg leading-none">×</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto px-5 py-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Medicine Name *
                  </label>
                  <input
                    type="text"
                    name="name"
                    value={formValues.name}
                    onChange={handleChange}
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                    placeholder="e.g. Paracetamol 500mg"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Generic Name
                  </label>
                  <input
                    type="text"
                    name="generic_name"
                    value={formValues.generic_name}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                    placeholder="e.g. Paracetamol"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Category
                  </label>
                  <input
                    type="text"
                    name="category"
                    value={formValues.category}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                    placeholder="e.g. Analgesic"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Batch No
                  </label>
                  <input
                    type="text"
                    name="batch_no"
                    value={formValues.batch_no}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                    placeholder="e.g. BATCH-001"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    name="expiry_date"
                    value={formValues.expiry_date}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="0"
                    name="quantity"
                    value={formValues.quantity}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                    placeholder="e.g. 100"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Cost Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    name="cost_price"
                    value={formValues.cost_price}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                    placeholder="e.g. 12.50"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    MRP (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    name="mrp"
                    value={formValues.mrp}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                    placeholder="e.g. 25.00"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Supplier
                  </label>
                  <input
                    type="text"
                    name="supplier"
                    value={formValues.supplier}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                    placeholder="e.g. HealthCorp Pharma"
                  />
                </div>
              </div>

              {submitError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {submitError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="inline-flex items-center rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitLoading}
                  className="inline-flex items-center rounded-xl bg-sky-500 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {submitLoading
                    ? editingMedicine
                      ? "Saving..."
                      : "Adding..."
                    : editingMedicine
                      ? "Save Changes"
                      : "Add Medicine"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

