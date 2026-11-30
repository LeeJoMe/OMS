import { useState, type FormEvent } from "react";
import {
  Button, Card, EmptyState, Field, Loading, Notice, PageHeader, StatusBadge, inputClass,
} from "../components/ui";
import { stockStatus } from "../lib/inventory";
import { useOrdersViewModel } from "../features/orders/useOrdersViewModel";
import type { Order, OrderStatus } from "../features/orders/types";

const PAGE_SIZE = 25;

// Only finished orders can be deleted. Open orders are still in the queue.
const DELETABLE: OrderStatus[] = ["processed", "failed"];

type OrderRowProps = {
  order: Order;
  confirming: boolean;
  deleting: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
};

function OrderRow({
  order, confirming, deleting, onAskDelete, onCancelDelete, onConfirmDelete,
}: OrderRowProps) {
  const shortId = order.id.slice(-6);
  const canDelete = DELETABLE.includes(order.status);

  const confirmText =
    order.status === "processed"
      ? `Delete order ${shortId}? Stock already taken for this order will not be restored.`
      : `Delete failed order ${shortId}?`;

  return (
    <li className="py-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-sm text-slate-500 dark:text-slate-400">
            Order {shortId}
          </span>
          <StatusBadge status={order.status} />
        </div>

        {!confirming &&
          (canDelete ? (
            <Button variant="danger" onClick={onAskDelete} aria-label={`Delete order ${shortId}`}>
              Delete
            </Button>
          ) : (
            <span
              className="text-xs text-slate-500 dark:text-slate-400"
              title="Open orders can't be deleted until processing finishes"
            >
              In progress
            </span>
          ))}
      </div>

      {order.status === "failed" && order.failure && (
        <p className="mt-2 text-sm text-red-600 dark:text-red-400">{order.failure.message}</p>
      )}

      {confirming && (
        <div className="mt-3 flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-red-900/60 dark:bg-red-950/40">
          <p className="text-sm text-red-700 dark:text-red-300">{confirmText}</p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onCancelDelete} disabled={deleting}>
              Keep
            </Button>
            <Button variant="danger" onClick={onConfirmDelete} disabled={deleting}>
              {deleting ? "Deleting…" : "Yes, delete"}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

export default function OrdersPage() {
  const vm = useOrdersViewModel();
  const [page, setPage] = useState(1);
  const {
    orders, products, productId, quantity, feedback, confirmingId, deletingId, deleteError,
    selectedOutOfStock, anyOrderable,
  } = vm;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void vm.placeOrder();
  }

  if (!orders) {
    return feedback?.tone === "error" ? (
      <Notice role="alert" tone="error">{feedback.text}</Notice>
    ) : (
      <Loading>Loading orders…</Loading>
    );
  }

  return (
    <>
      <PageHeader
        title="Orders"
        description="Orders are accepted immediately and processed in the background."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <Card title="Place an order">
            <form onSubmit={handleSubmit} className="space-y-4">
              {feedback && <Notice role="status" tone={feedback.tone}>{feedback.text}</Notice>}
              <Field label="Product">
                <select
                  className={inputClass}
                  value={productId}
                  onChange={(e) => vm.setProductId(e.target.value)}
                  disabled={products.length === 0}
                >
                  {products.map((p) => {
                    const out = stockStatus(p) === "out";
                    return (
                      <option key={p.id} value={p.id} disabled={out}>
                        {p.name}{out ? " (out of stock)" : ` (${p.stock_quantity} in stock)`}
                      </option>
                    );
                  })}
                </select>
              </Field>
              {!anyOrderable && products.length > 0 && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  Every product is out of stock. Restock a product before placing an order.
                </p>
              )}
              {selectedOutOfStock && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  This product is out of stock and can't be ordered.
                </p>
              )}
              <Field label="Quantity">
                <input
                  type="number"
                  min={1}
                  step={1}
                  className={inputClass}
                  value={quantity}
                  onChange={(e) => vm.setQuantity(e.target.value)}
                />
              </Field>
              <Button
                type="submit"
                className="w-full"
                disabled={!productId || selectedOutOfStock}
              >
                Place order
              </Button>
            </form>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card title="Recent orders">
            <div className="mb-2 flex justify-end">
              <Button
                variant="secondary"
                disabled={vm.refreshing}
                onClick={() => void vm.refreshOrders()}
              >
                {vm.refreshing ? "Refreshing..." : "Refresh statuses"}
              </Button>
            </div>

            {deleteError && (
              <div className="mb-4">
                <Notice role="alert" tone="error">{deleteError}</Notice>
              </div>
            )}

            {orders.length === 0 ? (
              <EmptyState>No orders yet.</EmptyState>
            ) : (
              <>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {orders
                    .slice(
                      (Math.min(page, Math.max(1, Math.ceil(orders.length / PAGE_SIZE))) - 1) * PAGE_SIZE,
                      Math.min(page, Math.max(1, Math.ceil(orders.length / PAGE_SIZE))) * PAGE_SIZE,
                    )
                    .map((o) => (
                      <OrderRow
                        key={o.id}
                        order={o}
                        confirming={confirmingId === o.id}
                        deleting={deletingId === o.id}
                        onAskDelete={() => vm.askDelete(o.id)}
                        onCancelDelete={vm.cancelDelete}
                        onConfirmDelete={() => void vm.deleteOrder(o.id)}
                      />
                    ))}
                </ul>
                {orders.length > PAGE_SIZE && (
                  <div className="mt-4 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>
                      Page {Math.min(page, Math.ceil(orders.length / PAGE_SIZE))} of{" "}
                      {Math.ceil(orders.length / PAGE_SIZE)} ({orders.length} orders)
                    </span>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={page >= Math.ceil(orders.length / PAGE_SIZE)}
                        onClick={() => setPage((p) => Math.min(Math.ceil(orders.length / PAGE_SIZE), p + 1))}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}