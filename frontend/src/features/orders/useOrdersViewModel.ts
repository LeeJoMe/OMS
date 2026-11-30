import { useCallback, useEffect, useState } from "react";
import { apiDelete, apiGet, apiPost } from "../../api/client";
import { stockStatus, type Product } from "../../lib/inventory";
import type { Order, OrderFeedback } from "./types";

export function useOrdersViewModel() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [feedback, setFeedback] = useState<OrderFeedback | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(() => Promise.all([
      apiGet<Order[]>("/orders"),
      apiGet<Product[]>("/products"),
    ]), []);

  const load = useCallback(async () => {
    const [loadedOrders, loadedProducts] = await loadData();
    setOrders(loadedOrders);
    setProducts(loadedProducts);

    const firstOrderable = loadedProducts.find((item) => stockStatus(item) !== "out");
    setProductId((current) => {
      const currentStillOrderable = loadedProducts.some(
        (item) => item.id === current && stockStatus(item) !== "out",
      );
      return currentStillOrderable ? current : firstOrderable?.id ?? "";
    });
  }, [loadData]);

  useEffect(() => {
    let active = true;
    loadData()
      .then(([loadedOrders, loadedProducts]) => {
        if (!active) return;
        setOrders(loadedOrders);
        setProducts(loadedProducts);
        const firstOrderable = loadedProducts.find((item) => stockStatus(item) !== "out");
        setProductId((current) => {
          const currentStillOrderable = loadedProducts.some(
            (item) => item.id === current && stockStatus(item) !== "out",
          );
          return currentStillOrderable ? current : firstOrderable?.id ?? "";
        });
      })
      .catch((err: Error) => {
        if (active) setFeedback({ tone: "error", text: err.message });
      });

    return () => {
      active = false;
    };
  }, [loadData]);

  const selectedProduct = products.find((product) => product.id === productId);
  const selectedOutOfStock = selectedProduct
    ? stockStatus(selectedProduct) === "out"
    : false;
  const anyOrderable = products.some((product) => stockStatus(product) !== "out");

  async function placeOrder() {
    setFeedback(null);
    try {
      const result = await apiPost<{ order_id: string; status: string }>("/orders", {
        items: [{ product_id: productId, quantity: Number(quantity) }],
      });
      setFeedback({
        tone: "success",
        text: `Order ${result.order_id} was accepted and is ${result.status}.`,
      });
      await load();
    } catch (err) {
      setFeedback({ tone: "error", text: (err as Error).message });
    }
  }

  async function refreshOrders() {
    setRefreshing(true);
    try {
      await load();
    } catch (err) {
      setFeedback({ tone: "error", text: (err as Error).message });
    } finally {
      setRefreshing(false);
    }
  }

  function askDelete(id: string) {
    setConfirmingId(id);
    setDeleteError(null);
  }

  function cancelDelete() {
    setConfirmingId(null);
    setDeleteError(null);
  }

  async function deleteOrder(id: string) {
    setDeletingId(id);
    setDeleteError(null);
    try {
      await apiDelete(`/orders/${id}`);
      setConfirmingId(null);
      await load();
    } catch (err) {
      setDeleteError((err as Error).message);
    } finally {
      setDeletingId(null);
    }
  }

  return {
    orders,
    products,
    productId,
    quantity,
    feedback,
    confirmingId,
    deletingId,
    deleteError,
    selectedOutOfStock,
    anyOrderable,
    setProductId,
    setQuantity,
    placeOrder,
    refreshing,
    refreshOrders,
    askDelete,
    cancelDelete,
    deleteOrder,
  };
}
