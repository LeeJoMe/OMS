export type OrderStatus = "pending" | "processing" | "processed" | "failed";

export type Order = {
  id: string;
  status: OrderStatus;
  created_at: string;
  failure?: { code: string; message: string } | null;
};

export type OrderFeedback = { tone: "success" | "error"; text: string };
