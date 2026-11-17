export type Product = {
  id: string;
  name: string;
  stock_quantity: number;
  low_stock_threshold: number;
};

export type StockStatus = "ok" | "low" | "out";
export type StatusFilter = "all" | StockStatus;

// Out: no stock left. Low: strictly below the threshold (FR-07). Otherwise: in stock.
export function stockStatus(p: Pick<Product, "stock_quantity" | "low_stock_threshold">): StockStatus {
  if (p.stock_quantity === 0) return "out";
  if (p.stock_quantity < p.low_stock_threshold) return "low";
  return "ok";
}

export function filterProducts(products: Product[], query: string, filter: StatusFilter): Product[] {
  const q = query.trim().toLowerCase();
  return products.filter(
    (p) =>
      (filter === "all" || stockStatus(p) === filter) &&
      (q === "" || p.name.toLowerCase().includes(q)),
  );
}

// Width of the stock bar, 0 to 100. The scale is at least twice the threshold,
// so a product exactly at its threshold sits near the middle of the bar.
export function stockPercent(p: Pick<Product, "stock_quantity" | "low_stock_threshold">): number {
  const scale = Math.max(p.stock_quantity, p.low_stock_threshold * 2, 1);
  return Math.round((p.stock_quantity / scale) * 100);
}