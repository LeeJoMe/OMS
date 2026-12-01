# OMS Requirements Specification

**Project:** OMS — A Web-Based Inventory & Order Management System  
**Status:** Requirements and data model checked against the current implementation on 2026-12-01. Non-functional targets remain acceptance goals unless explicitly marked as verified.

## 1. Purpose
Small retail businesses often use spreadsheets or manual processes to track inventory and customer orders. This can lead to stockouts, overstocking, and order-fulfillment errors. OMS is a responsive web application intended to help staff manage products and orders, monitor inventory, and identify low-stock products.

## 2. Scope
The initial release supports one store and one inventory location. It includes product and stock management, customer orders, asynchronous order processing, configurable low-stock alerts, and a dashboard for inventory status and recent orders.

The initial release does not include:
*   Payment processing.
*   Multiple stores or warehouses.
*   Supplier-side automated ordering.

The proposal does not define staff authentication or authorization. An access-control approach must be decided before deploying with real business or customer data.

## 3. Actors

| Actor | Responsibility |
|---|---|
| Retail staff | Maintain product and stock information, create orders, and review inventory, orders, and alerts. |
| OMS order processor | Consume queued order events, validate and process orders, update inventory, and create alerts. |

## 4. Development approach
The project plan uses an Agile, iterative development model organized into approximately two-week increments and adapted for a solo developer. The work is divided into requirements and data design, core product/order workflows, asynchronous processing, and integration/release. The repository includes pytest-based API and Function tests and Vitest-based frontend tests; UML use-case, class, and sequence diagrams document the system models rather than the project lifecycle.

Each planned increment has a goal and a selected set of backlog issues. The GitHub Project board and work-breakdown document track planned work; actual dates and hours should not be inferred where the board history does not record them.

## 5. Functional requirements
Acceptance criteria are intended to be verifiable through API/UI checks or automated tests.

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-01 | Maintain products | Staff can create, view, update, and remove products. A product has a unique identifier, non-empty name, current stock quantity, and configurable low-stock threshold. Invalid or missing fields are rejected. Deletion returns HTTP 409 while a pending or processing order references the product; historical orders and alerts are retained. |
| FR-02 | Validate inventory values | Stock quantity and low-stock threshold are non-negative whole numbers. Invalid values are rejected and do not change stored product data. |
| FR-03 | Create orders | Staff can submit one or more product IDs with positive whole-number quantities. The API consolidates repeated product IDs, validates each product and current stock, persists a pending order, and returns HTTP 202 with an order ID and pending status. Invalid orders are not queued. |
| FR-04 | Process orders asynchronously | After persisting a valid order, the API publishes a JSON message containing `order_id` and `event_id` to the `order-events` Azure Storage Queue. A queue-triggered Azure Function processes it independently. If publishing fails, the API marks the order failed and returns HTTP 503. |
| FR-05 | Update inventory for orders | The processor revalidates every product and quantity, then decrements all ordered products and marks the order processed in one MongoDB transaction. A missing product or insufficient stock aborts the transaction so no product is partially decremented; the order is then marked failed. |
| FR-06 | Handle repeated queue delivery safely | Repeated messages for the same order ID must not repeat stock changes. The Function atomically claims pending or expired-lease work, skips terminal orders, and raises for retry when another worker holds a fresh claim. Idempotency is based on order ID and lifecycle state; the current Function does not use `event_id` as its idempotency key. |
| FR-07 | Generate low-stock alerts | Within successful order processing, OMS creates or upserts one alert per affected order/product pair only when resulting stock is strictly below the configured threshold. Stock equal to the threshold does not trigger an alert. Separate qualifying orders can each create an alert while a product remains low. |
| FR-08 | View alerts | Staff can view persisted low-stock alerts. The API response resolves the current product name and returns `"(deleted product)"` if its product has since been deleted; the alert retains the order, product, resulting stock, threshold, and creation time. |
| FR-09 | View dashboard | The dashboard returns product count, the current low-stock product list, order counts by status, the five most recent orders, and the five most recent alerts. Values come from persisted application data. |
| FR-10 | Report errors and processing outcomes | Validation errors are returned to the caller. Queue-publish failure marks the order failed and returns HTTP 503; permanent processing failures store a failure code/message and log the order ID. Transient processing exceptions propagate for queue retry and lease-based recovery rather than being reported as success. |

## 6. Non-functional requirements
The numeric values below are initial project acceptance targets, not production guarantees. Measure them in a local or deployed test environment and revise them if implementation constraints or Azure student-tier limits make them infeasible.

| ID | Quality attribute | Acceptance criteria |
|---|---|---|
| NFR-01 | Responsiveness | With up to 10 concurrent users and a seeded dataset of 1,000 products and 1,000 orders, product and dashboard reads complete within 2 seconds at the 95th percentile; order creation responds within 2 seconds without waiting for queue processing. Measure at the API boundary, excluding external network time. |
| NFR-02 | Responsive usability | Product, order, and dashboard workflows remain usable at viewport widths of 360 px and 1280 px without horizontal page scrolling. Labels, validation messages, loading, and error states are visible and associated with the relevant action. |
| NFR-03 | Data integrity | Automated tests verify rejected requests do not mutate stored data, successful orders decrement stock exactly once, and failed orders do not partially decrement stock. |
| NFR-04 | Reliability of asynchronous work | Queue processing is idempotent. Transient failures can be retried without corrupting order or inventory state; permanently failing messages are observable for investigation. |
| NFR-05 | Security and configuration | Production secrets and database/queue credentials are provided through deployment configuration or secret storage, never committed or exposed in frontend bundles. Deployed traffic uses HTTPS. Real business or customer data is not used until an authentication/access-control approach is decided and configured. |
| NFR-06 | Testability | Core order validation, stock calculations, threshold behavior, and duplicate-processing protection have automated pytest coverage. Tests do not require production credentials or mutate production data. |
| NFR-07 | Maintainability | API persistence queries are behind Repository classes; queue processing remains independently testable, with API, persistence, and worker responsibilities kept separate. |
| NFR-08 | Browser support | Primary workflows work in current stable versions of Chrome, Edge, and Firefox. |
| NFR-09 | Observability | Logs identify order-processing outcomes and failures with an order identifier and error context, without logging credentials or unnecessary customer data. |

## 7. Business rules and assumptions
1. A low-stock alert is generated after successful stock processing when resulting stock is less than the configured threshold, not when equal to it. Product creation or editing alone does not generate an alert.
2. An order is not considered processed until its queued event is handled successfully. Pending orders must not appear to have already changed stock.
3. A missing product or insufficient stock fails the entire order without partially changing inventory.
4. Duplicate queue delivery is expected; processing must be idempotent by order ID and persisted order state. The queue's `event_id` is carried in the message but is not currently used by the Function to deduplicate.
5. The initial release models one store and one stock quantity per product.
6. Staff authentication and authorization must be decided before real-data deployment.
7. Numeric performance targets are initial test goals; actual conditions and results should be recorded during project verification.
8. Repeated product IDs in one order are consolidated before the order is stored and processed.
9. Product deletion returns HTTP 409 while a pending or processing order references it. An order itself cannot be deleted while pending or processing. Deleting a product or terminal order does not cascade-delete historical orders or alerts.

## 8. Implemented technical context
The current implementation uses:
*   **Frontend:** React and TypeScript, built into static files and served by the FastAPI application. The feature hooks provide an MVVM-style separation; the frontend calls the API and does not access MongoDB or Azure Storage directly.
*   **API and hosting:** Python/FastAPI on Azure App Service. Product, order, alert, and dashboard routes use the `/api` prefix; other paths can fall back to the React `index.html` for client-side routing.
*   **Persistence:** MongoDB Atlas stores `products`, `orders`, and `stock_alerts`. API repository classes encapsulate collection queries and response mapping.
*   **Asynchronous processing:** The API publishes `{"order_id": "...", "event_id": "..."}` to the `order-events` Azure Storage Queue. A separate Azure Function App is triggered by the queue and processes the order against the same MongoDB database.
*   **Consistency and alert handling:** The worker uses a MongoDB session transaction for stock updates, alert upserts, and successful order status. Alert evaluation is inline in the processor; a separate Observer abstraction from the original design was not implemented.

The initial proposal considered hosting the frontend separately and using Observer-style alert handling. Those are design-history items, not the current deployment or implementation. The diagrams, collection definitions, indexes, and requirement-to-verification links below describe the current code and explicitly identify remaining targets.

## 9. Traceability to proposal objectives

| Proposal objective | Requirements |
|---|---|
| Add, update, and remove products and stock levels | FR-01, FR-02 |
| Create and process orders, decrementing inventory | FR-03–FR-06 |
| Generate alerts below a configurable threshold | FR-07, FR-08 |
| Process orders asynchronously through an event-driven queue | FR-04, FR-06, NFR-04 |
| Summarize inventory and recent orders on a dashboard | FR-09 |
| Deliver a responsive, tested web application | NFR-02, NFR-06, NFR-08 |
| Protect configuration and support cloud deployment | NFR-05, NFR-07, NFR-09 |

## 10. Open product and release decisions
*   What authentication/access-control mechanism will protect staff workflows before real business data is used?
*   Should order persistence and queue publication be strengthened with a transactional outbox to cover a crash between those separate operations?


***

# OMS Actors, Use Cases, and Traceability
**Project:** OMS — A Web-Based Inventory & Order Management System  
**Status:** Use-case and verification traceability checked against the current implementation on 2026-12-01.

## Actors

| Actor | Role |
|---|---|
| Retail staff | Maintain products and stock, create and review orders, inspect alerts, and use the dashboard. |
| OMS order processor | Consume queued order events, validate stock, update inventory, persist order outcomes, and create low-stock alerts. |

## Use-case diagram
[![Use Case Diagram](./Use%20Case%20Diagram.png)](./Use%20Case%20Diagram.png)
 
*Figure 1. OMS system boundary, actors, and primary staff and order-processing use cases.*

The processor runs asynchronously after staff submits a valid order. If any requested product is missing or lacks sufficient stock, the whole order fails without changing inventory. Repeated queue delivery must not apply the same order twice.

## Use-case summary

| Use case | Primary actor | Outcome | Requirements |
|---|---|---|---|
| Maintain products and stock | Retail staff | Create, view, update, and remove products with validated inventory quantities and thresholds. Deletion is blocked while an open order references the product. | FR-01, FR-02 |
| Create order | Retail staff | A valid order is persisted as pending, repeated product IDs are consolidated, and a queue event is published; invalid input is rejected and not queued. | FR-03, FR-04 |
| View orders and status | Retail staff | Up to 50 recent orders and an individual order's pending, processing, processed, or failed outcome are available. Terminal orders can be deleted; open orders cannot. | FR-04, FR-09, FR-10 |
| View dashboard | Retail staff | Persisted product count, the current low-stock list, order counts by status, five recent orders, and five recent alerts are summarized. | FR-09 |
| View low-stock alerts | Retail staff | Persisted alerts identify the order, product, resulting quantity, threshold, and current product name (or a deleted-product fallback). | FR-07, FR-08 |
| Process queued order | OMS order processor | The Function claims by order ID, validates every item, updates stock transactionally, and persists a terminal outcome. | FR-04, FR-05, FR-06, FR-10 |
| Generate low-stock alerts | OMS order processor | After successful stock updates, an alert is upserted for each affected order/product pair below threshold. | FR-07, FR-08 |

## Requirement-to-design and verification traceability

| Requirement | Current design, implementation, and verification evidence |
|---|---|
| FR-01 Maintain products | Product CRUD routes, ProductRepository, ProductIn, and open-order deletion check; API tests cover CRUD, validation, and deletion conflicts. |
| FR-02 Validate inventory values | Pydantic fields require non-empty names and non-negative integer stock/threshold values; API tests cover invalid values and unchanged data. |
| FR-03 Create orders | OrderIn requires at least one item and positive integer quantities; repeated product IDs are consolidated; tests cover invalid input and queue side effects. |
| FR-04 Process orders asynchronously | Order route persists pending before publishing; the Function queue trigger consumes `order-events`. Tests cover API response/publish behavior and processor behavior, but do not exercise live Azure Queue-to-Function delivery. |
| FR-05 Update inventory for orders | `order_processor._apply_order` validates all lines, conditionally decrements stock, and commits stock plus final status in a MongoDB transaction; Function integration tests cover success and rollback paths. |
| FR-06 Handle repeated queue delivery safely | Atomic order-ID claim, terminal-state skip, active-lease retry, and stale-lease recovery; Function tests call the processor repeatedly. `event_id` is not the idempotency key. |
| FR-07 Generate low-stock alerts | `needs_alert` uses a strict less-than comparison; alert upsert uses `(order_id, product_id)` and `$setOnInsert`; threshold and duplicate cases are tested. |
| FR-08 View alerts | AlertRepository resolves current product names for recent persisted alerts and handles deleted products; API and frontend tests cover alert retrieval/display. |
| FR-09 View dashboard | Dashboard route aggregates repository-backed counts, low-stock products, and recent orders/alerts; API and frontend tests cover dashboard behavior. |
| FR-10 Report errors and processing outcomes | Routes return validation/not-found/conflict/queue-publication errors; worker stores permanent failure details and logs the order ID; API and Function tests cover these paths. |
| NFR-01 Responsiveness | Target remains a measured p95/load-test requirement. The optional serial API latency test does not establish ten-user concurrency or dashboard performance. |
| NFR-02 Responsive usability | Manual Chrome DevTools checks at 360 px and 1280 px are reported for main screens; these checks are not automated or part of CI. |
| NFR-03 Data integrity | API/Function tests cover rejected mutations, transaction rollback, successful decrements, and duplicate processing. |
| NFR-04 Reliability of asynchronous work | Processor tests cover lease/retry behavior; the deployed queue trigger and poison-message operations are not verified end to end. |
| NFR-05 Security and configuration | Deployment configuration externalizes secrets and uses HTTPS; staff authentication/authorization remains unresolved. |
| NFR-06 Testability | API, Function, and frontend suites test request validation, domain rules, persistence, and UI behavior without production credentials. |
| NFR-07 Maintainability | Repository classes separate API persistence access; the Function processor is independently tested and uses MongoDB collections directly in its transaction. |
| NFR-08 Browser support | Current Chrome/Edge/Firefox compatibility remains an acceptance target; no recorded cross-browser matrix is available. |
| NFR-09 Observability | Worker logs include order IDs and failure context; runtime monitoring and poison-message review are not evidenced. |

This matrix describes current code and available verification evidence, not a claim that every target has passed. Processor tests do not substitute for a deployed Azure Queue/Function end-to-end test, and the non-functional targets remain partially or wholly unevaluated as noted.

## Scope traceability

| Scope decision | Rationale and trace |
|---|---|
| One store and one inventory location | Initial product model stores one stock quantity per product; see data model. |
| Payment processing excluded | No payment workflow or payment data is defined in the project proposal. |
| Multiple stores/warehouses excluded | Multi-location inventory allocation is outside the initial release. |
| Supplier-side automated ordering excluded | Supplier integration and purchasing workflows are outside the initial release. |
| Authentication/access control unresolved | Must be decided before deployment with real business/customer data; see NFR-05. |

***

# OMS Data Model
**Project:** OMS — A Web-Based Inventory & Order Management System  
**Status:** MongoDB data model checked against current API and Function code on 2026-12-01.

## 1. Scope and design principles
The initial release supports one store and one inventory location. MongoDB stores products, orders, and low-stock alerts in separate collections. Orders embed their line items because those items are created and processed as one order; product and alert documents remain separate so inventory and alerts can be queried independently.

The model uses MongoDB ObjectId values for document identifiers and references. API and queue payloads serialize these values as strings. Timestamps are UTC. The application owns validation and referential integrity; MongoDB does not enforce foreign keys.

The API persists BSON ObjectIds and converts them to strings in JSON responses. Queue messages carry a string `order_id` and a generated `event_id`; the current Function reads and processes by `order_id` only. The event ID is not persisted in the order document and is not the idempotency key.

No separate customer collection or customer personal data is defined: the requirements do not specify which customer details must be collected. Payment, product pricing, multiple stores, and supplier records are outside the initial scope.

## 2. Collections

### products
One document represents a product and its stock at the single supported inventory location.

| Field | Type | Required | Constraints and purpose |
|---|---|---|---|
| _id | ObjectId | Yes | Stable product identifier. |
| name | string | Yes | Non-empty display name. |
| stock_quantity | int | Yes | Current on-hand quantity; non-negative whole number. |
| low_stock_threshold | int | Yes | Configured threshold; non-negative whole number. An alert is generated only when stock is less than this value. |
| created_at | Date | Yes | UTC creation time. |
| updated_at | Date | Yes | UTC time of the most recent product or inventory change. |

MongoDB's built-in unique `_id` index provides the unique product identifier required by FR-01. Product names are not unique unless a later product decision requires it.

**Example:**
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

### orders
One document represents a customer order and the asynchronous processing lifecycle. Line items are embedded so the exact requested quantities remain part of the order record.

| Field | Type | Required | Constraints and purpose |
|---|---|---|---|
| _id | ObjectId | Yes | Stable order identifier; also used in the queue event. |
| items | array<object> | Yes | At least one line item; each item has product_id (ObjectId) and quantity (positive whole number). |
| status | string | Yes | pending, processing, processed, or failed. New valid orders start as pending. |
| processing_attempts | int | Yes | Non-negative count of processing claims/attempts; initialized to zero. |
| processing_started_at | Date | No | UTC time of the current processing claim. Allows recovery of work abandoned after a worker failure. |
| created_at | Date | Yes | UTC order creation time. |
| updated_at | Date | Yes | UTC time of the most recent lifecycle change. |
| processed_at | Date | No | UTC time set only after successful inventory processing. |
| failure | object | No | Terminal failure details: stable code, safe-to-display message, and UTC occurred_at. Do not store credentials or unnecessary customer data. |

Each `product_id` references `products._id`. The API validates that quantities are positive whole numbers and rejects invalid orders before enqueueing them. It consolidates repeated product IDs into one line item before persistence so a product is checked and updated once per order. The order record does not store customer identity or pricing.

The API rejects deletion of an order while its status is pending or processing (HTTP 409); terminal orders can be deleted.

**Example:**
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

### stock_alerts
One document represents a low-stock alert created by a successfully processed order.

| Field | Type | Required | Constraints and purpose |
|---|---|---|---|
| _id | ObjectId | Yes | Stable alert identifier. |
| product_id | ObjectId | Yes | Reference to products._id. |
| order_id | ObjectId | Yes | Order whose successful stock update produced the alert. |
| resulting_stock | int | Yes | Product quantity after the order; non-negative whole number. |
| threshold | int | Yes | Threshold used when evaluating the alert. |
| created_at | Date | Yes | UTC alert creation time. |

An alert is created for each distinct product in a successfully processed order whose resulting stock is strictly below its threshold. Persisting the resulting quantity and threshold preserves the context even if the product is later changed. A unique compound index on `order_id` and `product_id` prevents duplicate alerts for the same order/product pair.

The alert API response also includes `product_name`, resolved from the current product document at read time. If that product has been deleted, the API returns `"(deleted product)"`; the product name is not stored in the alert document.

**Example:**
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
*   `orders.items[].product_id` ───────► `products._id`
*   `stock_alerts.product_id` ─────────► `products._id`
*   `stock_alerts.order_id` ───────────► `orders._id`

Deleting a product does not cascade-delete historical order items or alerts. The current API returns HTTP 409 if any pending or processing order references the product; otherwise it deletes the product. Historical order and alert references may remain, and alert reads handle the missing product by returning `"(deleted product)"`.

## 4. Order processing and consistency
1. The API consolidates repeated product IDs, validates product IDs and available stock, persists the order as pending, then publishes `order_id` and `event_id`. If queue publication raises, it marks the order failed and returns HTTP 503. Persist and publish are separate operations, so a process crash between them remains a reliability gap.
2. The Function atomically claims an order by changing pending to processing and incrementing `processing_attempts`. A processing claim older than `PROCESSING_LEASE_MINUTES` (default five minutes) may be reclaimed. Terminal orders are skipped; a fresh claim held by another worker raises `OrderBusy` so the queue can retry.
3. In one MongoDB transaction, the worker verifies every ordered product exists and has sufficient stock, conditionally decrements all quantities, upserts any below-threshold alerts, and marks the order processed. If a product is missing or stock is insufficient, the transaction rolls back and the worker records a failed status and failure details outside the transaction.
4. Transient errors propagate to the queue runtime. If the transaction has not committed, inventory and alerts remain unchanged; the order stays processing until a retry can claim it after the lease expires. The order-ID claim and terminal-state check prevent a repeated message from applying stock changes twice.

The transaction requirement means deployment must use a MongoDB topology that supports multi-document transactions (for example, a properly configured MongoDB Atlas replica set). If the selected development tier cannot support transactions, that limitation must be resolved before implementation claims all-or-nothing multi-product processing; silently decrementing products one at a time would violate FR-05 and NFR-03.

## 5. Indexes

| Collection | Index | Purpose |
|---|---|---|
| products | Unique `{ _id: 1 }` (built in) | Product lookup and identifier uniqueness. |
| orders | `{ created_at: -1 }` | Recent orders and dashboard query. |
| orders | `{ status: 1, created_at: -1 }` | Filtering orders by processing status. |
| stock_alerts | `{ created_at: -1 }` | Recent alert listing. |
| stock_alerts | `{ product_id: 1, created_at: -1 }` | Alert history for a product. |
| stock_alerts | Unique `{ order_id: 1, product_id: 1 }` | Prevent duplicate alerts from a repeated order event. |

`ensure_indexes` defines these application indexes in `api/app/db.py`; `python -m scripts.create_indexes` explicitly provisions them and is safe to rerun. FastAPI does not call `ensure_indexes` automatically at startup, so the release process must run the script against each target database. MongoDB's built-in unique `_id` indexes are created independently.

## 6. Requirement traceability

| Data-model decision | Related requirements |
|---|---|
| Product quantity and threshold are non-negative integers | FR-01, FR-02 |
| Order embeds validated product IDs and positive quantities | FR-03 |
| Order lifecycle and persisted failure details | FR-04, FR-10 |
| Transactional all-or-nothing stock changes | FR-05, NFR-03 |
| Order-ID claim, terminal-state check, configurable lease, and unique alert key | FR-06, NFR-04 |
| Alert stores product, order, resulting quantity, and threshold | FR-07, FR-08 |
| Query indexes for order and alert views | FR-09, NFR-01 |
| No unnecessary customer PII and safe error detail | NFR-05, NFR-09 |

## 7. Implementation and release notes
*   The worker lease is configurable through `PROCESSING_LEASE_MINUTES` and defaults to five minutes.
*   The API's index script must be run against the target database; index creation is not part of FastAPI startup.
*   Product deletion is blocked only while a pending or processing order references it. Historical order items and alerts are retained without cascade deletion.
*   Each qualifying processed order can create its own alert for the product; the unique key prevents duplicates for the same order/product pair.
*   Confirm the deployed MongoDB Atlas topology supports multi-document transactions before relying on all-or-nothing processing.
*   Authentication and authorization were out of scope for this release.
