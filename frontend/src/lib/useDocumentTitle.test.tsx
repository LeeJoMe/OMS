import { render } from "@testing-library/react";
import { describe, it, expect, afterEach } from "vitest";
import { useDocumentTitle } from "./useDocumentTitle";

function Probe({ page }: { page?: string }) {
  useDocumentTitle(page);
  return null;
}

afterEach(() => {
  document.title = "";
});

describe("useDocumentTitle", () => {
  it("shows the page name followed by the app name", () => {
    render(<Probe page="Orders" />);
    expect(document.title).toBe("Orders · OMS");
  });

  it("shows just the app name when no page is given", () => {
    render(<Probe />);
    expect(document.title).toBe("OMS");
  });
});