import { useEffect, useState, type FormEvent } from "react";
import { apiGet, apiPost } from "../api/client";

export type Product = {
  id: string;
  name: string;
  stock_quantity: number;
  low_stock_threshold: number;
};

const EMPTY_FORM = { name: "", stock_quantity: "0", low_stock_threshold: "0" };

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    apiGet<Product[]>("/products")
      .then(setProducts)
      .catch((e: Error) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiPost("/products", {
        name: form.name,
        stock_quantity: Number(form.stock_quantity),
        low_stock_threshold: Number(form.low_stock_threshold),
      });
      setForm(EMPTY_FORM);
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!products && error) return <p role="alert">{error}</p>;
  if (!products) return <p>Loading products…</p>;

  return (
    <section>
      <h1>Products</h1>
      {error && <p role="alert">{error}</p>}

      <form onSubmit={handleCreate}>
        <label>
          Name
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </label>
        <label>
          Stock
          <input type="number" min={0} step={1} value={form.stock_quantity}
            onChange={(e) => setForm({ ...form, stock_quantity: e.target.value })} />
        </label>
        <label>
          Low-stock threshold
          <input type="number" min={0} step={1} value={form.low_stock_threshold}
            onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })} />
        </label>
        <button type="submit">Add product</button>
      </form>

      <ul>
        {products.map((p) => (
          <li key={p.id}>
            {p.name}: {p.stock_quantity} in stock (alert below {p.low_stock_threshold})
          </li>
        ))}
      </ul>
    </section>
  );
}