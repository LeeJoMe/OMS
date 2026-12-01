# OMS Architecture and Design

**Combined design deliverables for parent issue #6 and task issues #7, #8, and #9**

---

# Issue #7 - Architecture and Data Flow

This document describes the **implemented** single-store Inventory and Order Management System (OMS) architecture and data flow. The final solution consists of a React/TypeScript frontend, a FastAPI REST API, MongoDB Atlas persistence, Azure Storage Queue messaging, and a queue-triggered Azure Function for asynchronous order processing.

The React frontend and FastAPI backend are deployed together on a single Azure App Service, while the Azure Function executes independently and processes queued orders asynchronously. MongoDB Atlas serves as the system of record for products, orders, and alerts.

---

## Component and Deployment View



The React application communicates only with the public FastAPI REST API. It never accesses MongoDB or Azure Storage Queue directly.

In the implemented deployment model:

- The React frontend is built into static files and packaged with the FastAPI backend.
- Both frontend and API are hosted on a single Azure App Service.
- API endpoints are exposed under the `/api` route prefix.
- React client-side routes are served using an `index.html` fallback.
- Azure Storage Queue acts only as a delivery mechanism.
- MongoDB remains the authoritative source of truth for products, orders, and alerts.
- The Azure Function processes queued orders independently of the API.

This deployment approach eliminates the need for cross-origin (CORS) configuration because both frontend and backend share the same origin.

---

## Component Responsibilities

| Component | Responsibility | Boundary |
|------------|---------------|-----------|
| React Frontend | Product, order, dashboard, and alert screens; client-side routing and presentation | Calls FastAPI endpoints under the `/api` route prefix; contains no persistence logic or credentials |
| FastAPI REST API | Request validation, product management, order creation, dashboard aggregation, alert retrieval, queue publication, and hosting of the React build | Uses repositories and application services; does not process orders synchronously |
| MongoDB Repositories | Persist and retrieve products, orders, and alerts | Hide MongoDB-specific queries and mappings behind repository abstractions |
| Azure Storage Queue | Buffer order-created messages for asynchronous processing and retry | Carries order identifiers and event identifiers; does not store authoritative inventory state |
| Azure Function | Consume queue messages, enforce idempotency, validate inventory, process orders, update stock, and create alerts | Uses the same persistence and domain contracts as the API |
| Alert Processing | Evaluate inventory thresholds and create low-stock alerts | Executed directly inside the Azure Function processing transaction |

---

## Order and Inventory Data Flow

1. Staff submits an order through the React frontend.

2. FastAPI validates product identifiers and requested quantities.

3. The API persists a new order with **PENDING** status.

4. The API publishes an order-created message containing an order identifier and event identifier to Azure Storage Queue.

5. The API returns the order identifier and pending status without waiting for inventory processing.

6. The Azure Function atomically claims the order for processing and checks whether it has already reached a terminal state.

7. Duplicate queue deliveries are handled through idempotent processing logic, ensuring inventory is never decremented twice.

8. Before changing inventory, the processor validates all referenced products and confirms that requested quantities can be fulfilled.

9. Missing products or insufficient inventory fail the entire order.

10. Stock decrements, alert creation, and successful order completion are committed together in a MongoDB transaction.

11. After inventory updates, the processor evaluates resulting stock quantities against configured low-stock thresholds.

12. Alerts are generated only when resulting stock is **strictly below** the threshold.

13. Successfully completed orders are marked **PROCESSED**.

14. Orders that cannot be fulfilled are marked **FAILED** without partially decrementing inventory.

---

## Persistence and Reliability Boundaries

The primary logical collections are:

- Products
- Orders
- Alerts

Repository abstractions keep MongoDB filters, collection names, and document mappings outside API routes and business logic.

MongoDB Atlas transactions are used to ensure that:

- Inventory updates
- Alert creation
- Order status changes

are committed atomically.

Queue delivery is treated as **at-least-once delivery**. As a result:

- Queue messages may be delivered more than once.
- The Azure Function must support retries safely.
- Duplicate deliveries must not decrement stock multiple times.
- Duplicate deliveries must not create duplicate effects.

### Known Reliability Limitation

Order persistence and queue publication are implemented as separate operations rather than a single atomic transaction.

A failure between database persistence and queue publication could leave an order persisted without a corresponding queue message.

A **Transactional Outbox Pattern** has been identified as a future enhancement to address this reliability gap.

---

## Deployment and Configuration Boundaries

- Serve the React application and FastAPI API over HTTPS.
- Host frontend and backend together using a single Azure App Service deployment.
- Store MongoDB and Azure Storage credentials outside source code.
- Never place secrets in the frontend bundle.
- Grant each runtime only the minimum permissions required.
- Keep environment-specific settings outside application code.
- Authentication and authorization remain outside the approved project scope and should be added before production use.


---

# Issue #8 - Diagrams and Design Patterns

This design models the implemented OMS domain structure, repository boundaries, inventory-processing workflow, and supporting design patterns.

---
## Use Case Diagram

![OMS use-case diagram](./Use%20Case%20Diagram.png)

## Class Diagram

![OMS UML class diagram](./Class%20Diagram.png)

## Sequence Diagram

### Order Placement and Asynchronous Processing

![Order placement and asynchronous processing sequence](./Sequence%20diagram%20-%20order%20placement%20and%20asynchronous%20processing.png)

### Stock Update and Low-Stock Alert

![Stock update and low-stock alert sequence](./Sequence%20diagram%20-%20stock%20update%20and%20low-stock%20alert%20%28inside%20the%20processing%20transaction%29.png)

### Product Management

![Product management sequence for adding, updating, and deleting products](./Sequence%20diagram%20manage%20products%20%28add%2C%20update%2C%20delete%29.png)


---

## Repository Pattern

ProductRepository, OrderRepository, and AlertRepository define persistence operations using domain objects and identifiers.

This pattern:

- Isolates MongoDB-specific concerns.
- Reduces coupling between business logic and storage technologies.
- Supports testing through repository substitution.
- Centralizes transaction participation.

Repository methods involved in transactional processing must use the same transaction context to preserve atomicity.

---

## MVVM-Style Presentation Pattern

The frontend follows an MVVM-style structure.

### Views

React page components function as Views:

- Products Page
- Orders Page
- Alerts Page
- Dashboard Page

### ViewModels

Feature-specific hooks act as ViewModels:

- Products ViewModel
- Orders ViewModel
- Dashboard ViewModel
- Alerts ViewModel

### Models

Typed feature models, inventory rules, and API client abstractions form the Model boundary.

This separation:

- Improves maintainability
- Improves testability
- Keeps rendering independent from business and API concerns

---

## Queue-Based Load Leveling

OMS uses Azure Storage Queue and a queue-triggered Azure Function to decouple order submission from inventory processing.

Benefits include:

- Fast API response times
- Processing isolation
- Queue buffering during spikes
- Independent scaling of processing workloads

---

## Asynchronous Request-Reply

OMS implements the Asynchronous Request-Reply pattern.

The order API:

1. Accepts and validates an order.
2. Persists the order as PENDING.
3. Publishes a queue message.
4. Returns an immediate response.

Clients later retrieve the final order outcome through persisted order status records.

---

## Idempotent Consumer with Lease Recovery

The Azure Function implements:

- Atomic order claiming
- Terminal-state checks
- Lease-based recovery
- Retry-safe processing

These mechanisms ensure:

- Duplicate queue deliveries cannot decrement inventory twice.
- Interrupted processing can be recovered safely.
- Only one processor instance can own work at a time.

---

## Alert Handling and Transactional Consistency

The original design proposed an Observer-style approach in which stock updates generated domain events consumed by alert-processing observers.

During implementation, this design was simplified.

Low-stock evaluation and alert persistence are performed directly within the Azure Function order processor during transaction execution.

This approach ensures:

- Inventory updates
- Alert creation
- Order completion

are committed together as a single transactional unit.

The deployed OMS therefore does **not** implement a separate Observer abstraction.

---

## Type and Invariant Notes

- `stockQuantity`, `lowStockThreshold`, and `OrderItem.quantity` are whole numbers.
- Order quantity must be greater than zero.
- A product at exactly its threshold does not generate a low-stock alert.
- Alert generation uses a strictly less-than comparison.
- Orders contain one or more items.
- Orders transition from PENDING to either PROCESSED or FAILED.
- Processing is idempotent using order and event identifiers.
- Duplicate queue deliveries cannot create duplicate inventory updates.
- Missing products fail the entire order.
- Insufficient inventory fails the entire order.
- Repository implementations remain infrastructure concerns and are not exposed directly to domain logic.

---

## Related Design Artifacts

- OMS Architecture and Data Flow
- Order and Stock-Alert Sequence Diagrams

---

# Issue #9 - Order and Stock-Alert Sequences

These sequence diagrams describe the implemented OMS workflow, including:

- API order submission
- Asynchronous Azure Queue processing
- Transactional inventory updates
- Low-stock alert creation
- Duplicate-delivery handling
- Persisted order lifecycle management

---

## 1. Order Placement and Asynchronous Processing


The API response confirms that an order has been accepted for asynchronous processing rather than immediately completed.

Key characteristics:

- Orders begin in PENDING state.
- Queue publication occurs after validation and persistence.
- Processing occurs asynchronously.
- Clients retrieve final status from persisted order records.
- Queue publication failures must be visible to callers and operational logs.

---

## 2. Low-Stock Alert Processing



Alert generation occurs only after successful inventory updates.

If an order cannot be fulfilled:

- Inventory is not modified.
- No alert is generated.
- The order is marked FAILED.

Alert persistence occurs inside the same transaction as inventory updates and order completion.

---

## Processing and Persistence Rules

- Validate all products and quantities before modifying inventory.
- Persist inventory updates, alerts, and order status atomically.
- Use MongoDB Atlas transactions for consistency.
- Treat Azure Queue delivery as at-least-once delivery.
- Handle duplicate deliveries through idempotent processing.
- Generate alerts only when resulting quantity is strictly below threshold.
- Record permanent failures in persisted order state and operational logs.
- Retry transient failures without duplicating committed effects.
- Keep queue publication separate from request validation.
- Invalid orders are never queued.

---
