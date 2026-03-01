import { useRef, useState } from "react";
import { useApi } from "../hooks/useApi";
import { StatCard } from "../components/StatCard";
import { apiClient } from "../api/client";
import Inventory from "./Inventory.jsx";

const TABS = ["Sales", "Purchase", "Inventory"];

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

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState("Sales");
  const [refreshKey, setRefreshKey] = useState(0);

  const [patientId, setPatientId] = useState("");
  const [medicineSearch, setMedicineSearch] = useState("");
  const [availableMeds, setAvailableMeds] = useState([]);
  const [isSearchingMeds, setIsSearchingMeds] = useState(false);
  const [billItems, setBillItems] = useState([]);
  const [billError, setBillError] = useState("");
  const [isBilling, setIsBilling] = useState(false);

  const makeSaleRef = useRef(null);

  const {
    data: summary,
    loading: summaryLoading,
    error: summaryError,
  } = useApi(`/api/dashboard/summary?refresh=${refreshKey}`);

  const {
    data: recentSales,
    loading: recentLoading,
    error: recentError,
  } = useApi(`/api/dashboard/recent-sales?refresh=${refreshKey}`);

  const todaySales = summary?.today_sales ?? 0;
  const itemsSoldToday = summary?.items_sold_today ?? 0;
  const lowStockCount = summary?.low_stock_count ?? 0;
  const poSummary = summary?.purchase_order_summary ?? {
    total: 0,
    pending: 0,
    total_value: 0,
  };

  const totalBillItems = billItems.reduce((sum, item) => sum + item.quantity, 0);
  const totalBillAmount = billItems.reduce(
    (sum, item) => sum + item.quantity * (item.price ?? 0),
    0,
  );

  async function handleMedicineSearchChange(e) {
    const value = e.target.value;
    setMedicineSearch(value);
    setBillError("");

    const trimmed = value.trim();
    if (!trimmed) {
      setAvailableMeds([]);
      return;
    }

    if (trimmed.length < 2) {
      return;
    }

    setIsSearchingMeds(true);
    try {
      const response = await apiClient.get("/api/inventory/", {
        params: { search: trimmed },
      });
      const all = response.data ?? [];
      // Allow selling any non-expired medicine that has stock > 0
      const selectable = all.filter(
        (med) => med.quantity > 0 && med.status !== "Expired",
      );
      setAvailableMeds(selectable);
    } catch {
      setBillError("Failed to search medicines. Please try again.");
    } finally {
      setIsSearchingMeds(false);
    }
  }

  function handleAddMedicineToBill(med) {
    setBillError("");
    setBillItems((current) => {
      const existing = current.find((item) => item.medicineId === med.id);
      const maxQuantity = med.quantity ?? existing?.maxQuantity ?? 0;

      if (existing) {
        const nextQty = Math.min(existing.quantity + 1, maxQuantity || existing.quantity + 1);
        return current.map((item) =>
          item.medicineId === med.id ? { ...item, quantity: nextQty, maxQuantity } : item,
        );
      }

      return [
        ...current,
        {
          medicineId: med.id,
          name: med.name,
          generic_name: med.generic_name,
          batch_no: med.batch_no,
          expiry_date: med.expiry_date,
          supplier: med.supplier,
          status: med.status,
          price: med.mrp ?? med.cost_price ?? 0,
          maxQuantity,
          quantity: 1,
        },
      ];
    });
  }

  function handleBillQuantityChange(medicineId, value) {
    const numeric = Number(value);
    setBillItems((current) =>
      current.map((item) => {
        if (item.medicineId !== medicineId) return item;
        let qty = Number.isFinite(numeric) ? numeric : item.quantity;
        if (qty < 1) qty = 1;
        if (item.maxQuantity && qty > item.maxQuantity) qty = item.maxQuantity;
        return { ...item, quantity: qty };
      }),
    );
  }

  function handleRemoveBillItem(medicineId) {
    setBillItems((current) => current.filter((item) => item.medicineId !== medicineId));
  }

  function handleClearBill() {
    setPatientId("");
    setMedicineSearch("");
    setAvailableMeds([]);
    setBillItems([]);
    setBillError("");
  }

  async function handleBill() {
    setBillError("");

    if (!billItems.length) {
      setBillError("Add at least one medicine to the bill.");
      return;
    }

    const invalid = billItems.find(
      (item) =>
        !item.quantity ||
        item.quantity < 1 ||
        (item.maxQuantity && item.quantity > item.maxQuantity),
    );

    if (invalid) {
      setBillError("Check quantities for all medicines (cannot exceed available stock).");
      return;
    }

    setIsBilling(true);
    try {
      const payload = {
        patient_identifier: patientId.trim() || "Walk-in patient",
        payment_method: "Cash",
        items: billItems.map((item) => ({
          medicine_id: item.medicineId,
          quantity: item.quantity,
        })),
      };

      await apiClient.post("/api/sales/", payload);
      setRefreshKey((k) => k + 1);
      handleClearBill();
    } catch (err) {
      const detail = err?.response?.data?.detail;
      let msg = "Failed to create bill. Please try again.";
      if (err?.message === "Network Error" || !err?.response) {
        msg = "Cannot reach backend. Make sure the server is running on port 8000.";
      } else if (detail) {
        msg = Array.isArray(detail)
          ? detail.map((d) => d?.msg ?? d).join("; ")
          : String(detail);
      }
      setBillError(msg);
    } finally {
      setIsBilling(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Top stat cards */}
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Today's Sales"
            value={summaryLoading ? "…" : formatCurrency(todaySales)}
            iconBg="bg-emerald-50"
            iconColor="text-emerald-600"
            badge="+12.5%"
            badgeColor="bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-100"
            icon={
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
            }
          />

          <StatCard
            label="Items Sold Today"
            value={summaryLoading ? "…" : itemsSoldToday}
            iconBg="bg-sky-50"
            iconColor="text-sky-600"
            badge="22 Orders"
            badgeColor="bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-100"
            icon={
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M4 5h2l2 12h10" />
                <circle cx="9" cy="19" r="1.5" />
                <circle cx="18" cy="19" r="1.5" />
                <path d="M8 9h11l-1 6H9" />
              </svg>
            }
          />

          <StatCard
            label="Low Stock Items"
            value={summaryLoading ? "…" : lowStockCount}
            iconBg="bg-amber-50"
            iconColor="text-amber-600"
            badge="Action Needed"
            badgeColor="bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-100"
            icon={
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
            }
          />

          <StatCard
            label="Purchase Orders"
            value={summaryLoading ? "…" : formatCurrency(poSummary.total_value)}
            iconBg="bg-violet-50"
            iconColor="text-violet-600"
            badge={`${poSummary.pending ?? 0} Pending`}
            badgeColor="bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-100"
            icon={
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <rect x="4" y="4" width="16" height="16" rx="2" />
                <path d="M8 9h8" />
                <path d="M8 13h5" />
                <path d="M8 17h3" />
              </svg>
            }
          />
        </div>

        {summaryError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Failed to load dashboard summary. Please try again.
          </div>
        )}

        {/* Tabs + actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:px-5">
          <div className="inline-flex rounded-full bg-slate-50 p-0.5 text-sm font-medium text-slate-600">
            {TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`rounded-full px-4 py-1.5 transition ${
                  activeTab === tab
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab("Sales");
                setTimeout(() => {
                  if (makeSaleRef.current) {
                    makeSaleRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
                  }
                }, 0);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-sky-500 px-3.5 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-sky-600"
            >
              <span className="text-lg leading-none">＋</span>
              New Sale
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("Purchase")}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <span className="text-lg leading-none">＋</span>
              New Purchase
            </button>
          </div>
        </div>

        {/* Tab content */}
        <div className="space-y-6">
          {activeTab === "Sales" && (
            <>
              {/* Make a Sale section */}
              <div
                ref={makeSaleRef}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <h2 className="text-base font-semibold text-slate-900">
                    Make a Sale
                  </h2>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)_auto] md:items-end">
                  <div className="space-y-1">
                    <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Patient ID
                    </label>
                    <input
                      type="text"
                      placeholder="Enter patient ID"
                      value={patientId}
                      onChange={(e) => setPatientId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Search Medicines
                    </label>
                    <div className="relative">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Search by name, generic name, or batch no…"
                          value={medicineSearch}
                          onChange={handleMedicineSearchChange}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                        />
                        <button
                          type="button"
                          onClick={handleClearBill}
                          className="inline-flex items-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Clear
                        </button>
                      </div>

                      {medicineSearch.trim().length >= 2 && (
                        <div className="absolute left-0 right-0 top-full mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg z-20">
                          {isSearchingMeds ? (
                            <div className="px-3 py-2 text-xs text-slate-500">
                              Searching medicines…
                            </div>
                          ) : (availableMeds ?? []).length ? (
                            (availableMeds ?? []).map((med) => (
                              <button
                                key={med.id}
                                type="button"
                                onClick={() => handleAddMedicineToBill(med)}
                                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-emerald-50"
                              >
                                <div className="min-w-0">
                                  <div className="truncate font-medium text-slate-800">
                                    {med.name}
                                  </div>
                                  <div className="truncate text-[11px] text-slate-500">
                                    {(med.generic_name || "—") +
                                      " • Batch " +
                                      (med.batch_no || "—")}
                                  </div>
                                </div>
                                <div className="text-right text-[11px] text-slate-500">
                                  <div>
                                    {formatCurrency(med.mrp ?? med.cost_price ?? 0)}
                                  </div>
                                  <div>{med.quantity} in stock</div>
                                </div>
                              </button>
                            ))
                          ) : (
                            <div className="px-3 py-2 text-xs text-slate-500">
                              No medicines found.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleBill}
                      disabled={isBilling}
                      className="inline-flex h-10 items-center justify-center rounded-xl bg-sky-500 px-4 text-sm font-semibold text-white shadow-sm hover:bg-sky-600 disabled:opacity-80 disabled:cursor-not-allowed"
                    >
                      {isBilling ? "Billing…" : "Bill"}
                    </button>
                  </div>
                </div>

                {/* Medicines table skeleton */}
                <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50">
                      <tr className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-2 text-left">Medicine Name</th>
                        <th className="px-4 py-2 text-left">Generic Name</th>
                        <th className="px-4 py-2 text-left">Batch No</th>
                        <th className="px-4 py-2 text-left">Expiry Date</th>
                        <th className="px-4 py-2 text-right">Quantity</th>
                        <th className="px-4 py-2 text-right">MRP / Price</th>
                        <th className="px-4 py-2 text-left">Supplier</th>
                        <th className="px-4 py-2 text-left">Status</th>
                        <th className="px-4 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {(billItems ?? []).map((item) => (
                        <tr key={item.medicineId}>
                          <td className="px-4 py-2 text-sm font-medium text-slate-900">
                            {item.name}
                          </td>
                          <td className="px-4 py-2 text-sm text-slate-600">
                            {item.generic_name || "—"}
                          </td>
                          <td className="px-4 py-2 text-sm text-slate-600">
                            {item.batch_no || "—"}
                          </td>
                          <td className="px-4 py-2 text-sm text-slate-600">
                            {item.expiry_date
                              ? new Date(item.expiry_date).toLocaleDateString("en-IN", {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                })
                              : "—"}
                          </td>
                          <td className="px-4 py-2 text-right text-sm text-slate-700">
                            <input
                              type="number"
                              min="1"
                              max={item.maxQuantity || undefined}
                              value={item.quantity}
                              onChange={(e) =>
                                handleBillQuantityChange(item.medicineId, e.target.value)
                              }
                              className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-100"
                            />
                          </td>
                          <td className="px-4 py-2 text-right text-sm text-slate-700">
                            {formatCurrency(item.price ?? 0)}
                          </td>
                          <td className="px-4 py-2 text-sm text-slate-600">
                            {item.supplier || "—"}
                          </td>
                          <td className="px-4 py-2 text-sm text-slate-600">
                            {item.status || "Active"}
                          </td>
                          <td className="px-4 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveBillItem(item.medicineId)}
                              className="inline-flex items-center rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs text-slate-500 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-800"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}

                      {billItems.length > 0 && (
                        <tr className="bg-slate-50">
                          <td
                            colSpan={4}
                            className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wide text-slate-500"
                          >
                            Total
                          </td>
                          <td className="px-4 py-2 text-right text-sm font-semibold text-slate-900">
                            {totalBillItems}
                          </td>
                          <td className="px-4 py-2 text-right text-sm font-semibold text-slate-900">
                            {formatCurrency(totalBillAmount)}
                          </td>
                          <td colSpan={3} />
                        </tr>
                      )}

                      {!billItems.length && (
                        <tr>
                          <td
                            colSpan={9}
                            className="px-4 py-6 text-center text-sm text-slate-400"
                          >
                            Add medicines to the bill to see them here.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {billError && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {billError}
                  </div>
                )}
              </div>

              {/* Recent Sales section */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <h2 className="text-base font-semibold text-slate-900">
                    Recent Sales
                  </h2>
                </div>

                {recentLoading ? (
                  <Spinner />
                ) : recentError ? (
                  <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    Failed to load recent sales. Please try again.
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {(recentSales ?? []).map((sale) => (
                      <div
                        key={sale.invoice_no}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 hover:border-emerald-100 hover:bg-emerald-50/40"
                      >
                        <div className="flex flex-1 items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
                            <svg
                              className="h-5 w-5"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                            >
                              <path d="M4 5h2l2 12h10" />
                              <circle cx="9" cy="19" r="1.5" />
                              <circle cx="18" cy="19" r="1.5" />
                              <path d="M8 9h11l-1 6H9" />
                            </svg>
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                              {sale.invoice_no}
                            </div>
                            <div className="mt-0.5 text-sm text-slate-800">
                              <span className="font-medium">
                                {sale.patient_name}
                              </span>
                              <span className="mx-1 text-slate-400">•</span>
                              <span className="text-slate-500">
                                {sale.items_count} items
                              </span>
                              <span className="mx-1 text-slate-400">•</span>
                              <span className="text-slate-500">
                                {sale.payment_method}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 text-right">
                          <div className="text-sm font-semibold text-slate-900">
                            {formatCurrency(sale.total_amount)}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span>
                              {sale.date
                                ? new Date(sale.date).toLocaleString("en-IN", {
                                    day: "2-digit",
                                    month: "short",
                                    year: "numeric",
                                  })
                                : ""}
                            </span>
                            <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                              {sale.status || "Completed"}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}

                    {!recentSales?.length && !recentLoading && !recentError && (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                        No recent sales yet.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === "Purchase" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
              Purchase overview will appear here.
            </div>
          )}

          {activeTab === "Inventory" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-0 shadow-sm sm:p-0">
              {/* Reuse the Inventory page content inside the tab to make it a single-page experience */}
              <Inventory onDataChange={() => setRefreshKey((k) => k + 1)} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

