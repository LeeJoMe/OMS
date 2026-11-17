import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiGet, apiPut } from "../api/client";
import DashboardPage from "./DashboardPage";

vi.mock("../api/client", () => ({ apiGet: vi.fn(), apiPut: vi.fn() }));

const sample = {
  product_count: 2,
  low_stock: [
    { id: "p1", name: "Mug", stock_quantity: 0, low_stock_threshold: 2 },
    { id: "p2", name: "Shirt", stock_quantity: 1, low_stock_threshold: 4 },
  ],
  orders_by_status: { processed: 7, failed: 1 },
  recent_orders: [],
  recent_alerts: [
    { id: "a1", product_id: "p1", product_name: "Mug", resulting_stock: 0, threshold: 2, created_at: "2026-11-10T10:00:00Z" },
    { id: "a2", product_id: "p3", product_name: "Old Vase", resulting_stock: 1, threshold: 2, created_at: "2026-11-10T11:00:00Z" },
    { id: "a3", product_id: "p9", product_name: "(deleted product)", resulting_stock: 1, threshold: 2, created_at: "2026-11-10T12:00:00Z" },
  ],
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  );

// Returns queries limited to the card with this title.
async function card(title: string) {
  const heading = await screen.findByRole("heading", { name: title });
  return within(heading.closest("section")!);
}

beforeEach(() => {
  vi.mocked(apiGet).mockReset();
  vi.mocked(apiPut).mockReset();
});

describe("DashboardPage tiles", () => {
  it("shows each tile's value and links it to the page where you act on it", async () => {
    vi.mocked(apiGet).mockResolvedValue(sample);
    renderPage();

    const products = await screen.findByRole("link", { name: /^Products/ });
    expect(products).toHaveAttribute("href", "/products");
    expect(products).toHaveTextContent("2");

    expect(screen.getByRole("link", { name: /^Low stock/ })).toHaveAttribute("href", "/products");
    expect(screen.getByRole("link", { name: /^Orders/ })).toHaveAttribute("href", "/orders");
    expect(screen.getByRole("link", { name: /^Recent alerts/ })).toHaveAttribute("href", "/alerts");
  });

  it("shows an attention banner with the counts that need action", async () => {
    vi.mocked(apiGet).mockResolvedValue(sample);
    renderPage();
    expect(await screen.findByText(/2 products to restock · 1 failed order/)).toBeInTheDocument();
  });
});

describe("DashboardPage searchable lists", () => {
  it("filters low-stock products by name", async () => {
    vi.mocked(apiGet).mockResolvedValue(sample);
    renderPage();

    const low = await card("Low stock");
    await userEvent.type(low.getByRole("searchbox", { name: "Search low stock" }), "shirt");

    expect(low.getByRole("form", { name: "Restock Shirt" })).toBeInTheDocument();
    expect(low.queryByRole("form", { name: "Restock Mug" })).not.toBeInTheDocument();
  });

  it("filters alerts by product name", async () => {
    vi.mocked(apiGet).mockResolvedValue(sample);
    renderPage();

    const alerts = await card("Recent alerts");
    await userEvent.type(alerts.getByRole("searchbox", { name: "Search alerts" }), "vase");

    expect(alerts.getByText("Old Vase")).toBeInTheDocument();
    expect(alerts.queryByText("Mug")).not.toBeInTheDocument();
  });

  it("labels each alert by the product's current stock", async () => {
    vi.mocked(apiGet).mockResolvedValue(sample);
    renderPage();

    const alerts = await card("Recent alerts");
    expect(alerts.getByText("Still low")).toBeInTheDocument();
    expect(alerts.getByText("Restocked")).toBeInTheDocument();
    expect(alerts.getByText("Deleted product")).toBeInTheDocument();
  });

  it("links each order status to the orders page", async () => {
    vi.mocked(apiGet).mockResolvedValue(sample);
    renderPage();

    expect(await screen.findByRole("link", { name: /^failed/ })).toHaveAttribute("href", "/orders");
    expect(screen.getByRole("link", { name: /^processed/ })).toHaveAttribute("href", "/orders");
  });
});

describe("DashboardPage quick restock", () => {
  it("sets a new stock value and refreshes the dashboard", async () => {
    const after = { ...sample, low_stock: [sample.low_stock[1]] };
    vi.mocked(apiGet).mockResolvedValueOnce(sample).mockResolvedValueOnce(after);
    vi.mocked(apiPut).mockResolvedValue({});
    renderPage();

    const form = await screen.findByRole("form", { name: "Restock Mug" });
    const input = within(form).getByLabelText("New stock for Mug");
    await userEvent.clear(input);
    await userEvent.type(input, "5");
    await userEvent.click(within(form).getByRole("button", { name: "Set stock" }));

    await waitFor(() =>
      expect(apiPut).toHaveBeenCalledWith("/products/p1", {
        name: "Mug", stock_quantity: 5, low_stock_threshold: 2,
      }),
    );
    expect(await screen.findByText("Mug stock updated.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("form", { name: "Restock Mug" })).not.toBeInTheDocument(),
    );
  });

  it("rejects a negative value before sending anything", async () => {
    vi.mocked(apiGet).mockResolvedValue(sample);
    renderPage();

    const form = await screen.findByRole("form", { name: "Restock Mug" });
    const input = within(form).getByLabelText("New stock for Mug");
    await userEvent.clear(input);
    await userEvent.type(input, "-1");
    await userEvent.click(within(form).getByRole("button", { name: "Set stock" }));

    expect(await within(form).findByRole("alert")).toHaveTextContent("Enter a whole number");
    expect(apiPut).not.toHaveBeenCalled();
  });

  it("shows the server's reason inside the row when the update fails", async () => {
    vi.mocked(apiGet).mockResolvedValue(sample);
    vi.mocked(apiPut).mockRejectedValue(new Error("Product not found"));
    renderPage();

    const form = await screen.findByRole("form", { name: "Restock Mug" });
    await userEvent.click(within(form).getByRole("button", { name: "Set stock" }));

    expect(await within(form).findByRole("alert")).toHaveTextContent("Product not found");
  });
});

describe("DashboardPage states", () => {
  it("says so when nothing is low on stock and hides the banner", async () => {
    vi.mocked(apiGet).mockResolvedValue({
      ...sample,
      low_stock: [],
      orders_by_status: { processed: 3 },
    });
    renderPage();

    const low = await card("Low stock");
    expect(low.getByText("All products are above their thresholds.")).toBeInTheDocument();
    expect(screen.queryByText(/Needs your attention/)).not.toBeInTheDocument();
  });

  it("shows the server's error when loading fails", async () => {
    vi.mocked(apiGet).mockRejectedValue(new Error("Request failed (500)"));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Request failed (500)");
  });
});