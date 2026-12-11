import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useStore } from '../../context/StoreContext';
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

interface TopViewedBookForChart {
  bookId: string;
  title: string;
  count: number;
}

const EVENT_LABEL_MAP: Record<string, string> = {
  book_view: 'Book Views',
  add_to_cart: 'Add to Cart',
  wishlist_add: 'Wishlist',
  checkout_started: 'Checkout',
  purchase: 'Purchases',
  order_paid: 'Paid Orders',
  search: 'Searches',
  audio_preview: 'Audio Previews',
};

const BAR_PALETTE = ['#1E90FF', '#E11D48', '#F97316', '#2563EB', '#16A34A', '#8B5CF6'];

function formatEventLabel(raw: string): string {
  if (EVENT_LABEL_MAP[raw]) return EVENT_LABEL_MAP[raw];
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function useChartTheme() {
  const { theme } = useStore();
  const isDark = theme === 'dark';
  return {
    isDark,
    gridStroke: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)',
    axisTick: isDark ? '#9898A3' : '#6E6E73',
    tooltipBg: isDark ? '#1B1B24' : '#FFFFFF',
    tooltipBorder: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.1)',
    tooltipText: isDark ? '#F5F5F7' : '#1D1D1F',
    emptySlice: isDark ? '#272731' : '#EBEBEF',
    cursorFill: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)',
  };
}

export function RevenueTrendChart({ orders }: { orders: OrderItemForChart[] }) {
  const ct = useChartTheme();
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

  const totalWeekRevenue = days.reduce((s, d) => s + d.revenueKes, 0);
  const totalWeekOrders = days.reduce((s, d) => s + d.count, 0);

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#6E6E73]">7-Day Revenue Trend</p>
          <h3 className="font-serif text-xl font-semibold text-[#1D1D1F] mt-0.5 tabular-nums">
            {formatKES(totalWeekRevenue)}
          </h3>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#EAF4FF] text-[#1873CC] tabular-nums">
          {totalWeekOrders} {totalWeekOrders === 1 ? 'order' : 'orders'} · KES
        </span>
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={days} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="revenueAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#1E90FF" stopOpacity={0.32} />
                <stop offset="95%" stopColor="#1E90FF" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={ct.gridStroke} />
            <XAxis
              dataKey="label"
              tick={{ fill: ct.axisTick, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: ct.axisTick, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
              tickFormatter={(val: number) => (val >= 1000 ? `${(val / 1000).toFixed(1)}k` : `${val}`)}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: ct.tooltipBg,
                border: `1px solid ${ct.tooltipBorder}`,
                borderRadius: '12px',
                fontSize: '12px',
                color: ct.tooltipText,
                boxShadow: '0 12px 28px -8px rgba(0,0,0,0.2)',
              }}
              labelStyle={{ color: ct.axisTick, fontWeight: 600, marginBottom: '2px' }}
              formatter={(value: unknown, _name: unknown, props: { payload?: { count?: number } }) => [
                `${formatKES(Number(value || 0))} (${props?.payload?.count ?? 0} orders)`,
                'Paid Revenue',
              ]}
            />
            <Area
              type="monotone"
              dataKey="revenueKes"
              stroke="#1E90FF"
              strokeWidth={2.5}
              fill="url(#revenueAreaFill)"
              activeDot={{ r: 5, fill: '#1E90FF', stroke: '#FFFFFF', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function PaymentSplitDonut({ orders }: { orders: OrderItemForChart[] }) {
  const ct = useChartTheme();
  const paidCount = orders.filter((o) => o.status === 'PAID').length;
  const pendingCount = orders.filter((o) => o.status === 'PENDING').length;
  const otherCount = Math.max(0, orders.length - paidCount - pendingCount);
  const total = Math.max(1, orders.length);

  const mpesaCount = orders.filter((o) => o.provider === 'MPESA_DARAJA').length;
  const flwCount = orders.filter((o) => o.provider === 'FLUTTERWAVE').length;
  const paidPct = orders.length === 0 ? 0 : Math.round((paidCount / total) * 100);

  const slices =
    orders.length === 0
      ? [{ name: 'No Orders', value: 1, color: ct.emptySlice }]
      : [
          { name: 'Paid Orders', value: paidCount, color: '#1E90FF' },
          { name: 'Pending', value: pendingCount, color: '#F59E0B' },
          ...(otherCount > 0 ? [{ name: 'Cancelled / Failed', value: otherCount, color: '#94A3B8' }] : []),
        ].filter((s) => s.value > 0);

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 sm:p-6 space-y-4">
      <div>
        <p className="text-xs font-medium text-[#6E6E73]">Conversion &amp; Gateways</p>
        <h3 className="font-serif text-xl font-semibold text-[#1D1D1F] mt-0.5">
          Order Health
        </h3>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-5">
        <div className="relative w-36 h-36 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={slices}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={44}
                outerRadius={62}
                paddingAngle={slices.length > 1 ? 3 : 0}
                cornerRadius={6}
                stroke="none"
              >
                {slices.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              {orders.length > 0 && (
                <Tooltip
                  contentStyle={{
                    backgroundColor: ct.tooltipBg,
                    border: `1px solid ${ct.tooltipBorder}`,
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: ct.tooltipText,
                  }}
                />
              )}
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-serif text-xl font-semibold text-[#1D1D1F] tabular-nums">
              {paidPct}%
            </span>
            <span className="text-[10px] text-[#6E6E73]">Paid</span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[#1D1D1F]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1E90FF]" />
              Paid Orders
            </span>
            <span className="font-semibold text-[#1D1D1F] tabular-nums">{paidCount}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[#515154]">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              Pending
            </span>
            <span className="font-semibold text-[#1D1D1F] tabular-nums">{pendingCount}</span>
          </div>
          {otherCount > 0 && (
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[#515154]">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                Other
              </span>
              <span className="font-semibold text-[#1D1D1F] tabular-nums">{otherCount}</span>
            </div>
          )}

          <div className="pt-2.5 border-t border-black/[0.06] grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl bg-[#F5F5F7] px-2.5 py-1.5 flex items-center justify-between">
              <span className="text-[#6E6E73]">M-Pesa</span>
              <span className="font-semibold text-[#1D1D1F] tabular-nums">{mpesaCount}</span>
            </div>
            <div className="rounded-xl bg-[#F5F5F7] px-2.5 py-1.5 flex items-center justify-between">
              <span className="text-[#6E6E73]">Card</span>
              <span className="font-semibold text-[#1D1D1F] tabular-nums">{flwCount}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CategoryBreakdownChart({ books }: { books: BookForChart[] }) {
  const ct = useChartTheme();
  const counts: Record<string, number> = {};
  for (const b of books) {
    const key = b.category || 'Uncategorized';
    counts[key] = (counts[key] || 0) + 1;
  }
  const chartData = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([category, count]) => ({
      category,
      count,
    }));

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#6E6E73]">Catalog Distribution</p>
          <h3 className="font-serif text-xl font-semibold text-[#1D1D1F] mt-0.5">
            Books by Category
          </h3>
        </div>
        <span className="text-[11px] font-medium text-[#6E6E73] tabular-nums">
          {books.length} total
        </span>
      </div>

      {chartData.length === 0 ? (
        <p className="text-xs text-[#6E6E73] py-6">Add books to see category distribution.</p>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={ct.gridStroke} />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fill: ct.axisTick, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="category"
                width={98}
                tick={{ fill: ct.axisTick, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: ct.cursorFill }}
                contentStyle={{
                  backgroundColor: ct.tooltipBg,
                  border: `1px solid ${ct.tooltipBorder}`,
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: ct.tooltipText,
                }}
                formatter={(value: unknown) => [`${Number(value || 0)} books`, 'Catalog']}
              />
              <Bar dataKey="count" radius={[0, 8, 8, 0]} maxBarSize={22}>
                {chartData.map((entry, idx) => (
                  <Cell key={entry.category} fill={BAR_PALETTE[idx % BAR_PALETTE.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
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
  const ct = useChartTheme();
  const chartData = Object.entries(eventBreakdown)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([eventType, count]) => ({
      eventType,
      label: formatEventLabel(eventType),
      count,
    }));

  const totalEvents = chartData.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#6E6E73]">Reader Engagement</p>
          <h3 className="font-serif text-xl font-semibold text-[#1D1D1F] mt-0.5">
            Behavior Funnel
          </h3>
        </div>
        <span className="text-[11px] font-medium text-[#6E6E73] tabular-nums">
          {totalEvents} events
        </span>
      </div>

      {chartData.length === 0 ? (
        <p className="text-xs text-[#6E6E73] py-6">No reader behavior events recorded yet.</p>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={ct.gridStroke} />
              <XAxis
                dataKey="label"
                tick={{ fill: ct.axisTick, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                interval={0}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: ct.axisTick, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: ct.cursorFill }}
                contentStyle={{
                  backgroundColor: ct.tooltipBg,
                  border: `1px solid ${ct.tooltipBorder}`,
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: ct.tooltipText,
                }}
                formatter={(value: unknown) => [`${Number(value || 0)} events`, 'Activity']}
              />
              <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={36}>
                {chartData.map((entry, idx) => (
                  <Cell key={entry.eventType} fill={BAR_PALETTE[idx % BAR_PALETTE.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function TopViewedBooksChart({ books }: { books: TopViewedBookForChart[] }) {
  const ct = useChartTheme();
  const chartData = books.slice(0, 6).map((item) => ({
    title: item.title.length > 22 ? `${item.title.slice(0, 21)}…` : item.title,
    fullTitle: item.title,
    views: item.count,
  }));

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 sm:p-6 space-y-4">
      <div>
        <p className="text-xs font-medium text-[#6E6E73]">Reader Interest</p>
        <h3 className="font-serif text-lg font-semibold text-[#1D1D1F] mt-0.5">
          Most Viewed Books
        </h3>
      </div>

      {chartData.length === 0 ? (
        <p className="text-xs text-[#6E6E73] py-6">No book view data yet.</p>
      ) : (
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={ct.gridStroke} />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fill: ct.axisTick, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="title"
                width={126}
                tick={{ fill: ct.axisTick, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: ct.cursorFill }}
                contentStyle={{
                  backgroundColor: ct.tooltipBg,
                  border: `1px solid ${ct.tooltipBorder}`,
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: ct.tooltipText,
                }}
                labelFormatter={(_label, payload) =>
                  payload?.[0]?.payload?.fullTitle || String(_label)
                }
                formatter={(value: unknown) => [`${Number(value || 0)} views`, 'Views']}
              />
              <Bar dataKey="views" fill="#1E90FF" radius={[0, 8, 8, 0]} maxBarSize={20} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
