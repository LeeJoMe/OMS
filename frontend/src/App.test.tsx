import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import App from "./App";

vi.mock("./pages/DashboardPage", () => ({ default: () => null }));

describe("App", () => {
  it("shows navigation to all four pages", () => {
    render(<App />);
    for (const name of ["Dashboard", "Products", "Orders", "Alerts"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
  });
});
