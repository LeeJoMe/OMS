import { describe, it, expect } from "vitest";
import { filterProducts, stockPercent, stockStatus, type Product } from "./inventory";

const make = (name: string, stock: number, threshold: number): Product => ({
  id: name,
  name,
  stock_quantity: stock,
  low_stock_threshold: threshold,
});

describe("stockStatus", () => {
  it("is out when no stock is left", () => {
    expect(stockStatus({ stock_quantity: 0, low_stock_threshold: 3 })).toBe("out");
  });

  it("is low when strictly below the threshold", () => {
    expect(stockStatus({ stock_quantity: 3, low_stock_threshold: 5 })).toBe("low");
  });

  it("is in stock exactly at the threshold (FR-07 boundary)", () => {
    expect(stockStatus({ stock_quantity: 5, low_stock_threshold: 5 })).toBe("ok");
  });

  it("is in stock above the threshold", () => {
    expect(stockStatus({ stock_quantity: 9, low_stock_threshold: 5 })).toBe("ok");
  });
});

describe("filterProducts", () => {
  const products = [make("Mug", 4, 2), make("Bag", 1, 3), make("Vase", 0, 1)];

  it("returns everything with no query and the 'all' filter", () => {
    expect(filterProducts(products, "", "all")).toHaveLength(3);
  });

  it("matches names case-insensitively and ignores surrounding spaces", () => {
    expect(filterProducts(products, "  bAG ", "all").map((p) => p.name)).toEqual(["Bag"]);
  });

  it("filters by status", () => {
    expect(filterProducts(products, "", "low").map((p) => p.name)).toEqual(["Bag"]);
    expect(filterProducts(products, "", "out").map((p) => p.name)).toEqual(["Vase"]);
  });

  it("combines search and status", () => {
    expect(filterProducts(products, "mug", "low")).toEqual([]);
  });
});

describe("stockPercent", () => {
  it("is 0 when stock is empty", () => {
    expect(stockPercent({ stock_quantity: 0, low_stock_threshold: 3 })).toBe(0);
  });

  it("is 100 when stock is the largest value on the scale", () => {
    expect(stockPercent({ stock_quantity: 10, low_stock_threshold: 1 })).toBe(100);
  });

  it("never exceeds 100", () => {
    expect(stockPercent({ stock_quantity: 500, low_stock_threshold: 1 })).toBeLessThanOrEqual(100);
  });
});