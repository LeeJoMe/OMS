# OMS Actors, Use Cases, and Traceability

**Project:** OMS — A Web-Based Inventory & Order Management System  
**Status:** Initial use-case and verification baseline

## Actors

| Actor | Role |
| --- | --- |
| Retail staff | Maintain products and stock, create and review orders, inspect alerts, and use the dashboard. |
| OMS order processor | Consume queued order events, validate stock, update inventory, persist order outcomes, and create low-stock alerts. |

## Use-case diagram

```mermaid
flowchart LR
    Staff[/"Retail staff"/]
    Processor[/"OMS order processor"/]
    subgraph OMS["Inventory and Order Management System"]
        UC1([Maintain products and stock])
        UC2([Create order])
        UC3([View orders and status])
        UC4([View dashboard])
        UC5([View low-stock alerts])
        UC6([Process queued order])
        UC7([Validate product availability])
        UC8([Update inventory atomically])
        UC9([Record order outcome])
        UC10([Generate low-stock alerts])
    end
    Staff --- UC1
    Staff --- UC2
    Staff --- UC3
    Staff --- UC4
    Staff --- UC5
    Processor --- UC6
    UC6 -. includes .-> UC7
    UC6 -. includes .-> UC8
    UC6 -. includes .-> UC9
    UC8 -. triggers when stock is below threshold .-> UC10
```

The processor runs asynchronously after staff submits a valid order. If any requested product is missing or lacks sufficient stock, the whole order fails without changing inventory. Repeated queue delivery must not apply the same order twice.

## Use-case summary

| Use case | Primary actor | Outcome | Requirements |
| --- | --- | --- | --- |
| Maintain products and stock | Retail staff | Create, view, update, and remove products with validated inventory quantities and thresholds. | FR-01, FR-02 |
| Create order | Retail staff | A valid order is persisted as pending and enqueued; invalid input is rejected and not queued. | FR-03, FR-04 |
| View orders and status | Retail staff | Recent orders and their pending, processed, or failed outcomes are visible. | FR-04, FR-09, FR-10 |
| View dashboard | Retail staff | Current inventory status, recent orders, and low-stock information are summarized from persisted data. | FR-09 |
| View low-stock alerts | Retail staff | Persisted alerts identify affected products and resulting quantities. | FR-07, FR-08 |
| Process queued order | OMS order processor | One order is claimed, all items are validated, stock is updated atomically, and a terminal outcome is persisted. | FR-04, FR-05, FR-06, FR-10 |
| Generate low-stock alerts | OMS order processor | After successful stock updates, an alert is created for each affected product below threshold. | FR-07, FR-08 |

## Requirement-to-design and verification traceability

| Requirement | Planned design artifact or verification evidence |
| --- | --- |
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

These are planned verification artifacts. Results should be recorded when the corresponding implementation and tests exist; this requirements/design document does not claim those tests have already run.

## Scope traceability

| Scope decision | Rationale and trace |
| --- | --- |
| One store and one inventory location | Initial product model stores one stock quantity per product; see [data model](data-model.md). |
| Payment processing excluded | No payment workflow or payment data is defined in the project proposal. |
| Multiple stores/warehouses excluded | Multi-location inventory allocation is outside the initial release. |
| Supplier-side automated ordering excluded | Supplier integration and purchasing workflows are outside the initial release. |
| Authentication/access control unresolved | Must be decided before deployment with real business/customer data; see NFR-05. |
