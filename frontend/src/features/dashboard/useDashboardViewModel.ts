import { useCallback, useEffect, useMemo, useState } from "react";
import { apiGet, apiPut } from "../../api/client";
import type { Product } from "../../lib/inventory";
import type { DashboardAlert, DashboardData } from "./types";

type AlertStatus = { label: string; tone: "slate" | "red" | "emerald" };

const DELETED_PRODUCT = "(deleted product)";

function matchesQuery(name: string, query: string) {
  const normalized = query.trim().toLowerCase();
  return normalized === "" || name.toLowerCase().includes(normalized);
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function useDashboardViewModel() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lowQuery, setLowQuery] = useState("");
  const [alertQuery, setAlertQuery] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await apiGet<DashboardData>("/dashboard"));
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiGet<DashboardData>("/dashboard")
      .then((loaded) => {
        if (active) setData(loaded);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });

    return () => {
      active = false;
    };
  }, []);

  const stillLowIds = useMemo(
    () => new Set((data?.low_stock ?? []).map((product) => product.id)),
    [data],
  );

  const lowVisible = useMemo(
    () =>
      (data?.low_stock ?? [])
        .filter((product) => matchesQuery(product.name, lowQuery))
        .sort((a, b) => a.stock_quantity - b.stock_quantity),
    [data, lowQuery],
  );

  const alertsVisible = useMemo(
    () => (data?.recent_alerts ?? []).filter((alert) => matchesQuery(alert.product_name, alertQuery)),
    [data, alertQuery],
  );

  const lowCount = data?.low_stock.length ?? 0;
  const failedCount = data?.orders_by_status.failed ?? 0;
  const totalOrders = Object.values(data?.orders_by_status ?? {}).reduce(
    (sum, count) => sum + count,
    0,
  );
  const statusEntries = Object.entries(data?.orders_by_status ?? {});
  const attention = [
    lowCount > 0 ? `${plural(lowCount, "product")} to restock` : null,
    failedCount > 0 ? plural(failedCount, "failed order") : null,
  ]
    .filter(Boolean)
    .join(" · ");

  function alertStatus(alert: DashboardAlert): AlertStatus {
    if (alert.product_name === DELETED_PRODUCT) {
      return { label: "Deleted product", tone: "slate" };
    }
    return stillLowIds.has(alert.product_id)
      ? { label: "Still low", tone: "red" }
      : { label: "Restocked", tone: "emerald" };
  }

  async function restockProduct(product: Product, stockQuantity: number) {
    await apiPut(`/products/${product.id}`, {
      name: product.name,
      stock_quantity: stockQuantity,
      low_stock_threshold: product.low_stock_threshold,
    });
    setNotice(`${product.name} stock updated.`);
    await load();
  }

  return {
    data,
    error,
    notice,
    lowQuery,
    alertQuery,
    lowVisible,
    alertsVisible,
    lowCount,
    failedCount,
    totalOrders,
    statusEntries,
    attention,
    setLowQuery,
    setAlertQuery,
    alertStatus,
    restockProduct,
  };
}
