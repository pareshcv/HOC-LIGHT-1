# Implementation Plan: Technical Document for MySQL Integration Architecture

Create a comprehensive technical document `docs/MYSQL_DATABASE_ARCHITECTURE.md` outlining the complete system architecture, database schema, API endpoints, synchronous persistence flow, schema migration strategy, and audit logging system.

## Proposed Document Sections

1. **System Overview & Connection Architecture**:
   - Explanation of Hostinger MySQL connection pool setup using `mysql2/promise`.
   - Environment variables setup (`MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_PORT`).
   - Dual-persistence architecture (`hoc_kv_store` snapshot + relational MySQL tables).

2. **Entity-Relationship (ER) Diagram & DDL Table Schemas**:
   - Complete SQL DDL scripts for all 10 MySQL tables:
     - `hoc_kv_store`
     - `products`
     - `categories`
     - `orders`
     - `order_items`
     - `enquiries`
     - `members`
     - `customers`
     - `settings`
     - `admin_audit_logs`

3. **API Endpoint Architecture for Synchronous Persistence**:
   - Specification of REST API routes (`/api/products`, `/api/categories`, `/api/orders`, `/api/enquiries`, `/api/members`, `/api/customers`, `/api/settings`).
   - Payload specifications, request validation, transaction commits, and error handling.

4. **Schema Migration & Auto-Provisioning Strategy**:
   - Zero-downtime startup auto-verification script explanation (`initMySQLPool` and `CREATE TABLE IF NOT EXISTS`).
   - Migration procedure for importing existing JSON/front-end state into Hostinger MySQL tables.

5. **Admin Action Audit Logging**:
   - Detailed specification of `admin_audit_logs` table schema and `logAdminAuditAction` implementation.

## Verification Plan
- Verify that `docs/MYSQL_DATABASE_ARCHITECTURE.md` is correctly written to `docs/MYSQL_DATABASE_ARCHITECTURE.md`.
- Run `compile_applet` to ensure code and documentation dependencies compile without errors.
