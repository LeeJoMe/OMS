import { describe, it, expect, vi, afterEach } from "vitest";
import { apiGet, apiPost, apiDelete } from "./client";

afterEach(() => vi.unstubAllGlobals());

describe("apiGet", () => {
  it("returns parsed JSON on success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify([{ id: "1" }]), { status: 200 })
    ));
    await expect(apiGet("/products")).resolves.toEqual([{ id: "1" }]);
  });

  it("uses the server's detail message when it is a string", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: "Product not found" }), { status: 404 })
    ));
    await expect(apiGet("/products/x")).rejects.toMatchObject({ message: "Product not found", status: 404 });
  });

  it("uses the first validation message for 422 responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: [{ msg: "Input should be greater than 0" }] }), { status: 422 })
    ));
    await expect(apiGet("/orders")).rejects.toThrow("Input should be greater than 0");
  });

  it("falls back to a status message when the body isn't JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("oops", { status: 500 })));
    await expect(apiGet("/products")).rejects.toThrow("Request failed (500)");
  });
});

describe("apiPost and apiDelete", () => {
  it("sends JSON on POST", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    await apiPost("/products", { name: "Mug" });
    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ name: "Mug" }));
  });

  it("handles 204 No Content on DELETE", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(apiDelete("/products/1")).resolves.toBeUndefined();
  });
});