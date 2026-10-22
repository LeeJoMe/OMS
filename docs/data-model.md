# OMS Data Model

**Project:** OMS — A Web-Based Inventory & Order Management System  
**Status:** Initial MongoDB data model aligned with the [requirements baseline](requirements.md)

## 1. Scope and design principles

The initial release supports one store and one inventory location. MongoDB stores products, orders, and low-stock alerts in separate collections. Orders embed their line items because those items are created and processed as one order; product and alert documents remain separate so inventory and alerts can be queried independently.

The model uses MongoDB `ObjectId` values for document identifiers and references. API and queue payloads serialize these values as strings. Timestamps are UTC. The application owns validation and referential integrity; MongoDB does not enforce foreign keys.

No separate customer collection or customer personal data is defined: the requirements do not specify which customer details must be collected. Payment, product pricing, multiple stores, and supplier records are outside the initial scope.

## 2. Collections

### `products`

One document represents a product and its stock at the single supported inventory location.

| Field | Type | Required | Constraints and purpose |
| --- | --- | --- | --- |
| `_id` | `ObjectId` | Yes | Stable product identifier. |
| `name` | `string` | Yes | Non-empty display name. |
| `stock_quantity` | `int` | Yes | Current on-hand quantity; non-negative whole number. |
| `low_stock_threshold` | `int` | Yes | Configured threshold; non-negative whole number. An alert is generated only when stock is less than this value. |
| `created_at` | `Date` | Yes | UTC creation time. |
| `updated_at` | `Date` | Yes | UTC time of the most recent product or inventory change. |

MongoDB's built-in unique `_id` index provides the unique product identifier required by FR-01. Product names are not unique unless a later product decision requires it.

Example:

```json
{
  "_id": { "$oid": "672000000000000000000001" },
  "name": "Canvas tote",
  "stock_quantity": 18,
  "low_stock_threshold": 5,
  "created_at": { "$date": "2026-01-15T09:00:00Z" },
  "updated_at": { "$date": "2026-01-15T09:00:00Z" }
}
```

### `orders`

One document represents a customer order and the asynchronous processing lifecycle. Line items are embedded so the exact requested quantities remain part of the order record.

| Field | Type | Required | Constraints and purpose |
| --- | --- | --- | --- |
| `_id` | `ObjectId` | Yes | Stable order identifier; also used in the queue event. |
| `items` | `array<object>` | Yes | At least one line item; each item has `product_id` (`ObjectId`) and `quantity` (positive whole number). |
| `status` | `string` | Yes | `pending`, `processing`, `processed`, or `failed`. New valid orders start as `pending`. |
| `processing_attempts` | `int` | Yes | Non-negative count of processing claims/attempts; initialized to zero. |
| `processing_started_at` | `Date` | No | UTC time of the current processing claim. Allows recovery of work abandoned after a worker failure. |
| `created_at` | `Date` | Yes | UTC order creation time. |
| `updated_at` | `Date` | Yes | UTC time of the most recent lifecycle change. |
| `processed_at` | `Date` | No | UTC time set only after successful inventory processing. |
| `failure` | `object` | No | Terminal failure details: stable `code`, safe-to-display `message`, and UTC `occurred_at`. Do not store credentials or unnecessary customer data. |

Each `product_id` references `products._id`. The API validates that quantities are positive whole numbers and rejects invalid orders before enqueueing them. Repeated product IDs in a request should be consolidated into a single line item before persistence so a product's stock is checked and updated once per order.

Example:

```json
{
  "_id": { "$oid": "672000000000000000000101" },
  "items": [
    {
      "product_id": { "$oid": "672000000000000000000001" },
      "quantity": 2
    }
  ],
  "status": "pending",
  "processing_attempts": 0,
  "created_at": { "$date": "2026-01-15T09:05:00Z" },
  "updated_at": { "$date": "2026-01-15T09:05:00Z" }
}
```

### `stock_alerts`

One document represents a low-stock alert created by a successfully processed order.

| Field | Type | Required | Constraints and purpose |
| --- | --- | --- | --- |
| `_id` | `ObjectId` | Yes | Stable alert identifier. |
| `product_id` | `ObjectId` | Yes | Reference to `products._id`. |
| `order_id` | `ObjectId` | Yes | Order whose successful stock update produced the alert. |
| `resulting_stock` | `int` | Yes | Product quantity after the order; non-negative whole number. |
| `threshold` | `int` | Yes | Threshold used when evaluating the alert. |
| `created_at` | `Date` | Yes | UTC alert creation time. |

An alert is created for each distinct product in a successfully processed order whose resulting stock is strictly below its threshold. Persisting the resulting quantity and threshold preserves the context even if the product is later changed. A unique compound index on `order_id` and `product_id` prevents duplicate alerts for the same order/product pair.

Example:

```json
{
  "_id": { "$oid": "672000000000000000000201" },
  "product_id": { "$oid": "672000000000000000000001" },
  "order_id": { "$oid": "672000000000000000000101" },
  "resulting_stock": 3,
  "threshold": 5,
  "created_at": { "$date": "2026-01-15T09:06:00Z" }
}
```

## 3. Relationships

```text
orders.items[].product_id ───────► products._id
stock_alerts.product_id ─────────► products._id
stock_alerts.order_id ───────────► orders._id
```

Deleting a product must not cascade-delete historical order items or alerts. Before deleting a product, the application should prevent deletion while it is referenced by an order that is not terminal, or apply an explicitly chosen historical-retention policy. Historical references may remain after product deletion; reads must handle a missing referenced product.

## 4. Order processing and consistency

1. Validate the complete order, including all referenced products, before enqueueing the order event. Persist the order as `pending`, then enqueue an event containing the order ID.
2. A queue worker atomically claims an order by changing `pending` to `processing`. A duplicate delivery must not claim or process an order already `processed` or `failed`. A stale `processing_started_at` may be reclaimed after the configured worker lease expires.
3. In one MongoDB transaction, verify every ordered product exists and has sufficient stock, decrement all product quantities, create the resulting low-stock alerts, and mark the order `processed`. If any product is missing or short of stock, make no inventory changes and mark the order `failed` with a useful failure code.
4. If the worker fails transiently before commit, leave inventory and alerts unchanged and allow queue retry/reclaim. Because inventory, alerts, and the terminal order status commit together, duplicate queue delivery cannot apply the same order twice.

The transaction requirement means deployment must use a MongoDB topology that supports multi-document transactions (for example, a properly configured MongoDB Atlas replica set). If the selected development tier cannot support transactions, that limitation must be resolved before implementation claims all-or-nothing multi-product processing; silently decrementing products one at a time would violate FR-05 and NFR-03.

## 5. Indexes

| Collection | Index | Purpose |
| --- | --- | --- |
| `products` | Unique `{ _id: 1 }` (built in) | Product lookup and identifier uniqueness. |
| `orders` | `{ created_at: -1 }` | Recent orders and dashboard query. |
| `orders` | `{ status: 1, created_at: -1 }` | Filtering orders by processing status. |
| `stock_alerts` | `{ created_at: -1 }` | Recent alert listing. |
| `stock_alerts` | `{ product_id: 1, created_at: -1 }` | Alert history for a product. |
| `stock_alerts` | Unique `{ order_id: 1, product_id: 1 }` | Prevent duplicate alerts from a repeated order event. |

## 6. Requirement traceability

| Data-model decision | Related requirements |
| --- | --- |
| Product quantity and threshold are non-negative integers | FR-01, FR-02 |
| Order embeds validated product IDs and positive quantities | FR-03 |
| Order lifecycle and persisted failure details | FR-04, FR-10 |
| Transactional all-or-nothing stock changes | FR-05, NFR-03 |
| Atomic order claim, terminal status, and unique alert key | FR-06, NFR-04 |
| Alert stores product, order, resulting quantity, and threshold | FR-07, FR-08 |
| Query indexes for order and alert views | FR-09, NFR-01 |
| No unnecessary customer PII and safe error detail | NFR-05, NFR-09 |

## 7. Decisions to confirm during implementation

- Confirm the deployed MongoDB Atlas tier/topology supports the multi-document transactions required for atomic multi-product orders.
- Choose and document the processing lease duration and stale-order recovery policy.
- Decide whether a product may be deleted while referenced by historical orders or alerts.
- Decide whether low-stock notifications should be generated on every qualifying order or only when stock crosses from at/above threshold to below; this document follows the current FR-07 wording and creates an alert for each qualifying processed order.
