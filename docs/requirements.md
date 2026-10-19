# OMS Requirements Specification

**Status:** Initial baseline for Sprint 1  
**Project:** OMS — Web-Based Inventory & Order Management System  
**Source:** Project proposal and issue #3

## 1. Purpose and scope

OMS is a responsive web application for small retail staff to manage products and inventory, record customer orders, and see recent orders and low-stock alerts. Order processing is asynchronous: the API submits an order event to Azure Storage Queue, and an Azure Function processes it and updates MongoDB Atlas.

The initial release covers one store and one inventory location. Payment processing, multiple stores or warehouses, and automated supplier ordering are excluded. The proposal does not specify staff sign-in or authorization; this must be decided before exposing real business or customer data.

## 2. Actors

| Actor | Responsibility |
| --- | --- |
| Retail staff | Maintain product and stock information, create orders, and review inventory, orders, and alerts. |
| OMS order processor | Consume queued order events, validate and process orders, update inventory, and create alerts. |
| Project owner/developer | Configure, deploy, test, and maintain the application and its documentation. |

## 3. Functional requirements

Each requirement is in scope for the initial release unless marked otherwise. Acceptance criteria are intended to be verifiable through API/UI checks or automated tests.

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| FR-01 | Maintain products | Staff can create, view, update, and remove a product. A product has a unique identifier, name, current stock quantity, and configurable low-stock threshold. Invalid or missing required fields are rejected with a useful error. |
| FR-02 | Validate inventory values | Stock quantity and low-stock threshold are non-negative whole numbers. Invalid values are rejected and do not change stored product data. |
| FR-03 | Create orders | Staff can submit an order containing one or more product identifiers and positive whole-number quantities. The API validates the request, records the order, and returns an order identifier and initial processing status. Invalid orders are not queued. |
| FR-04 | Process orders asynchronously | A valid order is submitted to Azure Storage Queue and processed by the queue-triggered Azure Function. The API acknowledges order creation without waiting for inventory processing to finish. The order exposes a status that distinguishes at least pending, processed, and failed processing. |
| FR-05 | Update inventory for orders | Successful processing decreases each ordered product's stock by the requested quantity and records the result on the order. If a product is missing or there is insufficient stock, processing fails without decrementing any product in that order. |
| FR-06 | Handle repeated queue delivery safely | Processing the same order event more than once does not decrement stock more than once or create duplicate order effects. |
| FR-07 | Generate low-stock alerts | After a successful stock update, OMS creates an alert for each affected product whose quantity is below its configured threshold. The alert identifies the product and resulting quantity. A product at exactly its threshold is not below threshold and does not trigger this rule. |
| FR-08 | View alerts | Staff can view persisted low-stock alerts in the application. Alert generation and display reflect the latest successfully processed inventory change. |
| FR-09 | View dashboard | The dashboard summarizes current inventory status and recent orders, including relevant order-processing status and low-stock information. Its values come from persisted application data rather than hard-coded examples. |
| FR-10 | Report errors and processing outcomes | Validation and application errors are returned in a form the UI can present. Queue-processing failures are recorded against the order or in operational logs; they are not reported as successful processing. |

## 4. Non-functional requirements

The numeric values below are initial project acceptance targets, not availability or performance guarantees. They should be measured in a local or deployed test environment and revised if the implementation or Azure student-tier limits make them infeasible.

| ID | Quality attribute | Acceptance criteria |
| --- | --- | --- |
| NFR-01 | Responsiveness | Under a representative test with up to 10 concurrent users and a seeded dataset of 1,000 products and 1,000 orders, product and dashboard read requests complete within 2 seconds at the 95th percentile; order creation responds within 2 seconds without waiting for queue processing. Measure at the API boundary, excluding network time outside the test environment. |
| NFR-02 | Responsive usability | The primary product, order, and dashboard workflows remain usable at viewport widths of 360 px and 1280 px without horizontal page scrolling. Form labels, validation messages, and loading/error states are visible and associated with the relevant action. |
| NFR-03 | Data integrity | Automated tests verify that rejected requests do not mutate stored data, successful orders decrement inventory exactly once, and a failed order does not partially decrement its products. |
| NFR-04 | Reliability of asynchronous work | Queue processing is idempotent as specified in FR-06. Transient failures can be retried by the queue/runtime without corrupting order or inventory state; permanently failing messages must be observable for investigation. |
| NFR-05 | Security and configuration | Production secrets and database/queue credentials are supplied through deployment configuration or secret storage, never committed to the repository or exposed in frontend bundles. Deployed application traffic uses HTTPS. No real customer or business data is used until the application's authentication/access-control approach is decided and configured. |
| NFR-06 | Testability | Core order validation, stock calculations, threshold behavior, and duplicate-processing protection have automated pytest coverage. Tests do not require production credentials or mutate production data. |
| NFR-07 | Maintainability | API, persistence, and asynchronous-processing responsibilities are separated so MongoDB access is behind the Repository abstraction and queue-driven processing is independently testable. Setup and deployment steps are documented. |
| NFR-08 | Browser support | The primary workflows work in current stable versions of Chrome, Edge, and Firefox. |
| NFR-09 | Observability | Logs identify order-processing outcomes and failures with an order identifier and error context, without logging credentials or unnecessary customer data. |

## 5. Business rules and assumptions

1. A threshold alert is generated when resulting stock is **less than** the product's configured threshold, not when equal to it.
2. An order is not considered processed until its queued event has been handled successfully. The UI/API must not imply that stock has already changed while processing is pending.
3. Insufficient stock or a missing product causes the whole order to fail without partially changing inventory. This is the initial consistency rule for multi-product orders.
4. Duplicate queue delivery is expected; order processing must be idempotent.
5. This release models a single store and a single stock quantity per product.
6. Staff authentication, roles, and access policy are not specified by the proposal and remain an open decision before real-data deployment.
7. Numeric performance targets are initial test goals; record actual test conditions and results in the final report.

## 6. Out of scope

- Payment processing or payment-card data.
- Multiple stores, warehouses, or per-location stock.
- Supplier-side automated ordering.
- Staff identity management or role-based permissions until the access-control decision is made.
- Guaranteed production uptime or performance beyond the stated project test targets.

## 7. Traceability to proposal objectives

| Proposal objective | Requirements |
| --- | --- |
| Add, update, and remove products and stock levels | FR-01, FR-02 |
| Create and process orders, decrementing inventory | FR-03–FR-06 |
| Generate alerts below a configurable threshold | FR-07, FR-08 |
| Process orders asynchronously through an event-driven queue | FR-04, FR-06, NFR-04 |
| Summarize inventory and recent orders on a dashboard | FR-09 |
| Deliver a responsive, tested web application | NFR-02, NFR-06, NFR-08 |
| Protect configuration and support cloud deployment | NFR-05, NFR-07, NFR-09 |

## 8. Open decisions

- What authentication/access-control mechanism, if any, will protect staff workflows before deployment with real data?
- Should alerts be re-created every time a product remains below threshold, or only when it crosses from at/above threshold to below?
- Are the initial performance test dataset and concurrency targets appropriate for the expected demonstration environment?
