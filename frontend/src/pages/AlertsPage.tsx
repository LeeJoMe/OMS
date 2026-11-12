import { useEffect, useMemo, useState } from "react";
import { apiGet } from "../api/client";
import { Badge, Card, EmptyState, Loading, Notice, PageHeader, type BadgeTone } from "../components/ui";
import { stockStatus, type Product, type StockStatus } from "../lib/inventory";

type Alert = {
  id: string;
  product_id: string;
  product_name: string;
  resulting_stock: number;
  threshold: number;
  created_at: string;
};

const STATUS_LABEL: Record<StockStatus, string> = {
  ok: "In stock",
  low: "Low stock",
  out: "Out of stock",
};

const STATUS_TONE: Record<StockStatus, BadgeTone> = {
  ok: "emerald",
  low: "amber",
  out: "red",
};

// Says what happened to a recorded alert, using the product's current stock.
function historyStatus(alert: Alert, productById: Map<string, Product>): { label: string; tone: BadgeTone } {
  const product = productById.get(alert.product_id);
  if (!product) return { label: "Deleted product", tone: "slate" };
  return stockStatus(product) === "ok"
    ? { label: "Restocked", tone: "emerald" }
    : { label: "Still low", tone: "red" };
}

export default function AlertsPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([apiGet<Product[]>("/products"), apiGet<Alert[]>("/alerts")])
      .then(([p, a]) => {
        setProducts(p);
        setAlerts(a);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  // Live view: products below their threshold right now, lowest stock first.
  const needsRestock = useMemo(
    () =>
      (products ?? [])
        .filter((p) => stockStatus(p) !== "ok")
        .sort((a, b) => a.stock_quantity - b.stock_quantity),
    [products],
  );

  const productById = useMemo(
    () => new Map((products ?? []).map((p) => [p.id, p])),
    [products],
  );

  if (error) return <Notice role="alert" tone="error">{error}</Notice>;
  if (!products || !alerts) return <Loading>Loading alerts…</Loading>;

  return (
    <>
      <PageHeader
        title="Alerts"
        description="What needs restocking now, and the history of alerts recorded when orders were processed."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Needs restocking now">
          {needsRestock.length === 0 ? (
            <EmptyState>Everything is above its threshold.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {needsRestock.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{p.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.stock_quantity} left (threshold {p.low_stock_threshold})
                    </p>
                  </div>
                  <Badge tone={STATUS_TONE[stockStatus(p)]}>{STATUS_LABEL[stockStatus(p)]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Alert history">
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Recorded when an order left stock below its threshold. History is kept after restocking.
          </p>
          {alerts.length === 0 ? (
            <EmptyState>No alerts have been recorded yet.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {alerts.map((a) => {
                const status = historyStatus(a, productById);
                return (
                  <li key={a.id} className="py-3">
                    <div className="flex items-center justify-between gap-4">
                      <p className="truncate text-sm font-medium">{a.product_name}</p>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Dropped to {a.resulting_stock} (threshold {a.threshold}) ·{" "}
                      {new Date(a.created_at).toLocaleString()}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}