# What is inside each service

Made by `npm run graphs` from the graph NestJS keeps of itself. Round boxes answer calls, and an arrow means "uses".

## Gateway

```mermaid
flowchart LR
  SupplyController([SupplyController])
  ProblemFilter
  StatusService
  AccessGuard
  AuthController([AuthController])
  OverviewController([OverviewController])
  ProductionController([ProductionController])
  SalesController([SalesController])
  AgentsController([AgentsController])
  AdminController([AdminController])
  Peers
  AccessGuard --> Peers
  AdminController --> Peers
  AdminController --> StatusService
  AgentsController --> Peers
  AuthController --> Peers
  OverviewController --> Peers
  ProductionController --> Peers
  SalesController --> Peers
  StatusService --> Peers
  SupplyController --> Peers
```

## Identity

```mermaid
flowchart LR
  IdentityService
  IdentityController([IdentityController])
  DataSource
  IdentityController --> IdentityService
  IdentityService --> DataSource
```

## Production

```mermaid
flowchart LR
  SeedService
  PulseService
  OutboxRelay
  OrdersService
  FloorService
  QualityService
  ReportsService
  ProductionController([ProductionController])
  DataSource
  Peers
  FloorService --> DataSource
  OrdersService --> DataSource
  OrdersService --> FloorService
  OrdersService --> Peers
  OutboxRelay --> DataSource
  OutboxRelay --> Peers
  ProductionController --> FloorService
  ProductionController --> OrdersService
  ProductionController --> QualityService
  ProductionController --> ReportsService
  PulseService --> DataSource
  PulseService --> FloorService
  PulseService --> OrdersService
  QualityService --> DataSource
  QualityService --> FloorService
  QualityService --> OrdersService
  QualityService --> Peers
  ReportsService --> DataSource
  SeedService --> DataSource
```

## Supply

```mermaid
flowchart LR
  SupplyController([SupplyController])
  OutboxRelay
  StockService
  SeedService
  PurchasingService
  DataSource
  Peers
  OutboxRelay --> DataSource
  OutboxRelay --> Peers
  PurchasingService --> DataSource
  PurchasingService --> StockService
  SeedService --> DataSource
  StockService --> DataSource
  SupplyController --> PurchasingService
  SupplyController --> StockService
```

## Sales

```mermaid
flowchart LR
  SeedService
  OutboxRelay
  FinanceService
  OrdersService
  SalesController([SalesController])
  DataSource
  Peers
  FinanceService --> DataSource
  OrdersService --> DataSource
  OrdersService --> Peers
  OutboxRelay --> DataSource
  OutboxRelay --> Peers
  SalesController --> FinanceService
  SalesController --> OrdersService
  SeedService --> DataSource
```

## Agents

```mermaid
flowchart LR
  AskService
  OutboxRelay
  AgentsService
  AgentsController([AgentsController])
  DataSource
  Peers
  AgentsController --> AgentsService
  AgentsController --> AskService
  AgentsService --> DataSource
  AgentsService --> Peers
  AskService --> Peers
  OutboxRelay --> DataSource
  OutboxRelay --> Peers
```
