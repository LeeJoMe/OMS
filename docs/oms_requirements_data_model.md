# OMS Requirements Specification

**Project:** OMS — A Web-Based Inventory & Order Management System  
**Status:** Initial requirements baseline based on the project proposal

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
OMS will use an Agile, iterative development model, organized into short, approximately two-week sprints and adapted for a solo developer. This model is appropriate because the application can be delivered in increments (requirements and data design, core product/order workflows, asynchronous processing, then integration and release), with feedback and test results informing the next sprint.

Each sprint has a goal and a selected set of backlog issues. Work is reviewed at the end of the sprint, and remaining scope may be adjusted based on actual progress. The proposal schedule provides the initial sequence of sprint deliverables; GitHub Project milestones and iterations track the planned work.

Core order-validation and stock-calculation logic will be developed using test-driven development with pytest. UML use-case, class, and sequence diagrams are supporting design artifacts for the chosen development approach; they are not the project lifecycle model.

## 5. Functional requirements
Acceptance criteria are intended to be verifiable through API/UI checks or automated tests.

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-01 | Maintain products | Staff can create, view, update, and remove products. A product has a unique identifier, name, current stock quantity, and configurable low-stock threshold. Invalid or missing required fields are rejected with a useful error. |
| FR-02 | Validate inventory values | Stock quantity and low-stock threshold are non-negative whole numbers. Invalid values are rejected and do not change stored product data. |
| FR-03 | Create orders | Staff can submit an order containing one or more product identifiers and positive whole-number quantities. The API validates and records the order, returning an order identifier and initial processing status. Invalid orders are not queued. |
| FR-04 | Process orders asynchronously | A valid order is submitted to Azure Storage Queue and processed by a queue-triggered Azure Function. The API acknowledges order creation without waiting for queue processing. The order exposes pending, processed, and failed states. |
| FR-05 | Update inventory for orders | Successful processing decreases each ordered product's stock by the requested quantity and records the result on the order. A missing product or insufficient stock fails the order without decrementing any product in that order. |
| FR-06 | Handle repeated queue delivery safely | Processing the same order event more than once does not decrement stock more than once or create duplicate order effects. |
| FR-07 | Generate low-stock alerts | After a successful stock update, OMS creates an alert for each affected product whose quantity is below its configured threshold. The alert identifies the product and resulting quantity. A product exactly at its threshold does not trigger this rule. |
| FR-08 | View alerts | Staff can view persisted low-stock alerts in the application. Alert generation and display reflect successfully processed inventory changes. |
| FR-09 | View dashboard | The dashboard summarizes current inventory status and recent orders, including relevant order-processing status and low-stock information. Values come from persisted application data rather than hard-coded examples. |
| FR-10 | Report errors and processing outcomes | Validation and application errors are returned in a form the UI can present. Queue-processing failures are recorded against the order or in operational logs and are not reported as successful processing. |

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
| NFR-07 | Maintainability | MongoDB access is behind a Repository abstraction, and queue-driven processing is independently testable. API, persistence, and asynchronous-processing responsibilities are kept separate. |
| NFR-08 | Browser support | Primary workflows work in current stable versions of Chrome, Edge, and Firefox. |
| NFR-09 | Observability | Logs identify order-processing outcomes and failures with an order identifier and error context, without logging credentials or unnecessary customer data. |

## 7. Business rules and assumptions
1. A low-stock alert is generated when stock is less than the configured threshold, not when equal to it.
2. An order is not considered processed until its queued event is handled successfully. Pending orders must not appear to have already changed stock.
3. A missing product or insufficient stock fails the entire order without partially changing inventory.
4. Duplicate queue delivery is expected; processing must be idempotent.
5. The initial release models one store and one stock quantity per product.
6. Staff authentication and authorization must be decided before real-data deployment.
7. Numeric performance targets are initial test goals; actual conditions and results should be recorded during project verification.

## 8. Proposed technical context
The proposal describes the following implementation:
*   Frontend: Responsive React application, planned for Azure Static Web Apps.
*   Backend: Python REST API built with FastAPI, planned for Azure App Service.
*   Database: MongoDB Atlas for products, orders, and stock alerts.
*   Asynchronous processing: Azure Storage Queue receives an event for a new order. An Azure Function with a queue trigger processes it, updates inventory, and generates stock alerts.
*   Design: UML use-case, class, and sequence diagrams describe the main workflows. The Repository pattern abstracts MongoDB access; Observer-style event handling supports decoupled stock-alert behavior.

These are proposed design choices from the project proposal and may be refined during implementation.
The initial MongoDB collections, fields, relationships, indexes, and order-consistency strategy are documented in the OMS data model. The actors, use cases, and requirement-to-verification traceability provide the use-case diagram and map every requirement to planned design or verification evidence.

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

## 10. Open product decisions
*   What authentication/access-control mechanism, if any, will protect staff workflows before deployment with real data?
*   Should alerts be re-created every time a product remains below threshold, or only when it crosses from at/above threshold to below?
*   Are the initial performance dataset and concurrency targets appropriate for the expected demonstration environment?

***

# OMS Actors, Use Cases, and Traceability
**Project:** OMS — A Web-Based Inventory & Order Management System  
**Status:** Initial use-case and verification baseline

## Actors

| Actor | Role |
|---|---|
| Retail staff | Maintain products and stock, create and review orders, inspect alerts, and use the dashboard. |
| OMS order processor | Consume queued order events, validate stock, update inventory, persist order outcomes, and create low-stock alerts. |

## Use-case diagram
[![Use Case Diagram](./docs/use%20case%20diagram.png)](./docs/use%20case%20diagram.png)
 
*Figure 1. OMS system boundary, actors, and primary staff and order-processing use cases.*

The processor runs asynchronously after staff submits a valid order. If any requested product is missing or lacks sufficient stock, the whole order fails without changing inventory. Repeated queue delivery must not apply the same order twice.

## Use-case summary

| Use case | Primary actor | Outcome | Requirements |
|---|---|---|---|
| Maintain products and stock | Retail staff | Create, view, update, and remove products with validated inventory quantities and thresholds. | FR-01, FR-02 |
| Create order | Retail staff | A valid order is persisted as pending and enqueued; invalid input is rejected and not queued. | FR-03, FR-04 |
| View orders and status | Retail staff | Recent orders and their pending, processed, or failed outcomes are visible. | FR-04, FR-09, FR-10 |
| View dashboard | Retail staff | Current inventory status, recent orders, and low-stock information are summarized from persisted data. | FR-09 |
| View low-stock alerts | Retail staff | Persisted alerts identify affected products and resulting quantities. | FR-07, FR-08 |
| Process queued order | OMS order processor | One order is claimed, all items are validated, stock is updated atomically, and a terminal outcome is persisted. | FR-04, FR-05, FR-06, FR-10 |
| Generate low-stock alerts | OMS order processor | After successful stock updates, an alert is created for each affected product below threshold. | FR-07, FR-08 |

## Requirement-to-design and verification traceability

| Requirement | Planned design artifact or verification evidence |
|---|---|
| FR-01 Maintain products | Product CRUD API and UI; product API tests cover create/read/update/delete and required-field errors. |
| FR-02 Validate inventory values | Product schema/service validation tests cover non-negative whole numbers and prove rejected changes do not mutate stored data. |
| FR-03 Create orders | Order API/schema tests cover non-empty items, positive integer quantities, returned order ID/status, and invalid orders not being queued. |
| FR-04 Process orders asynchronously | Order-creation/queue sequence diagram and integration test prove API acknowledgement precedes worker completion and expose lifecycle status. |
| FR-05 Update inventory for orders | Order-processing sequence diagram and transaction tests prove full stock decrement or no partial decrement on missing/insufficient stock. |
| FR-06 Handle repeated queue delivery safely | Queue-worker idempotency tests deliver the same event more than once and assert one stock decrement and one terminal outcome. |
| FR-07 Generate low-stock alerts | Threshold boundary tests assert below-threshold creates an alert and exact-threshold does not. |
| FR-08 View alerts | Alert API/UI integration test verifies generated persisted alerts display product and resulting quantity. |
| FR-09 View dashboard | Dashboard integration test verifies inventory, recent orders, statuses, and low-stock summaries are sourced from persisted records. |
| FR-10 Report errors and processing outcomes | API validation/error contract tests and queue-failure tests verify useful errors and non-success outcomes. |
| NFR-01 Responsiveness | API load-test report records p95 product/dashboard reads and order-creation latency for the specified seeded dataset and concurrency. |
| NFR-02 Responsive usability | Browser viewport checks at 360 px and 1280 px verify primary workflows, labels, and validation/loading/error states. |
| NFR-03 Data integrity | Automated tests verify rejected requests do not mutate data and order processing is all-or-nothing and applied once. |
| NFR-04 Reliability of asynchronous work | Queue retry/recovery tests verify idempotency, transient-failure recovery, and observability of permanently failing messages. |
| NFR-05 Security and configuration | Deployment/configuration review verifies secrets are externalized, HTTPS is used, and access control is decided before real-data use. |
| NFR-06 Testability | CI pytest suite exercises validation, stock calculations, threshold behavior, and duplicate-message protection without production credentials. |
| NFR-07 Maintainability | Architecture review verifies repository abstraction and separation of API, persistence, and independently testable queue processing. |
| NFR-08 Browser support | Manual or automated smoke checks cover current stable Chrome, Edge, and Firefox. |
| NFR-09 Observability | Log review verifies order identifiers and failure context are present and credentials/unnecessary customer data are absent. |

*These are planned verification artifacts. Results should be recorded when the corresponding implementation and tests exist; this requirements/design document does not claim those tests have already run.*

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
**Status:** Initial MongoDB data model aligned with the requirements baseline

## 1. Scope and design principles
The initial release supports one store and one inventory location. MongoDB stores products, orders, and low-stock alerts in separate collections. Orders embed their line items because those items are created and processed as one order; product and alert documents remain separate so inventory and alerts can be queried independently.

The model uses MongoDB ObjectId values for document identifiers and references. API and queue payloads serialize these values as strings. Timestamps are UTC. The application owns validation and referential integrity; MongoDB does not enforce foreign keys.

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

Each `product_id` references `products._id`. The API validates that quantities are positive whole numbers and rejects invalid orders before enqueueing them. Repeated product IDs in a request should be consolidated into a single line item before persistence so a product's stock is checked and updated once per order.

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

Deleting a product must not cascade-delete historical order items or alerts. Before deleting a product, the application should prevent deletion while it is referenced by an order that is not terminal, or apply an explicitly chosen historical-retention policy. Historical references may remain after product deletion; reads must handle a missing referenced product.

## 4. Order processing and consistency
1. Validate the complete order, including all referenced products, before enqueueing the order event. Persist the order as pending, then enqueue an event containing the order ID.
2. A queue worker atomically claims an order by changing pending to processing. A duplicate delivery must not claim or process an order already processed or failed. A stale `processing_started_at` may be reclaimed after the configured worker lease expires.
3. In one MongoDB transaction, verify every ordered product exists and has sufficient stock, decrement all product quantities, create the resulting low-stock alerts, and mark the order processed. If any product is missing or short of stock, make no inventory changes and mark the order failed with a useful failure code.
4. If the worker fails transiently before commit, leave inventory and alerts unchanged and allow queue retry/reclaim. Because inventory, alerts, and the terminal order status commit together, duplicate queue delivery cannot apply the same order twice.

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

## 6. Requirement traceability

| Data-model decision | Related requirements |
|---|---|
| Product quantity and threshold are non-negative integers | FR-01, FR-02 |
| Order embeds validated product IDs and positive quantities | FR-03 |
| Order lifecycle and persisted failure details | FR-04, FR-10 |
| Transactional all-or-nothing stock changes | FR-05, NFR-03 |
| Atomic order claim, terminal status, and unique alert key | FR-06, NFR-04 |
| Alert stores product, order, resulting quantity, and threshold | FR-07, FR-08 |
| Query indexes for order and alert views | FR-09, NFR-01 |
| No unnecessary customer PII and safe error detail | NFR-05, NFR-09 |

## 7. Decisions to confirm during implementation
*   Confirm the deployed MongoDB Atlas tier/topology supports the multi-document transactions required for atomic multi-product orders.
*   Choose and document the processing lease duration and stale-order recovery policy.
*   Decide whether a product may be deleted while referenced by historical orders or alerts.
*   Decide whether low-stock notifications should be generated on every qualifying order or only when stock crosses from at/above threshold to below; this document follows the current FR-07 wording and creates an alert for each qualifying processed order.