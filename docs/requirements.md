# OMS Project Requirements and Grading

**Project:** OMS — A Web-Based Inventory & Order Management System
**Path:** Path 1, Application Development Project
**Status:** Planning baseline based on the project proposal

This document follows the course project grading structure and maps each required deliverable to the OMS proposal, acceptance criteria, and GitHub backlog. Deliverable descriptions describe planned work; implementation results and evidence should be added as the project progresses.

## Project Requirements and Grading

### Project Proposal – 10%

- **Problem statement and motivation:** Small retailers often use spreadsheets or manual processes for inventory and orders, leading to stockouts, overstocking, and fulfillment errors. OMS aims to improve accuracy and operational visibility with a lightweight web application.
- **Objectives and scope:** Staff can manage products and stock, place and process customer orders, receive configurable low-stock alerts, and view inventory and recent orders. Payment processing, multiple stores or warehouses, and automated supplier ordering are out of scope.
- **Team members and responsibilities:** Leena Jose is the sole contributor and is responsible for project coordination, requirements, design, implementation, testing, and documentation.
- **Proposed technical artifact:** A responsive React frontend, Python/FastAPI REST API, MongoDB Atlas database, Azure Storage Queue, and queue-triggered Azure Function. The frontend is planned for Azure Static Web Apps and the API for Azure App Service, subject to available Azure for Students resources.
- **Development or research approach:** Agile, iterative development with UML modeling, Repository and Observer patterns, and test-driven development for core business logic using pytest.
- **Preliminary schedule:** Sprint dates and deliverables are tracked in the [sprint backlog reference](project-backlog-reference.md) and the GitHub Project. See also [Story #34](https://github.com/LeeJoMe/OMS/issues/34) for project-management and sprint delivery.

### Requirements or Research Planning – 20%

- **Application path:** Functional and non-functional requirements, appropriate models, and traceability.
- **Research/tool path:** Not applicable; this is an application development project.

#### Actors

| Actor | Responsibility |
| --- | --- |
| Retail staff | Maintain product and stock information, create orders, and review inventory, orders, and alerts. |
| OMS order processor | Consume queued order events, validate and process orders, update inventory, and create alerts. |
| Project owner/developer | Configure, deploy, test, and maintain the application and its documentation. |

#### Functional requirements

Acceptance criteria are intended to be verified through API/UI checks or automated tests.

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| FR-01 | Maintain products | Staff can create, view, update, and remove a product. A product has a unique identifier, name, current stock quantity, and configurable low-stock threshold. Invalid or missing required fields are rejected with a useful error. |
| FR-02 | Validate inventory values | Stock quantity and low-stock threshold are non-negative whole numbers. Invalid values are rejected and do not change stored product data. |
| FR-03 | Create orders | Staff can submit an order containing one or more product identifiers and positive whole-number quantities. The API validates and records the order, returning an order identifier and initial processing status. Invalid orders are not queued. |
| FR-04 | Process orders asynchronously | A valid order is submitted to Azure Storage Queue and processed by the queue-triggered Azure Function. The API acknowledges order creation without waiting for queue processing. The order exposes pending, processed, and failed states. |
| FR-05 | Update inventory for orders | Successful processing decreases each ordered product's stock by the requested quantity and records the result on the order. A missing product or insufficient stock fails the order without decrementing any product in that order. |
| FR-06 | Handle repeated queue delivery safely | Processing the same order event more than once does not decrement stock more than once or create duplicate order effects. |
| FR-07 | Generate low-stock alerts | After a successful stock update, OMS creates an alert for each affected product whose quantity is below its configured threshold. The alert identifies the product and resulting quantity. A product exactly at its threshold does not trigger this rule. |
| FR-08 | View alerts | Staff can view persisted low-stock alerts in the application. Alert generation and display reflect successfully processed inventory changes. |
| FR-09 | View dashboard | The dashboard summarizes current inventory status and recent orders, including relevant order-processing status and low-stock information. Values come from persisted application data rather than hard-coded examples. |
| FR-10 | Report errors and processing outcomes | Validation and application errors are returned in a form the UI can present. Queue-processing failures are recorded against the order or in operational logs and are not reported as successful processing. |

#### Non-functional requirements

The numeric values below are initial project acceptance targets, not production guarantees. Measure them in a local or deployed test environment and revise them if implementation constraints or Azure student-tier limits make them infeasible.

| ID | Quality attribute | Acceptance criteria |
| --- | --- | --- |
| NFR-01 | Responsiveness | With up to 10 concurrent users and a seeded dataset of 1,000 products and 1,000 orders, product and dashboard reads complete within 2 seconds at the 95th percentile; order creation responds within 2 seconds without waiting for queue processing. Measure at the API boundary, excluding external network time. |
| NFR-02 | Responsive usability | Product, order, and dashboard workflows remain usable at viewport widths of 360 px and 1280 px without horizontal page scrolling. Labels, validation messages, loading, and error states are visible and associated with the relevant action. |
| NFR-03 | Data integrity | Automated tests verify rejected requests do not mutate stored data, successful orders decrement stock exactly once, and failed orders do not partially decrement stock. |
| NFR-04 | Reliability of asynchronous work | Queue processing is idempotent. Transient failures can be retried without corrupting order or inventory state; permanently failing messages are observable for investigation. |
| NFR-05 | Security and configuration | Production secrets and database/queue credentials are provided through deployment configuration or secret storage, never committed or exposed in frontend bundles. Deployed traffic uses HTTPS. Real business or customer data is not used until an authentication/access-control approach is decided and configured. |
| NFR-06 | Testability | Core order validation, stock calculations, threshold behavior, and duplicate-processing protection have automated pytest coverage. Tests do not require production credentials or mutate production data. |
| NFR-07 | Maintainability | API, persistence, and asynchronous processing responsibilities are separated. MongoDB access is behind the Repository abstraction, and queue-driven processing is independently testable. Setup and deployment steps are documented. |
| NFR-08 | Browser support | Primary workflows work in current stable versions of Chrome, Edge, and Firefox. |
| NFR-09 | Observability | Logs identify order-processing outcomes and failures with an order identifier and error context, without logging credentials or unnecessary customer data. |

#### Business rules, assumptions, and exclusions

1. A low-stock alert is generated when stock is **less than** the configured threshold, not when equal to it.
2. An order is not considered processed until its queued event is handled successfully. Pending orders must not appear to have already changed stock.
3. A missing product or insufficient stock fails the entire order without partially changing inventory.
4. Duplicate queue delivery is expected; processing must be idempotent.
5. The initial release models one store and one stock quantity per product.
6. Staff authentication and authorization are not specified in the proposal and must be decided before real-data deployment.
7. Numeric performance targets are initial test goals; actual conditions and results should be recorded in the final report.
8. Payment processing, multiple stores or warehouses, and supplier-side automated ordering are out of scope.

#### Traceability to proposal objectives

| Proposal objective | Requirements |
| --- | --- |
| Add, update, and remove products and stock levels | FR-01, FR-02 |
| Create and process orders, decrementing inventory | FR-03–FR-06 |
| Generate alerts below a configurable threshold | FR-07, FR-08 |
| Process orders asynchronously through an event-driven queue | FR-04, FR-06, NFR-04 |
| Summarize inventory and recent orders on a dashboard | FR-09 |
| Deliver a responsive, tested web application | NFR-02, NFR-06, NFR-08 |
| Protect configuration and support cloud deployment | NFR-05, NFR-07, NFR-09 |

### Software Design or Technical Approach – 25%

- **Application path:** Architecture, appropriate design models, and justification of major design decisions.
- **Research/tool path:** Not applicable; this is an application development project.
- **Architecture:** React communicates with a FastAPI REST API. The API and Azure Function use MongoDB Atlas through the Repository abstraction. The API sends order events to Azure Storage Queue; an Azure Function queue trigger processes them, updates inventory, and creates alerts. The frontend is planned for Azure Static Web Apps and the API for Azure App Service.
- **Design models:** The UML use-case diagram will model staff workflows; the class diagram will describe the domain and key components; sequence diagrams will model order placement and stock-alert generation.
- **Design patterns:** Repository abstracts MongoDB data access. Observer-style event handling supports decoupled stock-alert behavior, with the queue separating order submission from processing.
- **Backlog links:** [Story #6: Document OMS architecture and design](https://github.com/LeeJoMe/OMS/issues/6); [Task #7: Architecture and data flow](https://github.com/LeeJoMe/OMS/issues/7); [Task #8: Class diagram and patterns](https://github.com/LeeJoMe/OMS/issues/8); [Task #9: Sequence diagrams](https://github.com/LeeJoMe/OMS/issues/9).

### Implementation, Testing, or Evaluation – 20%

- Functional source code, prototype, tool, scripts, or experiment.
  - Product and inventory workflows: [Story #10](https://github.com/LeeJoMe/OMS/issues/10), [Story #15](https://github.com/LeeJoMe/OMS/issues/15).
  - Asynchronous processing and alerts: [Story #19](https://github.com/LeeJoMe/OMS/issues/19).
  - Planned components and workflows: React UI, FastAPI endpoints, MongoDB Atlas persistence, Azure Storage Queue, and Azure Function.
- Testing or verification of the technical artifact.
  - Core order validation and stock calculations will follow a test-driven approach using pytest.
  - Unit and integration tests cover product/order validation, stock updates, threshold alerts, duplicate queue delivery, and error cases.
  - End-to-end tests cover order placement through asynchronous processing and dashboard/alert display.
  - Backlog links: [Task #12: Product validation tests](https://github.com/LeeJoMe/OMS/issues/12), [Task #18: Order and stock tests](https://github.com/LeeJoMe/OMS/issues/18), [Task #23: Queue and alert tests](https://github.com/LeeJoMe/OMS/issues/23), [Task #26: End-to-end tests](https://github.com/LeeJoMe/OMS/issues/26).
- Results and evidence of evaluation.
  - Record automated test results, integration behavior, responsive UI checks, and measured performance against NFR-01 in the final report.
- Documentation of limitations and unresolved issues.
  - Track unresolved access-control and alert-repeat behavior decisions below; document Azure student-tier constraints and other implementation limitations in the final report.
  - Integration and report backlog: [Story #24](https://github.com/LeeJoMe/OMS/issues/24), [Task #27: Defect fixes and regression coverage](https://github.com/LeeJoMe/OMS/issues/27), [Task #28: Final report](https://github.com/LeeJoMe/OMS/issues/28).

### Project Management – 10%

- **Team members’ roles and contributions:** Leena Jose is the solo contributor and owns coordination, analysis, design, implementation, testing, and documentation. Contributions are traceable through GitHub issues and linked commits.
- **Work Breakdown Structure, backlog, or task plan:** User stories and tasks are GitHub Issues organized by sprint. See the [sprint-by-sprint backlog reference](project-backlog-reference.md) and the [GitHub Project board](https://github.com/users/LeeJoMe/projects/2).
- **Effort and schedule estimates:** Tasks carry effort estimates; GitHub milestones and iterations organize planned work. Sprint dates follow the proposal: Oct 1–7 requirements/modeling; Oct 8–14 architecture/design; Oct 15–Nov 5 core implementation; Nov 6–19 queue/function integration; Nov 20–Dec 3 end-to-end testing and report; Dec 4–11 presentation.
- **Progress tracking using a project board, sprint plan, or Gantt chart:** Use GitHub Projects to move work through backlog, in progress, in review, and done. Review actual progress at sprint end and adjust the next sprint scope as needed.
- **Backlog links:** [Story #34: Project management and sprint delivery](https://github.com/LeeJoMe/OMS/issues/34), [Task #35: Board and sprint workflow](https://github.com/LeeJoMe/OMS/issues/35), [Task #36: Estimates and traceability](https://github.com/LeeJoMe/OMS/issues/36), [Task #37: Sprint reviews and scope adjustments](https://github.com/LeeJoMe/OMS/issues/37).

### Final Report and Presentation – 15%

- **Organized and professional final report:** The report will present the problem, requirements, design, implementation, testing/evaluation evidence, outcomes, limitations, and lessons learned. See [Task #28](https://github.com/LeeJoMe/OMS/issues/28).
- **Clear presentation of the process, technical work, results, and lessons learned:** Presentation materials will explain the development process, architecture, design patterns, application behavior, verification results, and project conclusions.
- **Professional presentation and demonstration:** Demonstrate product and inventory management, order placement, asynchronous processing, and low-stock alert generation. Prepare and rehearse the demonstration using [Story #29](https://github.com/LeeJoMe/OMS/issues/29), [Task #30](https://github.com/LeeJoMe/OMS/issues/30), and [Task #31](https://github.com/LeeJoMe/OMS/issues/31).
- **Participation of all team members:** The project is completed by one contributor, Leena Jose, who will present the work and demonstrate the artifact.
- Final submission and presentation are tracked in [Task #32](https://github.com/LeeJoMe/OMS/issues/32).

**TOTAL: 100%**

## Open decisions

- What authentication/access-control mechanism, if any, will protect staff workflows before deployment with real data?
- Should alerts be re-created every time a product remains below threshold, or only when it crosses from at/above threshold to below?
- Are the initial performance dataset and concurrency targets appropriate for the expected demonstration environment?
