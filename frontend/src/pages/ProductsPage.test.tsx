import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiDelete, apiGet, apiPost, apiPut } from "../api/client";
import ProductsPage from "./ProductsPage";

vi.mock("../api/client", () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));

const products = [
  { id: "1", name: "Mug", stock_quantity: 4, low_stock_threshold: 2 },   // in stock
  { id: "2", name: "Bag", stock_quantity: 1, low_stock_threshold: 3 },   // low
  { id: "3", name: "Vase", stock_quantity: 0, low_stock_threshold: 1 },  // out
];

const productList = () => within(screen.getByRole("list"));

beforeEach(() => {
  vi.mocked(apiGet).mockReset();
  vi.mocked(apiPost).mockReset();
  vi.mocked(apiPut).mockReset();
  vi.mocked(apiDelete).mockReset();
});

describe("ProductsPage inventory", () => {
  it("lists every product with its stock status", async () => {
    vi.mocked(apiGet).mockResolvedValue(products);
    render(<ProductsPage />);
    expect(await screen.findByText("Mug")).toBeInTheDocument();
    expect(productList().getByText("In stock")).toBeInTheDocument();
    expect(productList().getByText("Low stock")).toBeInTheDocument();
    expect(productList().getByText("Out of stock")).toBeInTheDocument();
  });

  it("filters the list as the user types in search", async () => {
    vi.mocked(apiGet).mockResolvedValue(products);
    render(<ProductsPage />);
    await screen.findByText("Mug");

    await userEvent.type(screen.getByRole("searchbox", { name: /search products/i }), "BAG");

    expect(screen.getByText("Bag")).toBeInTheDocument();
    expect(screen.queryByText("Mug")).not.toBeInTheDocument();
    expect(screen.queryByText("Vase")).not.toBeInTheDocument();
  });

  it("filters by stock status when a chip is clicked", async () => {
    vi.mocked(apiGet).mockResolvedValue(products);
    render(<ProductsPage />);
    await screen.findByText("Mug");

    await userEvent.click(screen.getByRole("button", { name: /^low stock/i }));

    expect(screen.getByText("Bag")).toBeInTheDocument();
    expect(screen.queryByText("Mug")).not.toBeInTheDocument();
    expect(screen.queryByText("Vase")).not.toBeInTheDocument();
  });

  it("explains when nothing matches the search", async () => {
    vi.mocked(apiGet).mockResolvedValue(products);
    render(<ProductsPage />);
    await screen.findByText("Mug");

    await userEvent.type(screen.getByRole("searchbox", { name: /search products/i }), "zzz");

    expect(screen.getByText(/No products match "zzz"/)).toBeInTheDocument();
  });

  it("creates a product with numeric fields and shows it in the inventory", async () => {
    const mug = products[0];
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
      }),
    );
    expect(await screen.findByText("Mug")).toBeInTheDocument();
  });

  it("shows the server's error message when loading fails", async () => {
    vi.mocked(apiGet).mockRejectedValue(new Error("Request failed (500)"));
    render(<ProductsPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Request failed (500)");
  });
});

describe("ProductsPage editing stock", () => {
  it("opens an editor pre-filled with the current values", async () => {
    vi.mocked(apiGet).mockResolvedValue(products);
    render(<ProductsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Edit Mug" }));

    const editor = within(screen.getByRole("form", { name: "Edit Mug" }));
    expect(editor.getByLabelText("Stock")).toHaveValue(4);
    expect(editor.getByLabelText("Low-stock threshold")).toHaveValue(2);
  });

  it("saves a new stock quantity and shows it in the list", async () => {
    const updated = { ...products[0], stock_quantity: 9 };
    vi.mocked(apiGet)
      .mockResolvedValueOnce(products)
      .mockResolvedValueOnce([updated, products[1], products[2]]);
    vi.mocked(apiPut).mockResolvedValue(updated);
    render(<ProductsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Edit Mug" }));

    const editor = within(screen.getByRole("form", { name: "Edit Mug" }));
    await userEvent.clear(editor.getByLabelText("Stock"));
    await userEvent.type(editor.getByLabelText("Stock"), "9");
    await userEvent.click(editor.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(apiPut).toHaveBeenCalledWith("/products/1", {
        name: "Mug", stock_quantity: 9, low_stock_threshold: 2,
      }),
    );
    expect(await screen.findByText("9")).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Edit Mug" })).not.toBeInTheDocument();
  });

  it("rejects a negative stock before sending anything", async () => {
    vi.mocked(apiGet).mockResolvedValue(products);
    render(<ProductsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Edit Mug" }));

    const editor = within(screen.getByRole("form", { name: "Edit Mug" }));
    await userEvent.clear(editor.getByLabelText("Stock"));
    await userEvent.type(editor.getByLabelText("Stock"), "-1");
    await userEvent.click(editor.getByRole("button", { name: "Save changes" }));

    expect(await editor.findByRole("alert")).toHaveTextContent("must be a whole number");
    expect(apiPut).not.toHaveBeenCalled();
  });

  it("keeps the editor open and shows the server's message when the save fails", async () => {
    vi.mocked(apiGet).mockResolvedValue(products);
    vi.mocked(apiPut).mockRejectedValue(new Error("Product not found"));
    render(<ProductsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Edit Mug" }));

    const editor = within(screen.getByRole("form", { name: "Edit Mug" }));
    await userEvent.click(editor.getByRole("button", { name: "Save changes" }));

    expect(await editor.findByRole("alert")).toHaveTextContent("Product not found");
    expect(screen.getByRole("form", { name: "Edit Mug" })).toBeInTheDocument();
  });

  it("closes the editor without saving when Cancel is clicked", async () => {
    vi.mocked(apiGet).mockResolvedValue(products);
    render(<ProductsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Edit Mug" }));

    const editor = within(screen.getByRole("form", { name: "Edit Mug" }));
    await userEvent.click(editor.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("form", { name: "Edit Mug" })).not.toBeInTheDocument();
    expect(apiPut).not.toHaveBeenCalled();
  });
});

describe("ProductsPage deleting products", () => {
  it("asks for confirmation before deleting", async () => {
    vi.mocked(apiGet).mockResolvedValue(products);
    render(<ProductsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete Mug" }));

    expect(screen.getByText(/can't be undone/i)).toBeInTheDocument();
    expect(apiDelete).not.toHaveBeenCalled();
  });

  it("deletes after confirmation and removes the product from the list", async () => {
    vi.mocked(apiGet)
      .mockResolvedValueOnce(products)
      .mockResolvedValueOnce([products[1], products[2]]);
    vi.mocked(apiDelete).mockResolvedValue(undefined);
    render(<ProductsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete Mug" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, delete" }));

    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith("/products/1"));
    await waitFor(() => expect(screen.queryByText("Mug")).not.toBeInTheDocument());
  });

  it("shows the server's reason when the product is still used by an open order", async () => {
    vi.mocked(apiGet).mockResolvedValue(products);
    vi.mocked(apiDelete).mockRejectedValue(
      new Error("Product is used by a pending or processing order"),
    );
    render(<ProductsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete Mug" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, delete" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("pending or processing order");
    expect(screen.getByText("Mug")).toBeInTheDocument();
  });

  it("keeps the product when the user chooses Keep", async () => {
    vi.mocked(apiGet).mockResolvedValue(products);
    render(<ProductsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete Mug" }));
    await userEvent.click(screen.getByRole("button", { name: "Keep" }));

    expect(apiDelete).not.toHaveBeenCalled();
    expect(screen.getByText("Mug")).toBeInTheDocument();
  });
});