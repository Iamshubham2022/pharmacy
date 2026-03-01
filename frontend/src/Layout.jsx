import { Outlet, useNavigate } from "react-router-dom";
import { exportInventoryToCsv } from "./utils/exportInventoryCsv";

export function AppLayout() {
  const navigate = useNavigate();

  async function handleExportClick() {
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

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Pharmacy CRM</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Manage inventory, sales, and purchase orders
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportClick}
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
              onClick={() => navigate("/inventory")}
              className="inline-flex items-center gap-1.5 rounded-full bg-sky-500 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-600"
            >
              <span className="text-base leading-none">＋</span>
              Add Medicine
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
}

