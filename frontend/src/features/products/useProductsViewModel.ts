import { useCallback, useEffect, useMemo, useState } from "react";
import { apiDelete, apiGet, apiPost, apiPut } from "../../api/client";
import {
  filterProducts,
  stockStatus,
  type Product,
  type StatusFilter,
} from "../../lib/inventory";
import type { ProductDraft } from "./types";

type ProductForm = {
  name: string;
  stock_quantity: string;
  low_stock_threshold: string;
};

const EMPTY_FORM: ProductForm = {
  name: "",
  stock_quantity: "0",
  low_stock_threshold: "0",
};

function fetchProducts() {
  return apiGet<Product[]>("/products");
}

export function useProductsViewModel() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setProducts(await fetchProducts());
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchProducts()
      .then((loaded) => {
        if (active) setProducts(loaded);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });

    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(() => {
    const result: Record<StatusFilter, number> = { all: 0, ok: 0, low: 0, out: 0 };
    for (const product of products ?? []) {
      result.all++;
      result[stockStatus(product)]++;
    }
    return result;
  }, [products]);

 // this shows the list of products that match the search query and filter, 
 // and is updated whenever products, query, or filter changes        
  const visibleProducts = useMemo(
    () => filterProducts(products ?? [], query, filter),
    [products, query, filter],
  );

  function updateForm<K extends keyof ProductForm>(field: K, value: ProductForm[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function createProduct() {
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

  async function saveProduct(id: string, draft: ProductDraft) {
    setSaving(true);
    setRowError(null);
    try {
      await apiPut(`/products/${id}`, draft);
      setEditingId(null);
      await load();
    } catch (err) {
      setRowError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteProduct(id: string) {
    setDeletingId(id);
    setDeleteError(null);
    try {
      await apiDelete(`/products/${id}`);
      if (editingId === id) setEditingId(null);
      await load();
    } catch (err) {
      setDeleteError((err as Error).message);
    } finally {
      setDeletingId(null);
    }
  }

  return {
    products,
    form,
    error,
    query,
    filter,
    counts,
    visibleProducts,
    editingId,
    saving,
    rowError,
    deletingId,
    deleteError,
    setQuery,
    setFilter,
    updateForm,
    createProduct,
    startEdit,
    cancelEdit,
    saveProduct,
    deleteProduct,
  };
}
