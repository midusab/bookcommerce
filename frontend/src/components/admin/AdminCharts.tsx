import { formatKES } from '../../data/books';

interface OrderItemForChart {
  baseSubtotalKes: number;
  status: string;
  provider: string;
  createdAt: string;
}

interface BookForChart {
  category: string;
}

export function RevenueTrendChart({ orders }: { orders: OrderItemForChart[] }) {
  const days: { key: string; label: string; revenueKes: number; count: number }[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { weekday: 'short' });
    days.push({ key, label, revenueKes: 0, count: 0 });
  }

  for (const order of orders) {
    const dayKey = (order.createdAt || '').slice(0, 10);
    const bucket = days.find((d) => d.key === dayKey);
    if (bucket) {
      bucket.count += 1;
      if (order.status === 'PAID') {
        bucket.revenueKes += Number(order.baseSubtotalKes || 0);
      }
    }
  }

  const maxRevenue = Math.max(100, ...days.map((d) => d.revenueKes));
  const totalWeekRevenue = days.reduce((s, d) => s + d.revenueKes, 0);

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#6E6E73]">7-Day Revenue Trend</p>
          <h3 className="font-serif text-xl font-semibold text-[#1D1D1F] mt-0.5">
            {formatKES(totalWeekRevenue)}
          </h3>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#FFF0F0] text-[#C40007]">
          Paid KES
        </span>
      </div>

      <div className="h-44 flex items-end justify-between gap-2 sm:gap-3 pt-4 border-b border-black/[0.06] pb-2">
        {days.map((day) => {
          const heightPct = Math.max(6, Math.round((day.revenueKes / maxRevenue) * 100));
          return (
            <div key={day.key} className="flex-1 flex flex-col items-center gap-2 group h-full justify-end">
              <div className="relative w-full flex justify-center items-end h-full">
                <div
                  title={`${day.label}: ${formatKES(day.revenueKes)} (${day.count} orders)`}
                  style={{ height: `${heightPct}%` }}
                  className={`w-full max-w-[36px] rounded-t-lg transition-all duration-300 ${
                    day.revenueKes > 0
                      ? 'bg-gradient-to-t from-[#C40007] to-[#FF1E26] group-hover:brightness-110 shadow-xs'
                      : 'bg-[#F5F5F7]'
                  }`}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 sm:gap-3 text-[11px] text-[#6E6E73]">
        {days.map((day) => (
          <div key={day.key} className="flex-1 text-center">
            <div className="font-medium text-[#1D1D1F]">{day.label}</div>
            <div className="tabular-nums">{day.count} ord</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PaymentSplitDonut({ orders }: { orders: OrderItemForChart[] }) {
  const paidCount = orders.filter((o) => o.status === 'PAID').length;
  const pendingCount = orders.filter((o) => o.status === 'PENDING').length;
  const otherCount = Math.max(0, orders.length - paidCount - pendingCount);
  const total = Math.max(1, orders.length);

  const mpesaCount = orders.filter((o) => o.provider === 'MPESA_DARAJA').length;
  const flwCount = orders.filter((o) => o.provider === 'FLUTTERWAVE').length;

  const paidPct = Math.round((paidCount / total) * 100);
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const paidStroke = (paidPct / 100) * circumference;

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 sm:p-6 space-y-5">
      <div>
        <p className="text-xs font-medium text-[#6E6E73]">Conversion &amp; Gateways</p>
        <h3 className="font-serif text-xl font-semibold text-[#1D1D1F] mt-0.5">
          Order Health
        </h3>
      </div>

      <div className="flex items-center gap-6">
        <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
          <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="#F5F5F7"
              strokeWidth="12"
            />
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="#F40009"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${paidStroke} ${circumference}`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-serif text-xl font-semibold text-[#1D1D1F] tabular-nums">
              {orders.length === 0 ? '0%' : `${paidPct}%`}
            </span>
            <span className="text-[10px] text-[#6E6E73]">Paid</span>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[#1D1D1F]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F40009]" />
              Paid Orders
            </span>
            <span className="font-semibold tabular-nums">{paidCount}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[#515154]">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              Pending
            </span>
            <span className="font-semibold tabular-nums">{pendingCount}</span>
          </div>
          {otherCount > 0 && (
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[#515154]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D2D2D7]" />
                Other
              </span>
              <span className="font-semibold tabular-nums">{otherCount}</span>
            </div>
          )}

          <div className="pt-2 border-t border-black/[0.06] flex items-center justify-between text-[11px] text-[#6E6E73]">
            <span>M-Pesa: {mpesaCount}</span>
            <span>Flutterwave: {flwCount}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CategoryBreakdownChart({ books }: { books: BookForChart[] }) {
  const counts: Record<string, number> = {};
  for (const b of books) {
    const key = b.category || 'Uncategorized';
    counts[key] = (counts[key] || 0) + 1;
  }
  const entries = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const maxCount = Math.max(1, ...entries.map(([, c]) => c));

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 sm:p-6 space-y-4">
      <div>
        <p className="text-xs font-medium text-[#6E6E73]">Catalog Distribution</p>
        <h3 className="font-serif text-xl font-semibold text-[#1D1D1F] mt-0.5">
          Books by Category
        </h3>
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-[#6E6E73] py-4">Add books to see category distribution.</p>
      ) : (
        <div className="space-y-3">
          {entries.map(([cat, count]) => {
            const widthPct = Math.round((count / maxCount) * 100);
            return (
              <div key={cat} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#1D1D1F] truncate">{cat}</span>
                  <span className="text-[#6E6E73] tabular-nums">{count}</span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#F5F5F7] overflow-hidden">
                  <div
                    style={{ width: `${widthPct}%` }}
                    className="h-full rounded-full bg-gradient-to-r from-[#C40007] to-[#FF1E26]"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function BehaviorBarChart({
  eventBreakdown,
}: {
  eventBreakdown: Record<string, number>;
}) {
  const entries = Object.entries(eventBreakdown).sort((a, b) => b[1] - a[1]);
  const maxVal = Math.max(1, ...entries.map(([, v]) => v));

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 sm:p-6 space-y-4">
      <div>
        <p className="text-xs font-medium text-[#6E6E73]">Reader Engagement</p>
        <h3 className="font-serif text-xl font-semibold text-[#1D1D1F] mt-0.5">
          Behavior Funnel
        </h3>
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-[#6E6E73] py-4">No reader behavior events recorded yet.</p>
      ) : (
        <div className="space-y-3">
          {entries.map(([eventType, count]) => {
            const widthPct = Math.round((count / maxVal) * 100);
            return (
              <div key={eventType} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[#1D1D1F]">{eventType}</span>
                  <span className="font-semibold text-[#C40007] tabular-nums">{count}</span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#F5F5F7] overflow-hidden">
                  <div
                    style={{ width: `${widthPct}%` }}
                    className="h-full rounded-full bg-[#F40009]"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
