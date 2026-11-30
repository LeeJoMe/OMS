import { useState, type FormEvent } from "react";
import {
  Button, Card, EmptyState, Field, Loading, Notice, PageHeader, inputClass,
} from "../components/ui";
import { ProductRow } from "../components/ProductRow";
import { type StatusFilter } from "../lib/inventory";
import { useProductsViewModel } from "../features/products/useProductsViewModel";

export type { Product } from "../lib/inventory";

const PAGE_SIZE = 25;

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
  const vm = useProductsViewModel();
  const [page, setPage] = useState(1);
  const { products, form, error, query, filter, counts, visibleProducts: visible,
    editingId, saving, rowError, deletingId, deleteError } = vm;

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    void vm.createProduct();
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
                  onChange={(e) => vm.updateForm("name", e.target.value)}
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
                  onChange={(e) => vm.updateForm("stock_quantity", e.target.value)}
                />
              </Field>
              <Field label="Low-stock threshold">
                <input
                  type="number"
                  min={0}
                  step={1}
                  className={inputClass}
                  value={form.low_stock_threshold}
                  onChange={(e) => vm.updateForm("low_stock_threshold", e.target.value)}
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
                  onChange={(e) => vm.setQuery(e.target.value)}
                />
              </div>

              <div role="group" aria-label="Filter by stock status" className="flex flex-wrap gap-2">
                {FILTERS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={filter === f}
                    onClick={() => vm.setFilter(f)}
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
              <>
                <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                  {visible
                    .slice(
                      (Math.min(page, Math.max(1, Math.ceil(visible.length / PAGE_SIZE))) - 1) * PAGE_SIZE,
                      Math.min(page, Math.max(1, Math.ceil(visible.length / PAGE_SIZE))) * PAGE_SIZE,
                    )
                    .map((p) => (
                      <ProductRow
                        key={p.id}
                        product={p}
                        editing={editingId === p.id}
                        saving={saving}
                        deleting={deletingId === p.id}
                        error={editingId === p.id ? rowError : null}
                        onEdit={() => vm.startEdit(p.id)}
                        onCancel={vm.cancelEdit}
                        onSave={(draft) => vm.saveProduct(p.id, draft)}
                        onDelete={() => vm.deleteProduct(p.id)}
                      />
                    ))}
                </ul>
                {visible.length > PAGE_SIZE && (
                  <div className="mt-4 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>
                      Page {Math.min(page, Math.ceil(visible.length / PAGE_SIZE))} of{" "}
                      {Math.ceil(visible.length / PAGE_SIZE)} ({visible.length} products)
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
                        disabled={page >= Math.ceil(visible.length / PAGE_SIZE)}
                        onClick={() => setPage((p) => Math.min(Math.ceil(visible.length / PAGE_SIZE), p + 1))}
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