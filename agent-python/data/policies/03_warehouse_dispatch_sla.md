# Warehouse Inventory & Dispatch SLA Policy

Effective Date: 2026-11-01
Policy ID: OPS-310

## Section 1: Regional Warehouse Allocation
Replacement shipments are fulfilled from the lowest-latency regional warehouse with positive available stock:
- `WH-EAST` serves US East Coast deliveries with a same-day dispatch cutoff at 16:00 EST.
- `WH-CENTRAL` serves Midwest and South Central deliveries with a same-day dispatch cutoff at 15:30 CST.

## Section 2: Shipment Mutation Safeguards
Triggering `POST /api/v2/warehouse/shipments` reserves inventory immediately and emits a carrier pickup manifest. Because this action creates an irreversible physical fulfillment event, operator authorization (`dev_admin` or `ops_supervisor` role) is mandatory before dispatch.
