# Technical Architecture Document: MySQL Database Integration & Synchronous State Persistence

**Project**: HOC Light • Lacto Enterprise B2B Platform  
**Target Environment**: Hostinger Shared/Cloud MySQL Database Node  
**Engine**: Node.js / Express Server with `mysql2/promise` Connection Pool  
**Version**: 2.4.0  

---

## 1. System Overview & Connection Architecture

The platform uses a **hybrid direct-persistence architecture** backed by Hostinger MySQL Database. Every mutation performed by users, customers, sales representatives, or administrators is instantly and synchronously committed into relational MySQL tables while maintaining high-availability fallback.

### 1.1 Hostinger MySQL Connection Specification
The server connects to Hostinger MySQL using an optimized connection pool managed via `mysql2/promise`.

```
                  +-----------------------------------+
                  |   Express Backend (server.ts)     |
                  +-----------------------------------+
                                    |
                        [ mysql2 / promise Pool ]
                                    |
        +---------------------------+---------------------------+
        |                                                       |
        v                                                       v
+-------------------------------+               +-------------------------------+
|   Relational Tables           |               |   KV Snapshot Table           |
|   - products                  |               |   - hoc_kv_store              |
|   - categories                |               |     (Full JSON commit for     |
|   - orders & order_items      |               |      instant state restore)   |
|   - enquiries                 |               +-------------------------------+
|   - members & customers       |
|   - settings                  |
|   - admin_audit_logs          |
+-------------------------------+
```

### 1.2 Environment Variables Configuration
Configure these environment variables in Hostinger's Node.js application environment or `.env`:

```ini
# Hostinger MySQL Database Credentials
MYSQL_HOST=localhost
MYSQL_USER=u123456789_hoc_user
MYSQL_PASSWORD=YourSecurePassword123!
MYSQL_DATABASE=u123456789_hoc_db
MYSQL_PORT=3306
```

---

## 2. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    MEMBERS ||--o{ ORDERS : "manages/creates"
    CUSTOMERS ||--o{ ORDERS : "places"
    ORDERS ||--|{ ORDER_ITEMS : "contains"
    CATEGORIES ||--o{ PRODUCTS : "categorizes"
    MEMBERS ||--o{ ADMIN_AUDIT_LOGS : "triggers"
    
    PRODUCTS {
        string id PK
        string model_number
        string name
        string category_id
        string category_name
        string wattage
        decimal price
        string status
        string main_image
        longtext data_json
    }

    CATEGORIES {
        string id PK
        string name
        string slug
        string description
        longtext data_json
    }

    ORDERS {
        string id PK
        string customer_id FK
        string shop_name
        string mobile
        string status
        decimal total_amount
        int total_items
        longtext data_json
    }

    ORDER_ITEMS {
        string id PK
        string order_id FK
        string product_id FK
        string model_number
        string item_name
        int quantity
        decimal unit_price
        string wattage
        longtext data_json
    }

    ENQUIRIES {
        string id PK
        string customer_name
        string mobile
        string email
        string shop_name
        string status
        longtext data_json
    }

    MEMBERS {
        string id PK
        string member_id
        string name
        string role
        string mobile
        string email
        string status
        longtext data_json
    }

    CUSTOMERS {
        string id PK
        string shop_name
        string owner_name
        string mobile
        string email
        string status
        longtext data_json
    }

    SETTINGS {
        string setting_key PK
        longtext setting_value
    }

    ADMIN_AUDIT_LOGS {
        int id PK
        string admin_user
        string action_type
        string entity_type
        string entity_id
        longtext details
        timestamp created_at
    }
```

---

## 3. DDL Table Schemas (SQL)

Run the following DDL statements to manually inspect or pre-provision tables on Hostinger MySQL via phpMyAdmin (or rely on server auto-provisioning):

```sql
-- 1. Key-Value Snapshot Store
CREATE TABLE IF NOT EXISTS hoc_kv_store (
  k VARCHAR(255) PRIMARY KEY,
  v LONGTEXT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Products Table
CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(255) PRIMARY KEY,
  model_number VARCHAR(255),
  name VARCHAR(255),
  category_id VARCHAR(255),
  category_name VARCHAR(255),
  wattage VARCHAR(100),
  price DECIMAL(12,2) DEFAULT 0,
  status VARCHAR(50) DEFAULT 'active',
  main_image TEXT,
  data_json LONGTEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Categories Table
CREATE TABLE IF NOT EXISTS categories (
  id VARCHAR(255) PRIMARY KEY,
  name VARCHAR(255),
  slug VARCHAR(255),
  description TEXT,
  data_json LONGTEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Orders Master Table
CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(255) PRIMARY KEY,
  customer_id VARCHAR(255),
  shop_name VARCHAR(255),
  mobile VARCHAR(100),
  status VARCHAR(100),
  total_amount DECIMAL(12,2) DEFAULT 0,
  total_items INT DEFAULT 0,
  data_json LONGTEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Order Line Items Table
CREATE TABLE IF NOT EXISTS order_items (
  id VARCHAR(255) PRIMARY KEY,
  order_id VARCHAR(255),
  product_id VARCHAR(255),
  model_number VARCHAR(255),
  item_name VARCHAR(255),
  quantity INT DEFAULT 1,
  unit_price DECIMAL(12,2) DEFAULT 0,
  wattage VARCHAR(100),
  data_json LONGTEXT,
  INDEX idx_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Customer Enquiries Table
CREATE TABLE IF NOT EXISTS enquiries (
  id VARCHAR(255) PRIMARY KEY,
  customer_name VARCHAR(255),
  mobile VARCHAR(100),
  email VARCHAR(255),
  shop_name VARCHAR(255),
  status VARCHAR(50) DEFAULT 'new',
  data_json LONGTEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. System Members & Staff Accounts Table
CREATE TABLE IF NOT EXISTS members (
  id VARCHAR(255) PRIMARY KEY,
  member_id VARCHAR(255),
  name VARCHAR(255),
  role VARCHAR(100),
  mobile VARCHAR(100),
  email VARCHAR(255),
  status VARCHAR(50) DEFAULT 'ACTIVE',
  data_json LONGTEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Customer Accounts Table
CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(255) PRIMARY KEY,
  shop_name VARCHAR(255),
  owner_name VARCHAR(255),
  mobile VARCHAR(100),
  email VARCHAR(255),
  status VARCHAR(50) DEFAULT 'pending',
  data_json LONGTEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Site Configurations & Settings Table
CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(255) PRIMARY KEY,
  setting_value LONGTEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Admin Action Audit Trail Table
CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  admin_user VARCHAR(255),
  action_type VARCHAR(255),
  entity_type VARCHAR(255),
  entity_id VARCHAR(255),
  details LONGTEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

---

## 4. API Endpoint Architecture & Synchronous Flow

### 4.1 Product Catalog Endpoints
- **`POST /api/products`** (Create Product)
  - **Auth**: Required (`MAIN_ADMIN`)
  - **Action**: Validates payload, normalizes base64 images to `/uploads/...` files, writes to memory, and invokes `saveToMySQL('hoc_app_db', db)`.
  - **MySQL Execution**: `INSERT INTO products` + `hoc_kv_store` upsert + `logAdminAuditAction`.

- **`PUT /api/products/:id`** (Update Product)
  - **Auth**: Required (`MAIN_ADMIN`)
  - **Action**: Updates specified fields, preserves existing images if unprovided, executes synchronous commit.

- **`DELETE /api/products/:id`** (Delete Product)
  - **Auth**: Required (`MAIN_ADMIN`)
  - **Action**: Removes product record from `products` table and updates `hoc_kv_store`.

### 4.2 Member & Credential Management Endpoints
- **`PUT /api/members/:id`** (Update Member Credentials)
  - **Auth**: Required (`MAIN_ADMIN`)
  - **Body**: `{ memberId, name, role, mobile, email, currentPassword, newPassword }`
  - **Validation**: Verifies `currentPassword` against stored SHA-256 hash before applying changes.
  - **Sync**: Updates both `members` table and `db.admin` credential mapping synchronously in MySQL.

### 4.3 Order & Procurement RFQ Flow
- **`POST /api/orders`** (Place New Order / Custom RFQ)
  - **Action**: Inserts master record into `orders` table and individual items into `order_items` table.
- **`PUT /api/orders/:id/status`** (Update Stage / Production / QC Status)
  - **Action**: Updates status, records timeline entry into `order_status_history`, and logs audit trail in MySQL.

---

## 5. Schema Migration & Zero-Downtime Startup Strategy

1. **Auto-Provisioning on Startup**:
   When the Node.js server starts on Hostinger (`node dist/server.cjs`), `initHostingerMySQLSync()` executes `initMySQLPool()`.

2. **Schema Audit**:
   `initMySQLPool()` verifies connection health and runs `CREATE TABLE IF NOT EXISTS` for all 10 tables.

3. **Data Restoration**:
   `loadFromMySQL('hoc_app_db')` reads the latest state snapshot from Hostinger MySQL. If data exists, it updates local state. If empty, it seeds initial data into Hostinger MySQL.

---

## 6. Admin Action Audit Logging

All administrative actions trigger `logAdminAuditAction`:

```typescript
await logAdminAuditAction(
  adminUser,    // e.g. "Main Administrator (admin)"
  actionType,   // e.g. "UPDATE_MEMBER_CREDENTIALS", "CREATE_PRODUCT"
  entityType,   // e.g. "MEMBER", "PRODUCT", "ORDER"
  entityId,     // e.g. "member-admin-1", "prod-101"
  detailsObj    // JSON summary of modified fields
);
```

Sample audit log row in `admin_audit_logs`:

| id | admin_user | action_type | entity_type | entity_id | details | created_at |
|---|---|---|---|---|---|---|
| 1 | Main Administrator (admin) | UPDATE_MEMBER_CREDENTIALS | MEMBER | member-admin-1 | `{"memberId":"admin_head","passwordUpdated":true}` | 2026-10-12 06:35:00 |

---

## 7. Hostinger Deployment Verification Checklist

- [x] Set `Entry File` in Hostinger UI to `dist/server.cjs` (or `server.cjs`).
- [x] Configure MySQL environment variables in Hostinger environment.
- [x] Verify `/api/health` returns `{"status":"ok"}`.
- [x] Confirm phpMyAdmin displays all 10 tables with populated records.
- [x] Test editing Main Admin username and password, then logging out and logging back in with new credentials.
