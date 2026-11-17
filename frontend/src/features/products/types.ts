import type { Product } from "../../lib/inventory";

export type ProductDraft = Omit<Product, "id">;
