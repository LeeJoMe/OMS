import { Badge, Card, EmptyState, Loading, Notice, PageHeader, type BadgeTone } from "../components/ui";
import { stockStatus, type StockStatus } from "../lib/inventory";
import { useAlertsViewModel } from "../features/alerts/useAlertsViewModel";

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

export default function AlertsPage() {
  const { products, alerts, error, productsToRestock, historyStatus } = useAlertsViewModel();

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
          {productsToRestock.length === 0 ? (
            <EmptyState>Everything is above its threshold.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {productsToRestock.map((p) => (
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
                const status = historyStatus(a);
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