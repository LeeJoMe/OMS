import type { Product } from "../../lib/inventory";

export type DashboardAlert = {
  id: string;
  product_id: string;
  product_name: string;
  resulting_stock: number;
  threshold: number;
  created_at: string;
};

export type DashboardData = {
  product_count: number;
  low_stock: Product[];
  orders_by_status: Record<string, number>;
  recent_orders: { id: string; status: string }[];
  recent_alerts: DashboardAlert[];
};
