export function StatCard({ icon, iconBg, iconColor, label, value, badge, badgeColor }) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${iconBg} ${iconColor}`}>
          {icon}
        </div>
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {label}
          </div>
          <div className="mt-1 text-xl font-semibold text-slate-900">{value}</div>
        </div>
      </div>
      {badge ? (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${badgeColor}`}
        >
          {badge}
        </span>
      ) : null}
    </div>
  );
}

