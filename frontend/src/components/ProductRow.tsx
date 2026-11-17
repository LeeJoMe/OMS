import { useState, type FormEvent } from "react";
import { Badge, Button, Field, Notice, inputClass, type BadgeTone } from "./ui";
import {
  stockPercent, stockStatus, type Product, type StockStatus,
} from "../lib/inventory";
import type { ProductDraft } from "../features/products/types";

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

const BAR_CLASS: Record<StockStatus, string> = {
  ok: "bg-emerald-500",
  low: "bg-amber-500",
  out: "bg-red-500",
};

const WHOLE_NUMBER = /^\d+$/;

// Returns a message for the first invalid field, or null when the draft can be saved.
export function validateDraft(draft: { name: string; stock: string; threshold: string }): string | null {
  if (!draft.name.trim()) return "Name is required.";
  if (!WHOLE_NUMBER.test(draft.stock.trim())) return "Stock must be a whole number of 0 or more.";
  if (!WHOLE_NUMBER.test(draft.threshold.trim())) {
    return "Low-stock threshold must be a whole number of 0 or more.";
  }
  return null;
}

type EditFormProps = {
  product: Product;
  saving: boolean;
  error: string | null;
  onSave: (draft: ProductDraft) => void;
  onCancel: () => void;
};

function EditForm({ product, saving, error, onSave, onCancel }: EditFormProps) {
  const [name, setName] = useState(product.name);
  const [stock, setStock] = useState(String(product.stock_quantity));
  const [threshold, setThreshold] = useState(String(product.low_stock_threshold));
  const [validationError, setValidationError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const problem = validateDraft({ name, stock, threshold });
    setValidationError(problem);
    if (problem) return;
    onSave({
      name: name.trim(),
      stock_quantity: Number(stock),
      low_stock_threshold: Number(threshold),
    });
  }

  const message = validationError ?? error;

  return (
    <form
      noValidate
      aria-label={`Edit ${product.name}`}
      onSubmit={handleSubmit}
      className="mt-3 grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-3 dark:bg-slate-800/50"
    >
      <Field label="Name">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Stock">
        <input
          type="number"
          min={0}
          step={1}
          className={inputClass}
          value={stock}
          onChange={(e) => setStock(e.target.value)}
        />
      </Field>
      <Field label="Low-stock threshold">
        <input
          type="number"
          min={0}
          step={1}
          className={inputClass}
          value={threshold}
          onChange={(e) => setThreshold(e.target.value)}
        />
      </Field>

      {message && (
        <div className="sm:col-span-3">
          <Notice role="alert" tone="error">{message}</Notice>
        </div>
      )}

      <div className="flex justify-end gap-2 sm:col-span-3">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

export type ProductRowProps = {
  product: Product;
  editing: boolean;
  saving: boolean;
  deleting: boolean;
  error: string | null;
  onEdit: () => void;
  onCancel: () => void;
  onSave: (draft: ProductDraft) => void;
  onDelete: () => void;
};

export function ProductRow({
  product, editing, saving, deleting, error, onEdit, onCancel, onSave, onDelete,
}: ProductRowProps) {
  const status = stockStatus(product);
  const [confirming, setConfirming] = useState(false);

  return (
    <li className="py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{product.name}</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Alert below {product.low_stock_threshold}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
          {!editing && !confirming && (
            <>
              <Button variant="secondary" onClick={onEdit} aria-label={`Edit ${product.name}`}>
                Edit
              </Button>
              <Button variant="danger" onClick={() => setConfirming(true)} aria-label={`Delete ${product.name}`}>
                Delete
              </Button>
            </>
          )}
        </div>
      </div>

      {confirming && (
        <div className="mt-3 flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-red-900/60 dark:bg-red-950/40">
          <p className="text-sm text-red-700 dark:text-red-300">
            Delete {product.name}? This can't be undone.
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={deleting}>
              Keep
            </Button>
            <Button variant="danger" onClick={onDelete} disabled={deleting}>
              {deleting ? "Deleting…" : "Yes, delete"}
            </Button>
          </div>
        </div>
      )}

      {!editing && (
        <div className="mt-3 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${BAR_CLASS[status]}`}
              style={{ width: `${stockPercent(product)}%` }}
            />
          </div>
          <span className="w-12 text-right text-sm font-semibold tabular-nums">
            {product.stock_quantity}
          </span>
        </div>
      )}

      {editing && (
        <EditForm
          key={product.id}
          product={product}
          saving={saving}
          error={error}
          onSave={onSave}
          onCancel={onCancel}
        />
      )}
    </li>
  );
}