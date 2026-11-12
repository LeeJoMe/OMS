import { useEffect, useMemo, useState, type FormEvent } from "react";
import { apiDelete, apiGet, apiPost, apiPut } from "../api/client";
import {
  Button, Card, EmptyState, Field, Loading, Notice, PageHeader, inputClass,
} from "../components/ui";
import { ProductRow, type ProductDraft } from "../components/ProductRow";
import {
  filterProducts, stockStatus,
  type Product, type StatusFilter,
} from "../lib/inventory";

export type { Product } from "../lib/inventory";

const EMPTY_FORM = { name: "", stock_quantity: "0", low_stock_threshold: "0" };

const FILTERS: StatusFilter[] = ["all", "ok", "low", "out"];

const FILTER_LABEL: Record<StatusFilter, string> = {
  all: "All",
  ok: "In stock",
  low: "Low stock",
  out: "Out of stock",
};

// The search box needs extra left padding for the icon.
const searchInputClass = inputClass.replace("px-3", "pl-9 pr-3");

function chipClass(active: boolean) {
  return `inline-flex items-center rounded-full px-3 py-1.5 text-xs font-medium transition ${
    active
      ? "bg-indigo-600 text-white shadow-sm"
      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
  }`;
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");

  // Editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  // Deleting state
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = () =>
    apiGet<Product[]>("/products")
      .then(setProducts)
      .catch((e: Error) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  // Count of products in each status, shown on the filter chips.
  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { all: 0, ok: 0, low: 0, out: 0 };
    for (const p of products ?? []) {
      c.all++;
      c[stockStatus(p)]++;
    }
    return c;
  }, [products]);

  const visible = useMemo(
    () => filterProducts(products ?? [], query, filter),
    [products, query, filter],
  );

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiPost("/products", {
        name: form.name,
        stock_quantity: Number(form.stock_quantity),
        low_stock_threshold: Number(form.low_stock_threshold),
      });
      setForm(EMPTY_FORM);
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function startEdit(id: string) {
    setEditingId(id);
    setRowError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setRowError(null);
  }

  async function handleSave(id: string, draft: ProductDraft) {
    setSaving(true);
    setRowError(null);
    try {
      await apiPut(`/products/${id}`, draft);
      setEditingId(null);
      await load();
    } catch (err) {
      // Keep the editor open so the user can fix the value.
      setRowError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    setDeleteError(null);
    try {
      await apiDelete(`/products/${id}`);
      if (editingId === id) setEditingId(null);
      await load();
    } catch (err) {
      // 409 means an open order uses this product; the server's message explains why.
      setDeleteError((err as Error).message);
    } finally {
      setDeletingId(null);
    }
  }

  if (!products && error) return <Notice role="alert" tone="error">{error}</Notice>;
  if (!products) return <Loading>Loading products…</Loading>;

  const trimmedQuery = query.trim();

  return (
    <>
      <PageHeader
        title="Products"
        description="Track stock levels and see which products need restocking."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <Card title="Add product">
            <form onSubmit={handleCreate} className="space-y-4">
              {error && <Notice role="alert" tone="error">{error}</Notice>}
              <Field label="Name">
                <input
                  className={inputClass}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </Field>
              <Field label="Stock">
                <input
                  type="number"
                  min={0}
                  step={1}
                  className={inputClass}
                  value={form.stock_quantity}
                  onChange={(e) => setForm({ ...form, stock_quantity: e.target.value })}
                />
              </Field>
              <Field label="Low-stock threshold">
                <input
                  type="number"
                  min={0}
                  step={1}
                  className={inputClass}
                  value={form.low_stock_threshold}
                  onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })}
                />
              </Field>
              <Button type="submit" className="w-full">Add product</Button>
            </form>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card title="Inventory">
            <div className="flex flex-col gap-3">
              <div className="relative">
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
                  aria-label="Search products"
                  placeholder="Search by name…"
                  className={searchInputClass}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              <div role="group" aria-label="Filter by stock status" className="flex flex-wrap gap-2">
                {FILTERS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                    className={chipClass(filter === f)}
                  >
                    {FILTER_LABEL[f]}
                    <span className="ml-1.5 tabular-nums opacity-70">{counts[f]}</span>
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
              Showing {visible.length} of {products.length} products
            </p>

            {deleteError && (
              <div className="mt-4">
                <Notice role="alert" tone="error">{deleteError}</Notice>
              </div>
            )}

            {products.length === 0 ? (
              <EmptyState>No products yet. Add your first one using the form.</EmptyState>
            ) : visible.length === 0 ? (
              <EmptyState>
                {trimmedQuery
                  ? `No products match "${trimmedQuery}".`
                  : "No products in this category."}
              </EmptyState>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                {visible.map((p) => (
                  <ProductRow
                    key={p.id}
                    product={p}
                    editing={editingId === p.id}
                    saving={saving}
                    deleting={deletingId === p.id}
                    error={editingId === p.id ? rowError : null}
                    onEdit={() => startEdit(p.id)}
                    onCancel={cancelEdit}
                    onSave={(draft) => handleSave(p.id, draft)}
                    onDelete={() => handleDelete(p.id)}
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