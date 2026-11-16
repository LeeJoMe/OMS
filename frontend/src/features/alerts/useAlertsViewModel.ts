import { useEffect, useMemo, useState } from "react";
import { apiGet } from "../../api/client";
import { stockStatus, type Product } from "../../lib/inventory";
import type { Alert } from "./types";

type HistoryStatus = { label: string; tone: "slate" | "emerald" | "red" };

export function useAlertsViewModel() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([apiGet<Product[]>("/products"), apiGet<Alert[]>("/alerts")])
      .then(([loadedProducts, loadedAlerts]) => {
        if (active) {
          setProducts(loadedProducts);
          setAlerts(loadedAlerts);
        }
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });

    return () => {
      active = false;
    };
  }, []);

  const productsToRestock = useMemo(
    () =>
      (products ?? [])
        .filter((product) => stockStatus(product) !== "ok")
        .sort((a, b) => a.stock_quantity - b.stock_quantity),
    [products],
  );

  const productById = useMemo(
    () => new Map((products ?? []).map((product) => [product.id, product])),
    [products],
  );

  function historyStatus(alert: Alert): HistoryStatus {
    const product = productById.get(alert.product_id);
    if (!product) return { label: "Deleted product", tone: "slate" };
    return stockStatus(product) === "ok"
      ? { label: "Restocked", tone: "emerald" }
      : { label: "Still low", tone: "red" };
  }

  return { products, alerts, error, productsToRestock, historyStatus };
}
