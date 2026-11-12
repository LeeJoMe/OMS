import { useEffect, useState, type FormEvent } from "react";
import { apiDelete, apiGet, apiPost } from "../api/client";
import type { Product } from "./ProductsPage";
import {
  Button, Card, EmptyState, Field, Loading, Notice, PageHeader, StatusBadge, inputClass,
} from "../components/ui";
import { stockStatus } from "../lib/inventory";

type OrderStatus = "pending" | "processing" | "processed" | "failed";

type Order = {
  id: string;
  status: OrderStatus;
  created_at: string;
  failure?: { code: string; message: string } | null;
};

type Feedback = { tone: "success" | "error"; text: string };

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
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Only products with stock can be ordered. Out-of-stock items stay visible but disabled.
  const selectedProduct = products.find((p) => p.id === productId);
  const selectedOutOfStock = selectedProduct ? stockStatus(selectedProduct) === "out" : false;

  async function load() {
    const [o, p] = await Promise.all([apiGet<Order[]>("/orders"), apiGet<Product[]>("/products")]);
    setOrders(o);
    setProducts(p);
    // Pick the first orderable product, not an out-of-stock one.
    const firstOrderable = p.find((item) => stockStatus(item) !== "out");
    setProductId((current) => {
      const stillOrderable = p.some((item) => item.id === current && stockStatus(item) !== "out");
      return stillOrderable ? current : firstOrderable?.id ?? "";
    });
  }

  useEffect(() => {
    load().catch((e: Error) => setFeedback({ tone: "error", text: e.message }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiPost<{ order_id: string; status: string }>("/orders", {
        items: [{ product_id: productId, quantity: Number(quantity) }],
      });
      // FR-04: the API accepts the order; processing happens later.
      setFeedback({ tone: "success", text: `Order ${res.order_id} was accepted and is ${res.status}.` });
      await load();
    } catch (err) {
      setFeedback({ tone: "error", text: (err as Error).message });
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    setDeleteError(null);
    try {
      await apiDelete(`/orders/${id}`);
      setConfirmingId(null);
      await load();
    } catch (err) {
      // Keep the confirmation open so the user sees why the delete was refused.
      setDeleteError((err as Error).message);
    } finally {
      setDeletingId(null);
    }
  }

  if (!orders) {
    return feedback?.tone === "error" ? (
      <Notice role="alert" tone="error">{feedback.text}</Notice>
    ) : (
      <Loading>Loading orders…</Loading>
    );
  }

  const anyOrderable = products.some((p) => stockStatus(p) !== "out");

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
                  onChange={(e) => setProductId(e.target.value)}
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
                  onChange={(e) => setQuantity(e.target.value)}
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
                onClick={() =>
                  load().catch((e: Error) => setFeedback({ tone: "error", text: e.message }))
                }
              >
                Refresh statuses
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
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {orders.map((o) => (
                  <OrderRow
                    key={o.id}
                    order={o}
                    confirming={confirmingId === o.id}
                    deleting={deletingId === o.id}
                    onAskDelete={() => {
                      setConfirmingId(o.id);
                      setDeleteError(null);
                    }}
                    onCancelDelete={() => {
                      setConfirmingId(null);
                      setDeleteError(null);
                    }}
                    onConfirmDelete={() => handleDelete(o.id)}
                  />
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}