import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiGet, apiPost } from "../api/client";
import ProductsPage from "./ProductsPage";

vi.mock("../api/client", () => ({ apiGet: vi.fn(), apiPost: vi.fn() }));

const mug = { id: "1", name: "Mug", stock_quantity: 4, low_stock_threshold: 2 };

beforeEach(() => {
  vi.mocked(apiGet).mockReset();
  vi.mocked(apiPost).mockReset();
});

describe("ProductsPage", () => {
  it("shows loading, then the products", async () => {
    vi.mocked(apiGet).mockResolvedValue([mug]);
    render(<ProductsPage />);
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    expect(await screen.findByText(/Mug: 4 in stock/)).toBeInTheDocument();
  });

  it("creates a product with numeric fields and refreshes the list", async () => {
    vi.mocked(apiGet).mockResolvedValueOnce([]).mockResolvedValueOnce([mug]);
    vi.mocked(apiPost).mockResolvedValue(mug);
    render(<ProductsPage />);
    await screen.findByRole("button", { name: /add product/i });

    await userEvent.type(screen.getByLabelText("Name"), "Mug");
    await userEvent.clear(screen.getByLabelText("Stock"));
    await userEvent.type(screen.getByLabelText("Stock"), "4");
    await userEvent.click(screen.getByRole("button", { name: /add product/i }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith("/products", {
        name: "Mug", stock_quantity: 4, low_stock_threshold: 0,
      })
    );
    expect(await screen.findByText(/Mug: 4 in stock/)).toBeInTheDocument();
  });

  it("shows the server's error message when loading fails", async () => {
    vi.mocked(apiGet).mockRejectedValue(new Error("Request failed (500)"));
    render(<ProductsPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Request failed (500)");
  });
});