import { render, screen, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiGet } from "../api/client";
import AlertsPage from "./AlertsPage";

vi.mock("../api/client", () => ({ apiGet: vi.fn() }));

const products = [
  { id: "1", name: "Mug", stock_quantity: 4, low_stock_threshold: 2 },   // in stock
  { id: "2", name: "Bag", stock_quantity: 1, low_stock_threshold: 3 },   // low
  { id: "3", name: "Vase", stock_quantity: 0, low_stock_threshold: 1 },  // out
];

const alerts = [
  {
    id: "a1", product_id: "1", product_name: "Mug",
    resulting_stock: 1, threshold: 2, created_at: "2026-11-10T10:00:00Z",
  },
  {
    id: "a2", product_id: "2", product_name: "Bag",
    resulting_stock: 1, threshold: 3, created_at: "2026-11-10T11:00:00Z",
  },
];

function mockApi(productList: unknown[], alertList: unknown[]) {
  vi.mocked(apiGet).mockImplementation(async (path: string) =>
    path === "/products" ? productList : alertList,
  );
}

// Finds a card by its title and returns queries scoped to that card.
async function card(title: string) {
  const heading = await screen.findByRole("heading", { name: title });
  return within(heading.closest("section")!);
}

beforeEach(() => {
  vi.mocked(apiGet).mockReset();
});

describe("AlertsPage", () => {
  it("lists products below their threshold right now", async () => {
    mockApi(products, alerts);
    render(<AlertsPage />);

    const needs = await card("Needs restocking now");
    expect(await needs.findByText("Bag")).toBeInTheDocument();
    expect(needs.getByText("Vase")).toBeInTheDocument();
    expect(needs.queryByText("Mug")).not.toBeInTheDocument();
  });

  it("shows an empty live list when everything is above threshold, even with old alerts", async () => {
    mockApi([products[0]], [alerts[0]]);
    render(<AlertsPage />);

    const needs = await card("Needs restocking now");
    expect(await needs.findByText("Everything is above its threshold.")).toBeInTheDocument();

    const history = await card("Alert history");
    expect(history.getByText("Restocked")).toBeInTheDocument();
  });

  it("marks history entries that are still low", async () => {
    mockApi(products, alerts);
    render(<AlertsPage />);

    const history = await card("Alert history");
    expect(await history.findByText("Still low")).toBeInTheDocument();
  });

  it("shows the server's error when loading fails", async () => {
    vi.mocked(apiGet).mockRejectedValue(new Error("Request failed (500)"));
    render(<AlertsPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Request failed (500)");
  });
});