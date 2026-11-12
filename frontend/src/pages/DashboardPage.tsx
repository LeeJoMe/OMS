import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { apiGet, apiPut } from "../api/client";
import type { Product } from "./ProductsPage";
import {
  Badge, Button, Card, EmptyState, Loading, Notice, PageHeader, StatusBadge, inputClass,
  type BadgeTone,
} from "../components/ui";

type AlertRecord = {
  id: string;
  product_id: string;
  product_name: string;
  resulting_stock: number;
  threshold: number;
  created_at: string;
};

type Dashboard = {
  product_count: number;
  low_stock: Product[];
  orders_by_status: Record<string, number>;
  recent_orders: { id: string; status: string }[];
  recent_alerts: AlertRecord[];
};

type AlertStatus = { label: string; tone: BadgeTone };

const WHOLE_NUMBER = /^\d+$/;
const DELETED_PRODUCT = "(deleted product)";

const QUICK_LINK =
  "inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700";

const BANNER_LINK =
  "rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm transition hover:bg-amber-500";

const searchInputClass = inputClass.replace("px-3", "pl-9 pr-3");

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function matchesQuery(name: string, query: string) {
  const q = query.trim().toLowerCase();
  return q === "" || name.toLowerCase().includes(q);
}

type IconName = "products" | "alert" | "orders" | "bell";

const ICON_PATHS: Record<IconName, string> = {
  products:
    "M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9",
  alert:
    "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z",
  orders:
    "M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z",
  bell:
    "M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0",
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

const TILE_TONE = {
  indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
  sky: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
  red: "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300",
} as const;

type TileProps = {
  label: string;
  value: number;
  hint: string;
  to: string;
  icon: IconName;
  tone: keyof typeof TILE_TONE;
};

function StatTile({ label, value, hint, to, icon, tone }: TileProps) {
  return (
    <Link
      to={to}
      className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-start justify-between">
        <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${TILE_TONE[tone]}`}>
          <Icon name={icon} />
        </span>
        <span
          aria-hidden="true"
          className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500 dark:text-slate-600"
        >
          →
        </span>
      </div>
      <p className="mt-4 text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>
    </Link>
  );
}

function SearchBox({
  label, value, onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative mb-3">
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="currentColor"
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
      >
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
        />
      </svg>
      <input
        type="search"
        aria-label={label}
        placeholder={`${label}…`}
        className={searchInputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function RestockRow({
  product, onSaved,
}: {
  product: Product;
  onSaved: (name: string) => void;
}) {
  const [value, setValue] = useState(String(product.stock_quantity));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!WHOLE_NUMBER.test(value.trim())) {
      setError("Enter a whole number, 0 or more.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      // The API replaces the whole product, so send the name and threshold unchanged.
      await apiPut(`/products/${product.id}`, {
        name: product.name,
        stock_quantity: Number(value),
        low_stock_threshold: product.low_stock_threshold,
      });
      onSaved(product.name);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="py-3">
      <form
        aria-label={`Restock ${product.name}`}
        noValidate
        onSubmit={handleSubmit}
        className="flex flex-col gap-2"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{product.name}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {product.stock_quantity} left · alert below {product.low_stock_threshold}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={product.stock_quantity === 0 ? "red" : "amber"}>
              {product.stock_quantity === 0 ? "Out" : "Low"}
            </Badge>
            <label htmlFor={`restock-${product.id}`} className="sr-only">
              New stock for {product.name}
            </label>
            <input
              id={`restock-${product.id}`}
              type="number"
              min={0}
              step={1}
              className={`${inputClass} w-24`}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <Button type="submit" variant="secondary" disabled={saving}>
              {saving ? "Saving…" : "Set stock"}
            </Button>
          </div>
        </div>
        {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      </form>
    </li>
  );
}

function AlertRow({ alert, status }: { alert: AlertRecord; status: AlertStatus }) {
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{alert.product_name}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Dropped to {alert.resulting_stock} (threshold {alert.threshold}) ·{" "}
          {new Date(alert.created_at).toLocaleString()}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Badge tone={status.tone}>{status.label}</Badge>
        {status.label === "Still low" && (
          <Link
            to="/products"
            className="rounded-lg px-2.5 py-1 text-xs font-medium text-indigo-600 transition hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/10"
          >
            Restock
          </Link>
        )}
      </div>
    </li>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lowQuery, setLowQuery] = useState("");
  const [alertQuery, setAlertQuery] = useState("");

  const load = () =>
    apiGet<Dashboard>("/dashboard")
      .then(setData)
      .catch((e: Error) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  // Products still below threshold, used to label each alert in history.
  const stillLowIds = useMemo(
    () => new Set((data?.low_stock ?? []).map((p) => p.id)),
    [data],
  );

  const lowVisible = useMemo(
    () =>
      (data?.low_stock ?? [])
        .filter((p) => matchesQuery(p.name, lowQuery))
        .sort((a, b) => a.stock_quantity - b.stock_quantity),
    [data, lowQuery],
  );

  const alertsVisible = useMemo(
    () => (data?.recent_alerts ?? []).filter((a) => matchesQuery(a.product_name, alertQuery)),
    [data, alertQuery],
  );

  if (error) return <Notice role="alert" tone="error">{error}</Notice>;
  if (!data) return <Loading>Loading dashboard…</Loading>;

  const lowCount = data.low_stock.length;
  const failedCount = data.orders_by_status.failed ?? 0;
  const totalOrders = Object.values(data.orders_by_status).reduce((sum, n) => sum + n, 0);
  const statusEntries = Object.entries(data.orders_by_status);

  const attention = [
    lowCount > 0 ? `${plural(lowCount, "product")} to restock` : null,
    failedCount > 0 ? plural(failedCount, "failed order") : null,
  ]
    .filter(Boolean)
    .join(" · ");

  function alertStatus(a: AlertRecord): AlertStatus {
    if (a.product_name === DELETED_PRODUCT) return { label: "Deleted product", tone: "slate" };
    return stillLowIds.has(a.product_id)
      ? { label: "Still low", tone: "red" }
      : { label: "Restocked", tone: "emerald" };
  }

  function handleRestocked(name: string) {
    setNotice(`${name} stock updated.`);
    load();
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="What needs your attention, and where to act on it."
      />

      <div className="-mt-4 mb-8 flex flex-wrap gap-2">
        <Link to="/products" className={QUICK_LINK}>Add product</Link>
        <Link to="/orders" className={QUICK_LINK}>Place order</Link>
        <Link to="/alerts" className={QUICK_LINK}>View alerts</Link>
      </div>

      {notice && (
        <div className="mb-6">
          <Notice role="status" tone="success">{notice}</Notice>
        </div>
      )}

      {attention && (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900/60 dark:bg-amber-950/40">
          <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
            Needs your attention: {attention}
          </p>
          <div className="flex gap-2">
            {lowCount > 0 && <Link to="/products" className={BANNER_LINK}>Review stock</Link>}
            {failedCount > 0 && <Link to="/orders" className={BANNER_LINK}>Review orders</Link>}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Products"
          value={data.product_count}
          hint="In your catalog"
          to="/products"
          icon="products"
          tone="indigo"
        />
        <StatTile
          label="Low stock"
          value={lowCount}
          hint={lowCount === 0 ? "Everything is above threshold" : "Needs restocking"}
          to="/products"
          icon="alert"
          tone="amber"
        />
        <StatTile
          label="Orders"
          value={totalOrders}
          hint={failedCount > 0 ? `${failedCount} failed` : "None failed"}
          to="/orders"
          icon="orders"
          tone="sky"
        />
        <StatTile
          label="Recent alerts"
          value={data.recent_alerts.length}
          hint="Latest activity"
          to="/alerts"
          icon="bell"
          tone="red"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Low stock">
          <SearchBox label="Search low stock" value={lowQuery} onChange={setLowQuery} />
          {lowCount === 0 ? (
            <EmptyState>All products are above their thresholds.</EmptyState>
          ) : lowVisible.length === 0 ? (
            <EmptyState>No low-stock products match "{lowQuery.trim()}".</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {lowVisible.map((p) => (
                <RestockRow
                  key={`${p.id}-${p.stock_quantity}`}
                  product={p}
                  onSaved={handleRestocked}
                />
              ))}
            </ul>
          )}
        </Card>

        <Card title="Orders by status">
          {statusEntries.length === 0 ? (
            <EmptyState>No orders yet.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {statusEntries.map(([status, count]) => (
                <li key={status}>
                  <Link
                    to="/orders"
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <StatusBadge status={status} />
                    <span className="flex items-center gap-2 text-sm font-semibold tabular-nums">
                      {count}
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">→</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <Card title="Recent alerts">
          <SearchBox label="Search alerts" value={alertQuery} onChange={setAlertQuery} />
          {data.recent_alerts.length === 0 ? (
            <EmptyState>No alerts recorded yet.</EmptyState>
          ) : alertsVisible.length === 0 ? (
            <EmptyState>No alerts match "{alertQuery.trim()}".</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {alertsVisible.map((a) => (
                <AlertRow key={a.id} alert={a} status={alertStatus(a)} />
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}