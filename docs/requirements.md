# OMS Requirements Specification

**Project:** OMS — A Web-Based Inventory & Order Management System
**Status:** Initial requirements baseline based on the project proposal

## 1. Purpose

Small retail businesses often use spreadsheets or manual processes to track inventory and customer orders. This can lead to stockouts, overstocking, and order-fulfillment errors. OMS is a responsive web application intended to help staff manage products and orders, monitor inventory, and identify low-stock products.

## 2. Scope

The initial release supports one store and one inventory location. It includes product and stock management, customer orders, asynchronous order processing, configurable low-stock alerts, and a dashboard for inventory status and recent orders.

The initial release does not include:

- Payment processing.
- Multiple stores or warehouses.
- Supplier-side automated ordering.

The proposal does not define staff authentication or authorization. An access-control approach must be decided before deploying with real business or customer data.

## 3. Actors

| Actor | Responsibility |
| --- | --- |
| Retail staff | Maintain product and stock information, create orders, and review inventory, orders, and alerts. |
| OMS order processor | Consume queued order events, validate and process orders, update inventory, and create alerts. |

## 4. Development approach

OMS will use an **Agile, iterative development model**, organized into short, approximately two-week sprints and adapted for a solo developer. This model is appropriate because the application can be delivered in increments (requirements and data design, core product/order workflows, asynchronous processing, then integration and release), with feedback and test results informing the next sprint.

Each sprint has a goal and a selected set of backlog issues. Work is reviewed at the end of the sprint, and remaining scope may be adjusted based on actual progress. The proposal schedule provides the initial sequence of sprint deliverables; GitHub Project milestones and iterations track the planned work.

Core order-validation and stock-calculation logic will be developed using test-driven development with pytest. UML use-case, class, and sequence diagrams are supporting design artifacts for the chosen development approach; they are not the project lifecycle model.

## 5. Functional requirements

Acceptance criteria are intended to be verifiable through API/UI checks or automated tests.

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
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
| --- | --- | --- |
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

1. A low-stock alert is generated when stock is **less than** the configured threshold, not when equal to it.
2. An order is not considered processed until its queued event is handled successfully. Pending orders must not appear to have already changed stock.
3. A missing product or insufficient stock fails the entire order without partially changing inventory.
4. Duplicate queue delivery is expected; processing must be idempotent.
5. The initial release models one store and one stock quantity per product.
6. Staff authentication and authorization must be decided before real-data deployment.
7. Numeric performance targets are initial test goals; actual conditions and results should be recorded during project verification.

## 8. Proposed technical context

The proposal describes the following implementation:

- **Frontend:** Responsive React application, planned for Azure Static Web Apps.
- **Backend:** Python REST API built with FastAPI, planned for Azure App Service.
- **Database:** MongoDB Atlas for products, orders, and stock alerts.
- **Asynchronous processing:** Azure Storage Queue receives an event for a new order. An Azure Function with a queue trigger processes it, updates inventory, and generates stock alerts.
- **Design:** UML use-case, class, and sequence diagrams describe the main workflows. The Repository pattern abstracts MongoDB access; Observer-style event handling supports decoupled stock-alert behavior.

These are proposed design choices from the project proposal and may be refined during implementation.

The initial MongoDB collections, fields, relationships, indexes, and order-consistency strategy are documented in the [OMS data model](data-model.md). The [actors, use cases, and requirement-to-verification traceability](use-cases.md) provide the use-case diagram and map every requirement to planned design or verification evidence.

## 9. Traceability to proposal objectives

| Proposal objective | Requirements |
| --- | --- |
| Add, update, and remove products and stock levels | FR-01, FR-02 |
| Create and process orders, decrementing inventory | FR-03–FR-06 |
| Generate alerts below a configurable threshold | FR-07, FR-08 |
| Process orders asynchronously through an event-driven queue | FR-04, FR-06, NFR-04 |
| Summarize inventory and recent orders on a dashboard | FR-09 |
| Deliver a responsive, tested web application | NFR-02, NFR-06, NFR-08 |
| Protect configuration and support cloud deployment | NFR-05, NFR-07, NFR-09 |

## 10. Open product decisions

- What authentication/access-control mechanism, if any, will protect staff workflows before deployment with real data?
- Should alerts be re-created every time a product remains below threshold, or only when it crosses from at/above threshold to below?
- Are the initial performance dataset and concurrency targets appropriate for the expected demonstration environment?
