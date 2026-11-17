import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiDelete, apiGet, apiPost } from "../api/client";
import OrdersPage from "./OrdersPage";

vi.mock("../api/client", () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiDelete: vi.fn(),
}));

const mug = { id: "p1", name: "Mug", stock_quantity: 4, low_stock_threshold: 2 };

const processed = { id: "111111aaaaaa", status: "processed", created_at: "" };
const failed = {
  id: "222222bbbbbb",
  status: "failed",
  created_at: "",
  failure: { code: "INSUFFICIENT_STOCK", message: "Not enough stock for Mug." },
};
const pending = { id: "333333cccccc", status: "pending", created_at: "" };

// The mocked server's current list of orders. Tests change it to simulate a delete.
let serverOrders: unknown[] = [];

beforeEach(() => {
  serverOrders = [];
  vi.mocked(apiGet).mockReset();
  vi.mocked(apiPost).mockReset();
  vi.mocked(apiDelete).mockReset();
  vi.mocked(apiGet).mockImplementation(async (path: string) =>
    path === "/orders" ? serverOrders : [mug],
  );
});

describe("OrdersPage", () => {
  it("shows each order's status and the failure reason", async () => {
    serverOrders = [failed];
    render(<OrdersPage />);
    expect(await screen.findByText("failed")).toBeInTheDocument();
    expect(screen.getByText(/Not enough stock for Mug/)).toBeInTheDocument();
  });

  it("places an order and reports that it was accepted", async () => {
    vi.mocked(apiPost).mockResolvedValue({ order_id: "abcdef123", status: "pending" });
    render(<OrdersPage />);
    await screen.findByRole("button", { name: /place order/i });

    await userEvent.click(screen.getByRole("button", { name: /place order/i }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith("/orders", { items: [{ product_id: "p1", quantity: 1 }] }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(/accepted and is pending/);
  });

  it("shows the server's error when an order is rejected", async () => {
    vi.mocked(apiPost).mockRejectedValue(new Error("Product not found: p1"));
    render(<OrdersPage />);
    await screen.findByRole("button", { name: /place order/i });
    await userEvent.click(screen.getByRole("button", { name: /place order/i }));
    expect(await screen.findByRole("status")).toHaveTextContent("Product not found: p1");
  });

  it("shows the server's error when loading fails", async () => {
    vi.mocked(apiGet).mockRejectedValue(new Error("Request failed (500)"));
    render(<OrdersPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Request failed (500)");
  });
});

describe("OrdersPage deleting orders", () => {
  it("offers Delete only for processed and failed orders", async () => {
    serverOrders = [processed, failed, pending];
    render(<OrdersPage />);

    expect(await screen.findByRole("button", { name: "Delete order aaaaaa" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete order bbbbbb" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete order cccccc" })).not.toBeInTheDocument();
    expect(screen.getByText("In progress")).toBeInTheDocument();
  });

  it("asks for confirmation before deleting and warns that stock is not restored", async () => {
    serverOrders = [processed];
    render(<OrdersPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete order aaaaaa" }));

    expect(screen.getByText(/stock already taken.*will not be restored/i)).toBeInTheDocument();
    expect(apiDelete).not.toHaveBeenCalled();
  });

  it("deletes after confirmation and removes the order from the list", async () => {
    serverOrders = [processed, failed];
    vi.mocked(apiDelete).mockImplementation(async () => {
      serverOrders = [failed];
    });
    render(<OrdersPage />);

    await userEvent.click(await screen.findByRole("button", { name: "Delete order aaaaaa" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, delete" }));

    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith("/orders/111111aaaaaa"));
    await waitFor(() => expect(screen.queryByText("Order aaaaaa")).not.toBeInTheDocument());
    expect(screen.getByText("Order bbbbbb")).toBeInTheDocument();
  });

  it("keeps the order when the user chooses Keep", async () => {
    serverOrders = [processed];
    render(<OrdersPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete order aaaaaa" }));
    await userEvent.click(screen.getByRole("button", { name: "Keep" }));

    expect(apiDelete).not.toHaveBeenCalled();
    expect(screen.getByText("Order aaaaaa")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Yes, delete" })).not.toBeInTheDocument();
  });

  it("shows the server's reason when the delete is refused", async () => {
    serverOrders = [processed];
    vi.mocked(apiDelete).mockRejectedValue(
      new Error("Order is still being processed and can't be deleted"),
    );
    render(<OrdersPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete order aaaaaa" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, delete" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("still being processed");
    expect(screen.getByText("Order aaaaaa")).toBeInTheDocument();
  });
});

describe("OrdersPage stock availability", () => {
  const inStock = { id: "p1", name: "Mug", stock_quantity: 4, low_stock_threshold: 2 };
  const outOfStock = { id: "p2", name: "Vase", stock_quantity: 0, low_stock_threshold: 1 };

  it("lists out-of-stock products as disabled options", async () => {
    vi.mocked(apiGet).mockImplementation(async (path: string) =>
      path === "/orders" ? [] : [inStock, outOfStock],
    );
    render(<OrdersPage />);
    const option = await screen.findByRole("option", { name: /Vase.*out of stock/ });
    expect(option).toBeDisabled();
    expect(screen.getByRole("option", { name: /Mug.*4 in stock/ })).toBeEnabled();
  });

  it("selects the first orderable product by default", async () => {
    vi.mocked(apiGet).mockImplementation(async (path: string) =>
      path === "/orders" ? [] : [outOfStock, inStock],
    );
    render(<OrdersPage />);
    await screen.findByRole("option", { name: /Vase/ });
    expect(screen.getByRole("combobox")).toHaveValue("p1");
  });

  it("disables Place order when every product is out of stock", async () => {
    vi.mocked(apiGet).mockImplementation(async (path: string) =>
      path === "/orders" ? [] : [outOfStock],
    );
    render(<OrdersPage />);
    expect(await screen.findByText(/Every product is out of stock/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /place order/i })).toBeDisabled();
  });
});