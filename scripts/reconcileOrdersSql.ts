import { withReadOnlyMySQLConnection, withMySQLSchemaMigrationConnection, refreshOrdersSqlCutoverReadiness, getOrdersSqlSchemaMigrationPlan, applyOrdersSqlSchemaMigration, initMySQLPool, buildOrderItemSyncPlan, collectDeletedOrderIdsFromAuditLogs, normalizeOrderStatusForSql } from '../server/mysqlAdapter';

export type OrdersSqlArguments = { mode: 'reconcile' | 'backfill' | 'preflight' | 'audit-accounting' | 'migrate-schema'; apply: boolean; preferKv?: boolean };

export function parseOrdersSqlArguments(argv: string[]): OrdersSqlArguments {
  if (argv.length === 1 && argv[0] === '--reconcile') return { mode: 'reconcile', apply: false };
  if (argv.length === 1 && argv[0] === '--preflight') return { mode: 'preflight', apply: false };
  if (argv.length === 1 && argv[0] === '--audit-accounting') return { mode: 'audit-accounting', apply: false };
  if (argv.length === 2 && argv[0] === '--migrate-schema' && argv[1] === '--dry-run') return { mode: 'migrate-schema', apply: false };
  if (argv.length === 3 && argv[0] === '--migrate-schema' && argv[1] === '--apply' && argv[2] === '--confirm-backup') return { mode: 'migrate-schema', apply: true };
  if (argv[0] === '--backfill') {
    const flags = argv.slice(1);
    const preferKvFlags = flags.filter(flag => flag === '--prefer-kv').length;
    const backfillFlags = flags.filter(flag => flag !== '--prefer-kv');
    const preferKv = preferKvFlags === 1;
    if (preferKvFlags <= 1 && backfillFlags.length === 1 && backfillFlags[0] === '--dry-run') {
      return preferKv ? { mode: 'backfill', apply: false, preferKv: true } : { mode: 'backfill', apply: false };
    }
    if (preferKvFlags <= 1 && backfillFlags.length === 2 && backfillFlags[0] === '--apply' && backfillFlags[1] === '--confirm-backup') {
      return preferKv ? { mode: 'backfill', apply: true, preferKv: true } : { mode: 'backfill', apply: true };
    }
  }
  throw new TypeError('Usage: npm run reconcile:orders-sql -- --preflight | --audit-accounting | --migrate-schema --dry-run | --migrate-schema --apply --confirm-backup | --reconcile | --backfill [--prefer-kv] --dry-run | --backfill [--prefer-kv] --apply --confirm-backup');
}

function parseJson(value: unknown): any {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return null; }
}

function millis(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const result = value instanceof Date ? value.getTime() : new Date(String(value)).getTime();
  return Number.isFinite(result) ? result : null;
}

function orderTimestamp(order: any): number | null {
  return millis(order?.updatedAt || order?.updated_at || order?.createdAt || order?.created_at);
}

export function buildOrdersSqlBackfillPlan(
  snapshotOrders: any[],
  sqlRows: any[],
  tombstoneIds: ReadonlySet<string>,
  preferKv = false
): { ordersToWrite: any[]; sqlNewerIds: string[]; tombstonedIds: string[]; equalOrAmbiguousIds: string[] } {
  const sqlById = new Map(sqlRows.map(row => [String(row?.id || '').trim(), row]));
  const ordersToWrite: any[] = [];
  const sqlNewerIds: string[] = [];
  const tombstoned: string[] = [];
  const equalOrAmbiguous: string[] = [];
  for (const order of snapshotOrders) {
    const id = String(order?.id || '').trim();
    if (!id) continue;
    if (tombstoneIds.has(id)) {
      tombstoned.push(id);
      continue;
    }
    const sql = sqlById.get(id);
    if (!sql) {
      ordersToWrite.push(order);
      continue;
    }
    const sqlOrder = parseJson(sql.data_json);
    const kvTime = orderTimestamp(order);
    const sqlTime = millis(sql.updated_at) ?? orderTimestamp(sqlOrder);
    if (sqlTime !== null && kvTime !== null && sqlTime > kvTime) {
      sqlNewerIds.push(id);
      if (preferKv) ordersToWrite.push(order);
      continue;
    }
    if (sqlTime === null || kvTime === null || sqlTime === kvTime) {
      equalOrAmbiguous.push(id);
      if (preferKv) ordersToWrite.push(order);
      continue;
    }
    ordersToWrite.push(order);
  }
  return {
    ordersToWrite,
    sqlNewerIds: sqlNewerIds.sort(),
    tombstonedIds: tombstoned.sort(),
    equalOrAmbiguousIds: equalOrAmbiguous.sort()
  };
}

export type OrdersScan = {
  snapshot: any;
  sqlOrders: any[];
  sqlStockGeneral: any[];
  sqlStockJvRecords: any[];
  sqlTombstones: any[];
  sqlOrderItemTombstones?: any[];
};

async function readScan(): Promise<OrdersScan> {
  return withReadOnlyMySQLConnection(async connection => {
    const [snapshotResult]: any = await connection.execute("SELECT v FROM hoc_kv_store WHERE k = 'hoc_app_db' LIMIT 1");
    const snapshot = parseJson(Array.isArray(snapshotResult) ? snapshotResult[0]?.v : null);
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) throw new Error('The canonical hoc_app_db snapshot is missing or invalid.');
    const [orders]: any = await connection.execute('SELECT id, status, order_status, archived_at, total_amount, total_items, sales_rep_id, reference_mobile, updated_at, data_json FROM orders ORDER BY id');
    const [stockGeneral]: any = await connection.execute('SELECT id, created_at, data_json FROM stock_general ORDER BY id');
    const [stockJvRecords]: any = await connection.execute('SELECT id, created_at, data_json FROM stock_jv_records ORDER BY id');
    const [tombstones]: any = await connection.execute("SELECT id FROM deleted_records WHERE entity_type = 'order' ORDER BY id");
    const [itemTombstones]: any = await connection.execute("SELECT id FROM deleted_records WHERE entity_type = 'order_item' ORDER BY id");
    let itemTombstoneRows: any[] = [];
    const [itemTombstoneColumns]: any = await connection.execute("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_item_tombstones' AND COLUMN_NAME = 'item_id' LIMIT 1");
    if (Array.isArray(itemTombstoneColumns) && itemTombstoneColumns.length) {
      const [rows]: any = await connection.execute('SELECT item_id AS id FROM order_item_tombstones ORDER BY item_id');
      itemTombstoneRows = Array.isArray(rows) ? rows : [];
    }
    return {
      snapshot,
      sqlOrders: Array.isArray(orders) ? orders : [],
      sqlStockGeneral: Array.isArray(stockGeneral) ? stockGeneral : [],
      sqlStockJvRecords: Array.isArray(stockJvRecords) ? stockJvRecords : [],
      sqlTombstones: Array.isArray(tombstones) ? tombstones : [],
      sqlOrderItemTombstones: [...(Array.isArray(itemTombstones) ? itemTombstones : []), ...itemTombstoneRows]
    };
  });
}

function tombstonesFromSnapshot(snapshot: any): Set<string> {
  const ids = new Set<string>(
    (Array.isArray(snapshot?.deletedOrderIds) ? snapshot.deletedOrderIds : [])
      .map((id: unknown) => String(id || '').trim()).filter(Boolean)
  );
  for (const id of collectDeletedOrderIdsFromAuditLogs(Array.isArray(snapshot?.auditLogs) ? snapshot.auditLogs : [])) ids.add(id);
  return ids;
}

function createReport(scan: OrdersScan, mode: 'reconcile' | 'backfill', preferKv = false) {
  const snapshotOrders = Array.isArray(scan.snapshot.orders) ? scan.snapshot.orders : [];
  const tombstones = tombstonesFromSnapshot(scan.snapshot);
  for (const row of scan.sqlTombstones) tombstones.add(String(row.id));
  const plan = buildOrdersSqlBackfillPlan(snapshotOrders, scan.sqlOrders, tombstones, preferKv);
  const sqlIds = new Set(scan.sqlOrders.map(row => String(row.id)));
  const kvIds = new Set(snapshotOrders.map((row: any) => String(row?.id || '')).filter(Boolean));
  return {
    mode,
    readOnly: true,
    orders: {
      kvCount: kvIds.size,
      sqlCount: sqlIds.size,
      missingInSql: [...kvIds].filter(id => !sqlIds.has(id) && !tombstones.has(id)).length,
      missingInKv: [...sqlIds].filter(id => !kvIds.has(id)).length,
      kvNewer: plan.ordersToWrite.filter(order =>
        sqlIds.has(String(order.id)) &&
        !plan.equalOrAmbiguousIds.includes(String(order.id)) &&
        !plan.sqlNewerIds.includes(String(order.id))
      ).length,
      sqlNewer: plan.sqlNewerIds.length,
      equalOrAmbiguous: plan.equalOrAmbiguousIds.length,
      ...(preferKv ? { kvPreferred: plan.equalOrAmbiguousIds.length + plan.sqlNewerIds.length } : {}),
      tombstoned: plan.tombstonedIds.length
    },
    sideEffects: {
      kvStockGeneralCount: Array.isArray(scan.snapshot.stockGeneral) ? scan.snapshot.stockGeneral.length : null,
      sqlStockGeneralCount: scan.sqlStockGeneral.length,
      stockGeneralMissingInSql: countMissingSideEffectIds(scan.snapshot.stockGeneral, scan.sqlStockGeneral),
      kvStockJvRecordCount: Array.isArray(scan.snapshot.stockJvRecords) ? scan.snapshot.stockJvRecords.length : null,
      sqlStockJvRecordCount: scan.sqlStockJvRecords.length,
      stockJvRecordsMissingInSql: countMissingSideEffectIds(scan.snapshot.stockJvRecords, scan.sqlStockJvRecords)
    },
    note: preferKv ? 'KV is authoritative for every non-tombstoned snapshot Order, including timestamp-equal, ambiguous, or SQL-newer rows. SQL-only rows and tombstones remain preserved; order-linked stock side effects are reconciled independently.' : 'Order-linked stock side-effect rows are reconciled independently of header changes; newer and timestamp-ambiguous SQL rows are preserved.'
  };
}

function countMissingSideEffectIds(kvRows: unknown, sqlRows: any[]): number | null {
  if (!Array.isArray(kvRows)) return null;
  const sqlIds = new Set(sqlRows.map(row => String(row?.id || '').trim()).filter(Boolean));
  return kvRows.filter((row: any) => row?.id && !sqlIds.has(String(row.id).trim())).length;
}

function sideEffectTimestamp(record: any): number | null {
  return millis(record?.updatedAt || record?.updated_at || record?.timestamp || record?.createdAt ||
    record?.created_at || record?.date || record?.postedAt || record?.issuedAt);
}

function normalizedMobile(value: unknown): string {
  return String(value || '').replace(/[^0-9]/g, '').slice(-10);
}

function terminalStatus(order: any): string | null {
  const status = String(order?.orderStatus || order?.status || '').trim().toUpperCase();
  const stage = String(order?.factoryStage || '').trim().toUpperCase();
  if (status === 'CANCELLED' || stage === 'CANCELLED' || String(order?.cancellationStatus || '').toUpperCase() === 'APPROVED') return 'CANCELLED';
  if (status === 'REJECTED' || stage === 'REJECTED' || String(order?.factoryAcceptanceStatus || '').toUpperCase() === 'REJECTED') return 'REJECTED';
  if (status === 'COMPLETED' || stage === 'COMPLETED') return 'COMPLETED';
  return null;
}

async function writeBackfill(scan: OrdersScan, planOrders: any[], tombstoneIds: Set<string>, getPool: () => Promise<any>, preferKv = false): Promise<{ written: number; skippedNewer: number; sideEffectWrites: number }> {
  const pool = await getPool();
  if (!pool) throw new Error('MySQL is unavailable; no backfill was applied.');
  const tombstoneRows = Array.from(tombstoneIds).filter(Boolean);
  for (let offset = 0; offset < tombstoneRows.length; offset += 200) {
    const batch = tombstoneRows.slice(offset, offset + 200);
    const values = batch.map(() => '(?, ?)').join(', ');
    await pool.execute(
      `INSERT INTO deleted_records (id, entity_type) VALUES ${values}
       ON DUPLICATE KEY UPDATE entity_type = VALUES(entity_type)`,
      batch.flatMap(id => [id, 'order'])
    );
  }

  let written = 0;
  let skippedNewer = 0;
  const relatedOrderIds = new Set<string>();
  for (const order of Array.isArray(scan.snapshot.orders) ? scan.snapshot.orders : []) {
    for (const value of [order?.id, order?.masterOrderId]) {
      const relatedId = String(value || '').trim();
      if (relatedId && !tombstoneIds.has(relatedId)) relatedOrderIds.add(relatedId);
    }
  }
  let sideEffectWrites = 0;

  for (const order of planOrders) {
    const id = String(order?.id || '').trim();
    if (!id || tombstoneIds.has(id)) continue;
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [lockedRows]: any = await connection.execute('SELECT updated_at, data_json, version FROM orders WHERE id = ? FOR UPDATE', [id]);
      const current = Array.isArray(lockedRows) ? lockedRows[0] : null;
      const currentJson = parseJson(current?.data_json);
      const currentTime = millis(current?.updated_at) ?? orderTimestamp(currentJson);
      const incomingTime = orderTimestamp(order);
      if (current && currentTime !== null && incomingTime !== null && !preferKv && currentTime >= incomingTime) {
        skippedNewer++;
        await connection.commit();
        continue;
      }

      const { items, ...header } = order;
      const terminal = terminalStatus(order);
      const orderStatus = normalizeOrderStatusForSql(order);
      const version = current ? Math.max((Number(current.version) || 1) + 1, Number(order.version) || 1) : (Number(order.version) || 1);
      const mobile = normalizedMobile(order.referenceId);
      const columns = ['id', 'customer_id', 'sales_rep_id', 'reference_mobile', 'shop_name', 'mobile', 'status', 'order_status', 'terminal_at', 'archived_at', 'total_amount', 'total_items', 'version', 'data_json'];
      const row = [
        id, order.customerId || '', String(order.salesRepId || ''), mobile, order.shopName || '', order.mobile || '',
        orderStatus, orderStatus, order.terminalAt || null, order.archivedAt ? new Date(order.archivedAt) : null,
        Number(order.totalAmount || 0), Number(order.totalItems || (Array.isArray(items) ? items.length : 0)),
        version, JSON.stringify(header)
      ];
      const rawCreatedAt = order.createdAt || order.createdDate || order.date;
      if (rawCreatedAt && millis(rawCreatedAt) !== null) {
        columns.splice(1, 0, 'created_at');
        row.splice(1, 0, new Date(String(rawCreatedAt)));
      }
      const updates = columns.filter(column => column !== 'id' && column !== 'created_at')
        .map(column => `${column} = VALUES(${column})`).join(', ');
      await connection.execute(
        `INSERT INTO orders (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
         ON DUPLICATE KEY UPDATE ${updates}`,
        row
      );

      if (Array.isArray(items)) {
        const [existingRows]: any = await connection.execute('SELECT id FROM order_items WHERE order_id = ? FOR UPDATE', [id]);
        const existingIds = new Set((Array.isArray(existingRows) ? existingRows : []).map((item: any) => String(item.id)));
        const proposedPlan = buildOrderItemSyncPlan(id, items, existingIds, new Map());
        let owners = new Map<string, string>();
        if (proposedPlan.retainedIds.length) {
          const [ownerRows]: any = await connection.execute(
            `SELECT id, order_id FROM order_items WHERE id IN (${proposedPlan.retainedIds.map(() => '?').join(', ')}) FOR UPDATE`,
            proposedPlan.retainedIds
          );
          owners = new Map((Array.isArray(ownerRows) ? ownerRows : []).map((item: any) => [String(item.id), String(item.order_id)]));
        }
        const itemPlan = buildOrderItemSyncPlan(id, items, existingIds, owners);
        const itemRows = items.map((item: any, index: number) => [
          itemPlan.retainedIds[index], id, item.productId || '', item.modelNumber || '',
          item.name || item.itemName || '', Number(item.quantity || 1),
          Number(item.unitPrice || item.price || 0), item.wattage || '', JSON.stringify(item)
        ]);
        for (const itemRow of itemRows) {
          await connection.execute(
            `INSERT INTO order_items (id, order_id, product_id, model_number, item_name, quantity, unit_price, wattage, data_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE order_id = VALUES(order_id), product_id = VALUES(product_id),
             model_number = VALUES(model_number), item_name = VALUES(item_name), quantity = VALUES(quantity),
             unit_price = VALUES(unit_price), wattage = VALUES(wattage), data_json = VALUES(data_json)`,
            itemRow
          );
        }
        for (const removedId of itemPlan.removedIds) {
          await connection.execute('DELETE FROM order_items WHERE order_id = ? AND id = ?', [id, removedId]);
        }
      }
      await connection.commit();
      written++;
    } catch (error) {
      try { await connection.rollback(); } catch {}
      throw error;
    } finally {
      connection.release();
    }
  }
  for (const [collection, table] of [['stockGeneral', 'stock_general'], ['stockJvRecords', 'stock_jv_records']] as const) {
    const records = (Array.isArray(scan.snapshot[collection]) ? scan.snapshot[collection] : [])
      .filter((record: any) => record?.id &&
        (relatedOrderIds.has(String(record.orderId || '').trim()) || relatedOrderIds.has(String(record.masterOrderId || '').trim())));
    for (const record of records) {
      const rowId = String(record.id).trim();
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [rows]: any = await connection.execute(`SELECT created_at, data_json FROM ${table} WHERE id = ? FOR UPDATE`, [rowId]);
        const current = Array.isArray(rows) ? rows[0] : null;
        const currentRecord = parseJson(current?.data_json);
        const currentTime = millis(current?.created_at) ?? sideEffectTimestamp(currentRecord);
        const incomingTime = sideEffectTimestamp(record);
        if (current && (incomingTime === null || (currentTime !== null && currentTime >= incomingTime))) {
          await connection.commit();
          continue;
        }
        const timestamp = record.timestamp || record.createdAt || record.date || record.postedAt || record.updatedAt || record.issuedAt || null;
        const columns = ['id', 'user_id', 'customer_id', 'data_json'];
        const values: any[] = [
          rowId,
          String(record.userId || record.createdById || record.requesterId || record.postedById || ''),
          String(record.customerId || record.partyId || record.masterOrderId || record.orderId || ''),
          JSON.stringify(record)
        ];
        if (timestamp && millis(timestamp) !== null) {
          columns.splice(3, 0, 'created_at');
          values.splice(3, 0, new Date(String(timestamp)));
        }
        const updates = columns.filter(column => column !== 'id' && column !== 'created_at')
          .map(column => `${column} = VALUES(${column})`).join(', ');
        await connection.execute(
          `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
           ON DUPLICATE KEY UPDATE ${updates}`,
          values
        );
        await connection.commit();
        sideEffectWrites++;
      } catch (error) {
        try { await connection.rollback(); } catch {}
        throw error;
      } finally {
        connection.release();
      }
    }
  }
  return { written, skippedNewer, sideEffectWrites };
}

export type OrdersSqlBackfillAdapter = {
  readScan: () => Promise<OrdersScan>;
  getPool: () => Promise<any>;
};

export async function executeOrdersSqlBackfill(
  args: OrdersSqlArguments,
  adapter: OrdersSqlBackfillAdapter = { readScan, getPool: initMySQLPool }
): Promise<Record<string, any>> {
  if (args.mode !== 'backfill') throw new TypeError('The Orders SQL backfill runner requires --backfill arguments.');
  const scan = await adapter.readScan();
  const tombstones = tombstonesFromSnapshot(scan.snapshot);
  for (const row of scan.sqlTombstones) tombstones.add(String(row.id));
  const preferKv = args.preferKv === true;
  const plan = buildOrdersSqlBackfillPlan(
    Array.isArray(scan.snapshot.orders) ? scan.snapshot.orders : [],
    scan.sqlOrders,
    tombstones,
    preferKv
  );
  const report = createReport(scan, 'backfill', preferKv);
  if (!args.apply) return report;
  const result = await writeBackfill(scan, plan.ordersToWrite, tombstones, adapter.getPool, preferKv);
  return { ...report, readOnly: false, apply: result };
}

const ACCOUNTING_AUDIT_FIELDS: Record<string, (order: any) => unknown> = {
  piRequired: order => order.piRequired,
  piStatus: order => order.piStatus,
  piFilePresent: order => Boolean(order.piFileUrl),
  piRevisions: order => (Array.isArray(order.piRevisions) ? order.piRevisions : []).map((row: any) => ({
    status: row?.status, isCurrentApproved: row?.isCurrentApproved, revisionNumber: row?.revisionNumber,
    filePresent: Boolean(row?.piFileUrl), visibleToCustomer: row?.visibleToCustomer
  })),
  billingStatus: order => order.billingStatus,
  billingReview: order => ({ required: order.billingReviewRequired, reason: order.billingReviewReason, previousAmount: order.billingReviewPreviousAmount }),
  billingInvoice: order => ({ present: Boolean(order.invoiceNumber), status: order.invoiceStatus, date: order.invoiceDate, amount: order.invoiceAmount ?? order.finalInvoiceAmount ?? order.billedAmount }),
  billingHistory: order => (Array.isArray(order.billingHistory) ? order.billingHistory : []).map((row: any) => ({
    present: Boolean(row?.invoiceNumber), recordedAt: row?.recordedAt, reviewRequired: row?.orderRevisionReviewRequired
  })),
  stockJournalStatus: order => order.stockJournalStatus,
  materialState: order => ({ status: order.materialStatus, issued: order.materialIssuedQty, requested: order.materialRequestedQty }),
  finishedStockChangeRequest: order => ({ status: order.finishedStockChangeRequest?.status, updatedAt: order.finishedStockChangeRequest?.updatedAt }),
  factoryStage: order => order.factoryStage,
  orderStatus: order => order.orderStatus ?? order.status,
  cancellation: order => ({ status: order.cancellationStatus, cancelled: order.isCancelled ?? order.cancelled, at: order.cancelledAt }),
  rejection: order => ({ status: order.rejectionStatus, accepted: order.factoryAcceptanceStatus }),
  dispatch: order => ({ status: order.dispatchStatus, deliveredAt: order.deliveredAt, dispatchedAt: order.dispatchedAt, isDispatched: order.isDispatched }),
  deliveryTimeline: order => order.deliveryTimeline,
  lr: order => ({ number: order.lrNumber ?? order.biltyNumber, date: order.lrDate ?? order.biltyDate, photoPresent: Boolean(order.lrPhotoUrl || order.biltyPhotoUrl) }),
  splitInvoice: order => ({ split: order.isSplitDelivery, parts: (Array.isArray(order.deliveryParts) ? order.deliveryParts : []).map((row: any) => ({
    quantity: row?.quantity, invoicePresent: Boolean(row?.invoiceNumber), status: row?.status, deliveredAt: row?.deliveredAt
  })) }),
  timestamps: order => ({ createdAt: order.createdAt ?? order.createdDate, updatedAt: order.updatedAt, invoiceDate: order.invoiceDate, dispatchedAt: order.dispatchedAt, deliveredAt: order.deliveredAt }),
  totals: order => ({ totalAmount: order.totalAmount, totalItems: order.totalItems }),
  division: order => ({ factoryDivision: order.factoryDivision, division: order.division }),
  source: order => ({ orderSource: order.orderSource, orderType: order.orderType, source: order.source })
};

function auditSafeValue(value: unknown): string {
  return JSON.stringify(value === undefined ? null : value);
}

export function buildAccountingAudit(scan: OrdersScan): Record<string, any> {
  const sqlById = new Map(scan.sqlOrders.map(row => [String(row.id || '').trim(), row]));
  const mismatches = new Map<string, Array<{ orderId: string; timestampPrecedence: string }>>();
  for (const order of Array.isArray(scan.snapshot?.orders) ? scan.snapshot.orders : []) {
    const id = String(order?.id || '').trim();
    if (!id) continue;
    const sql = sqlById.get(id);
    if (!sql) {
      const rows = mismatches.get('row.missingInSql') || [];
      rows.push({ orderId: id, timestampPrecedence: 'ambiguous' });
      mismatches.set('row.missingInSql', rows);
      continue;
    }
    const sqlData = parseJson(sql.data_json);
    if (!sqlData || typeof sqlData !== 'object') {
      const rows = mismatches.get('data_json') || [];
      rows.push({ orderId: id, timestampPrecedence: 'ambiguous' });
      mismatches.set('data_json', rows);
      continue;
    }
    const kvTime = millis(order.updatedAt || order.updated_at);
    const sqlTime = millis(sql.updated_at);
    const timestampPrecedence = kvTime === null || sqlTime === null || kvTime === sqlTime
      ? 'ambiguous' : sqlTime > kvTime ? 'sqlNewer' : 'kvNewer';
    for (const [fieldPath, selector] of Object.entries(ACCOUNTING_AUDIT_FIELDS)) {
      if (auditSafeValue(selector(order)) === auditSafeValue(selector(sqlData))) continue;
      const rows = mismatches.get(fieldPath) || [];
      rows.push({ orderId: id, timestampPrecedence });
      mismatches.set(fieldPath, rows);
    }
    const dedicated = [
      ['_columns.status', String(order.status || 'PENDING').trim(), sql.status],
      ['_columns.order_status', normalizeOrderStatusForSql(order), sql.order_status],
      ['_columns.archived_at', millis(order.archivedAt), millis(sql.archived_at)],
      ['_columns.total_amount', Number(order.totalAmount || 0), Number(sql.total_amount || 0)],
      ['_columns.total_items', Number(order.totalItems || (Array.isArray(order.items) ? order.items.length : 0)), Number(sql.total_items || 0)],
      ['_columns.sales_rep_id', String(order.salesRepId || ''), String(sql.sales_rep_id || '')],
      ['_columns.reference_mobile', String(order.referenceId || '').replace(/\D/g, '').slice(-10), String(sql.reference_mobile || '').replace(/\D/g, '').slice(-10)]
    ] as const;
    for (const [fieldPath, expected, actual] of dedicated) {
      const equal = fieldPath.endsWith('archived_at') ? expected === actual :
        fieldPath.endsWith('total_amount') || fieldPath.endsWith('total_items') ? Number(expected) === Number(actual) :
        String(expected ?? '').trim().toUpperCase() === String(actual ?? '').trim().toUpperCase();
      if (equal) continue;
      const rows = mismatches.get(fieldPath) || [];
      rows.push({ orderId: id, timestampPrecedence });
      mismatches.set(fieldPath, rows);
    }
  }
  const snapshotIds = new Set((Array.isArray(scan.snapshot?.orders) ? scan.snapshot.orders : []).map((order: any) => String(order?.id || '').trim()).filter(Boolean));
  for (const id of sqlById.keys()) {
    if (!id || snapshotIds.has(id)) continue;
    const rows = mismatches.get('row.missingInSnapshot') || [];
    rows.push({ orderId: id, timestampPrecedence: 'ambiguous' });
    mismatches.set('row.missingInSnapshot', rows);
  }
  const fieldMismatches = [...mismatches.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([fieldPath, orders]) => ({
    fieldPath, mismatchCount: orders.length, orders: orders.sort((a, b) => a.orderId.localeCompare(b.orderId))
  }));
  const snapshotOrderTombstoneCount = tombstonesFromSnapshot(scan.snapshot).size;
  const snapshotItemTombstoneCount = new Set((Array.isArray(scan.snapshot?.deletedOrderItemIds) ? scan.snapshot.deletedOrderItemIds : []).map((id: any) => String(id || '').trim()).filter(Boolean)).size;
  const sqlOrderItemTombstoneIds = new Set((scan.sqlOrderItemTombstones || []).map(row => String(row.id || '').trim()).filter(Boolean));
  return {
    readOnly: true,
    mutationsPerformed: 0,
    snapshotOrderCount: Array.isArray(scan.snapshot?.orders) ? scan.snapshot.orders.length : 0,
    sqlOrderCount: scan.sqlOrders.length,
    orderTombstones: { snapshot: snapshotOrderTombstoneCount, sql: scan.sqlTombstones.length },
    orderItemTombstones: { snapshot: snapshotItemTombstoneCount, sql: sqlOrderItemTombstoneIds.size },
    totalMismatchCount: fieldMismatches.reduce((sum, row) => sum + row.mismatchCount, 0),
    fieldMismatches
  };
}

export async function executeAccountingAudit(adapter: { readScan: () => Promise<OrdersScan> } = { readScan }): Promise<Record<string, any>> {
  return buildAccountingAudit(await adapter.readScan());
}

async function main(): Promise<void> {
  let args: OrdersSqlArguments;
  try { args = parseOrdersSqlArguments(process.argv.slice(2)); }
  catch (error: any) { console.error(error?.message || 'Invalid arguments.'); process.exitCode = 1; return; }

  try {
    if (args.mode === 'audit-accounting') {
      console.log(JSON.stringify(await executeAccountingAudit(), null, 2));
      return;
    }
    if (args.mode === 'preflight') {
      const report = await withReadOnlyMySQLConnection(async connection => {
        const [snapshotRows]: any = await connection.execute("SELECT v FROM hoc_kv_store WHERE k = 'hoc_app_db' LIMIT 1");
        const snapshot = parseJson(Array.isArray(snapshotRows) ? snapshotRows[0]?.v : null);
        if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) throw new Error('The canonical hoc_app_db snapshot is missing or invalid.');
        return await refreshOrdersSqlCutoverReadiness(snapshot, connection);
      });
      console.log(JSON.stringify({ readOnly: true, mutationsPerformed: 0, ...report }, null, 2));
      return;
    }
    if (args.mode === 'migrate-schema' && !args.apply) {
      const pendingSqlStatements = await withReadOnlyMySQLConnection(connection => getOrdersSqlSchemaMigrationPlan(connection));
      console.log(JSON.stringify({ readOnly: true, apply: false, pendingSqlStatements }, null, 2));
      return;
    }
    if (args.mode === 'migrate-schema' && args.apply) {
      const result = await withMySQLSchemaMigrationConnection(async connection => {
        const [lockRows]: any = await connection.query("SELECT GET_LOCK('hoc_schema_migrations', 10) AS acquired");
        if (Number(lockRows?.[0]?.acquired) !== 1) throw new Error('Could not acquire the schema migration lock.');
        try { return await applyOrdersSqlSchemaMigration(connection); }
        finally { await connection.query("SELECT RELEASE_LOCK('hoc_schema_migrations')"); }
      });
      console.log(JSON.stringify({ readOnly: false, apply: result }, null, 2));
      return;
    }
    if (args.mode === 'backfill') {
      const report = await executeOrdersSqlBackfill(args);
      if (args.apply) {
        const runtimeReadiness = await withReadOnlyMySQLConnection(async connection => {
          const [snapshotRows]: any = await connection.execute("SELECT v FROM hoc_kv_store WHERE k = 'hoc_app_db' LIMIT 1");
          const snapshot = parseJson(Array.isArray(snapshotRows) ? snapshotRows[0]?.v : null);
          if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) throw new Error('The canonical hoc_app_db snapshot is missing or invalid.');
          const refreshed = await refreshOrdersSqlCutoverReadiness(snapshot, connection);
          return refreshed.runtimeReadiness;
        });
        console.log(JSON.stringify({ ...report, runtimeReadiness }, null, 2));
      } else {
        console.log(JSON.stringify(report, null, 2));
      }
      return;
    }
    const scan = await readScan();
    const report = createReport(scan, 'reconcile');
    console.log(JSON.stringify(report, null, 2));
  } catch (error: any) {
    console.error('Orders SQL reconciliation failed:', error?.message || String(error));
    process.exitCode = 1;
  }
}

if (process.argv[1] && /reconcileOrdersSql\.(?:ts|js)$/.test(process.argv[1])) void main();
