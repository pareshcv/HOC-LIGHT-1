export const monthlySummaryFields = [
  'createdAt', 'date', 'orderDate', 'archivedAt', 'responsibleMemberId',
  'materialStoreKeeperId', 'factoryDivision', 'orderSource', 'factoryStage',
  'materialStatus', 'materialIssuedQty', 'stockJournalStatus', 'mixedParentOrderId',
  'mixedPartCode', 'orderType', 'toManufactureQty', 'readyStockQty', 'materialAcceptedByFactory',
  'storeCompleted', 'billingReviewRequired', 'accountingQueue', 'billingStatus',
  'invoiceNumber', 'invoiceAmount', 'finalInvoiceAmount', 'billedAmount',
  'deliveryParts', 'totalDeliverableQty', 'billingReconciliationProgress', 'orderStatus', 'cancellationStatus', 'approvalPendingStatus',
  'isCancelled', 'cancelled', 'canceled'
] as const;

export function buildMonthlyOrderSummarySql(scope = 'all'): string {
  const fields = monthlySummaryFields.map(field =>
    `CAST(JSON_EXTRACT(data_json, '$.${field}') AS CHAR) AS \`${field}\``
  ).join(', ');
  const normalizedScope = String(scope || 'all').toLowerCase();
  // Push a conservative candidate filter into MySQL to avoid transferring
  // and decoding every order for the two supported monthly summary queues.
  // The route still applies the canonical TypeScript predicate to each row.
  const scopePredicate = normalizedScope === 'accounting'
    ? `AND (
        UPPER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.accountingQueue.billingStatus')))) = 'BILLING_COMPLETED'
        OR UPPER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.billingStatus')))) = 'BILLING_COMPLETED'
        OR JSON_EXTRACT(data_json, '$.accountingQueue.hasInvoiceNumber') IS NOT NULL
        OR NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.invoiceNumber'))), '') IS NOT NULL
        OR (
          COALESCE(UPPER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.stockJournalStatus')))), '') NOT IN ('POSTED', 'NOT_APPLICABLE')
          AND COALESCE(UPPER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.factoryDivision')))), '') <> 'RAW_MATERIAL'
          AND COALESCE(UPPER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.orderSource')))), '') <> 'DIRECT_SKD'
          AND COALESCE(UPPER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.orderType')))), '') <> 'SKD'
          AND (
            UPPER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.stockJournalStatus')))) = 'PENDING'
            OR UPPER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.materialStatus')))) IN ('PARTIAL_ISSUED', 'FULL_ISSUED', 'ISSUED')
            OR COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.materialIssuedQty')) AS DECIMAL(18, 4)), 0) > 0
          )
        )
      )`
    : normalizedScope === 'store'
      ? `AND (
          UPPER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.factoryDivision')))) = 'RAW_MATERIAL'
          OR UPPER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.orderSource')))) = 'DIRECT_SKD'
          OR LOWER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.factoryStage')))) IN ('material_requested', 'material_issued')
          OR UPPER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.materialStatus')))) IN ('REQUESTED', 'PARTIAL_ISSUED', 'PARTIALLY_ISSUED', 'FULL_ISSUED', 'ISSUED')
          OR JSON_EXTRACT(data_json, '$.materialAcceptedByFactory') IS NOT NULL
          OR JSON_EXTRACT(data_json, '$.storeCompleted') IS NOT NULL
        )`
      : '';
  return `SELECT id, ${fields} FROM orders
         WHERE JSON_TYPE(IF(JSON_VALID(data_json), data_json, NULL)) = 'OBJECT'
         ${scopePredicate}
         ORDER BY created_at DESC, id DESC`;
}
