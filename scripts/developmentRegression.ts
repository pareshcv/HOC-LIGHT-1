import { stockPlanningFamilies } from '../src/utils/stockPlanningFamilies';
import { orderAuditContext, resolveOrderAuditIdentity } from '../server/orderAuditContext';
import { isAccountingStockJvPendingOrder } from '../src/utils/accountingStockJvQueue';
import { isAccountingBillingPendingOrder } from '../src/utils/accountingBillingQueue';
import { auditDateTime, auditDepartment, formatAuditTimestamp } from '../src/utils/orderAuditUtils';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OrderItemMatrixTable } from '../src/components/dashboard/OrderItemMatrixTable';
import { OrderEditItemsEditor } from '../src/components/dashboard/OrderEditItemsEditor';
import { EnquiryItemTable } from '../src/components/dashboard/EnquiryItemTable';
import { calculateItemQuantities, calculateOrderDeliverableQty, calculatePipelineItemQuantities } from '../src/utils/orderQuantityUtils';
import assert from 'node:assert/strict';
import express from 'express';
import { PDFDocument } from 'pdf-lib';
import { activeSessions, appendOrderAudit, applyOrderEditsAndAudit, createCrmRouter } from '../server/crmServer';
import { canAccessSalesRecord, canRevealCustomerCredential, sessionDisplayName } from '../server/crmScope';
import { isValidFollowupDate, matchesFollowupView, indianDateKey } from '../src/utils/followupUtils';
import { getApprovedPi, getApprovedPiLinePrice, getApprovedPiPaymentBreakdown } from '../src/utils/accountingProvenance';
import { formatPiSplitShareMessage } from '../src/utils/piShareMessage';
import { stockJvItems, verifiedStockJvItems } from '../src/utils/stockJvUtils';
import { getRecordedStorekeeperName } from '../src/utils/storekeeperName';
import { formatOrderItemLine, formatUniversalItemLine, getCleanOrderInstructionEntries, isPhoneLikeModel, isStockPlanningActiveOrder, parseToUniversalItem } from '../src/utils/universalOrderItemUtils';
import { appendInstructionHistory, formatInstructionByline, getInstructionAuthor, getInstructionStageShortLabel, getOrderInstructionHistory } from '../src/utils/instructionHistoryUtils';
import { canGoBackFromAppState, createAppNavigationState } from '../src/utils/appNavigationHistory';
import { createCrmReportPdf } from '../server/crmReportPdf';
import { createMixedPartOrderItems, getStableOrderItemId } from '../server/persistenceUtils';
import { getMySQLPoolRetryCooldownMs, retryTransientOrderSqlRead } from '../server/mysqlAdapter';
import { buildFactoryOrderWhatsAppUrl } from '../src/utils/factoryOrderWhatsApp';
import { buildOrderEditReviewRows, describeOrderEditDiff, getOrderEditEditor, getOrderEditFallbackChanges, getOrderEditReviewRecipients, getOrderEditReviewRowsForRecipient, isOrderEditPriceOnly } from '../src/utils/orderEditReview';
import { readFileSync } from 'node:fs';

export const developmentTests = [
  { name: 'startup fallback appearance has one canonical override block', run: () => {
    const index = readFileSync('index.html', 'utf8');
    assert.equal((index.match(/background:\s*#f8fafc\s*!important/g) || []).length, 1);
    assert.equal((index.match(/color:\s*#111827\s*!important/g) || []).length, 1);
    assert.equal((index.match(/#hoc-startup-boot-network\s*\{\s*display:\s*none\s*!important;/g) || []).length, 1);
    assert.equal((index.match(/#hoc-startup-boot-mark\s*\{\s*width:/g) || []).length, 0,
      'the obsolete mark box dimensions should stay removed because the image is the visible fallback');
  }},
  { name: 'order edit review diffs preserve exact old/new fields, item changes, and stage-specific recipients', run: () => {
    const before = { factoryDivision: 'RAW_MATERIAL', factoryStage: 'material_requested', materialStoreKeeperId: 'store-a', stockJournalStatus: 'POSTED', invoiceNumber: 'INV-1', paymentMode: 'CASH', items: [{ id: 'line-a', modelNumber: 'OLD', quantity: 2, supplierCode: 'A' }] };
    const after = { ...before, factoryStage: 'material_requested', billingStatus: 'BILLING_PENDING', paymentMode: 'BANK', items: [{ id: 'line-a', modelNumber: 'NEW', quantity: 3, supplierCode: 'B' }, { id: 'line-b', modelNumber: 'ADDED', quantity: 1 }] };
    const changes = describeOrderEditDiff(before, after);
    assert(changes.some(change => change === 'Payment Mode: CASH → BANK'), 'unlisted order-level business fields must still appear in the review diff');
    assert(changes.some(change => change === 'NEW · Model: OLD → NEW'));
    assert(changes.some(change => change === 'NEW · Quantity: 2 → 3'));
    assert(changes.some(change => change === 'NEW · Supplier Code: A → B'));
    assert(changes.some(change => change.includes('Item added: ADDED')));
    const recipients = getOrderEditReviewRecipients([
      { id: 'factory', role: 'FACTORY_HEAD', status: 'active' },
      { id: 'store-a', role: 'STORE_KEEPER_WAREHOUSE', status: 'active' },
      { id: 'store-b', role: 'STORE_KEEPER_WAREHOUSE', status: 'active' },
      { id: 'production', role: 'PRODUCTION_TEAM', status: 'active' },
      { id: 'accounting', role: 'ACCOUNTING', status: 'active' },
      { id: 'inactive-accounting', role: 'ACCOUNTING', status: 'inactive' }
    ], before, after);
    assert.deepEqual(recipients.map(user => user.id).sort(), ['accounting', 'factory', 'store-a']);
  }},
  { name: 'order review shows changed rows, routes price-only events only to Accounting, and keeps prices private', run: () => {
    const before = { factoryDivision: 'PRODUCTION_LINE', factoryStage: 'in_production', items: [
      { id: 'line-1', supplyType: 'Driver', orderLine: 'Finish Driver 12W 300MA HPF', productName: 'Finish Driver 12W 300MA HPF', quantity: 20, unit: 'Pcs', quotedPrice: 95 },
      { id: 'line-2', supplyType: 'Housing', orderLine: '221 3W CP', quantity: 10, unit: 'Pcs', quotedPrice: 41 }
    ] };
    const priceOnly = { ...before, billingStatus: 'BILLING_PENDING', billingReviewRequired: true, stockJournalStatus: 'PENDING', items: before.items.map((line, index) => index ? line : { ...line, quotedPrice: 99 }) };
    const members = [
      { id: 'factory', role: 'FACTORY_HEAD', status: 'active' },
      { id: 'production', role: 'PRODUCTION_TEAM', status: 'active' },
      { id: 'accounting', role: 'ACCOUNTING', status: 'active' }
    ];
    assert.equal(isOrderEditPriceOnly(before, priceOnly), true);
    assert.deepEqual(getOrderEditReviewRecipients(members, before, priceOnly).map(user => user.id), ['accounting']);
    const accountingRows = buildOrderEditReviewRows(before, priceOnly, true);
    assert.equal(accountingRows.length, 1);
    assert.equal(accountingRows[0].rowNumber, 1);
    assert.equal(accountingRows[0].oldLine?.specification, 'Finish Driver 12W 300MA HPF');
    assert.equal(accountingRows[0].oldLine?.price, '95');
    assert.equal(accountingRows[0].newLine?.price, '99');
    const operationsRows = buildOrderEditReviewRows(before, priceOnly, false);
    assert.deepEqual(operationsRows, [], 'operations do not receive a price-only alert or disclosure');
    const quantityEdit = { ...priceOnly, items: priceOnly.items.map((line, index) => index ? line : { ...line, quantity: 25 }) };
    assert.equal(isOrderEditPriceOnly(before, quantityEdit), false);
    assert.deepEqual(getOrderEditReviewRecipients(members, before, quantityEdit).map(user => user.id).sort(), ['accounting', 'factory', 'production']);
  }},
  { name: 'Mixed Line edits alert Factory Head and only the division assigned to each changed row', run: () => {
    const before = { factoryDivision: 'MIXED', items: [
      { id: 'part-a-line', workflowDivision: 'RAW_MATERIAL', modelNumber: 'SKD-1', quantity: 10, quotedPrice: 90 },
      { id: 'part-b-line', workflowDivision: 'PRODUCTION_LINE', modelNumber: 'PROD-1', quantity: 5, quotedPrice: 100 }
    ] };
    const members = [
      { id: 'factory-head', role: 'FACTORY_HEAD', status: 'active' },
      { id: 'storekeeper', role: 'STORE_KEEPER_WAREHOUSE', status: 'active' },
      { id: 'production', role: 'PRODUCTION_TEAM', status: 'active' }
    ];
    const priceOnly = structuredClone(before);
    priceOnly.items[0].quotedPrice = 95;
    assert.deepEqual(getOrderEditReviewRecipients(members, before, priceOnly).map(user => user.id), [], 'mixed order without an Accounting user still excludes Factory and line roles for price-only edits');
    const accountingMembers = [...members, { id: 'accounting', role: 'ACCOUNTING', status: 'active' }];
    assert.deepEqual(getOrderEditReviewRecipients(accountingMembers, before, priceOnly).map(user => user.id), ['accounting']);
    const partAEdit = structuredClone(before);
    partAEdit.items[0].quantity = 12;
    const partARows = buildOrderEditReviewRows(before, partAEdit, true);
    assert.deepEqual(getOrderEditReviewRecipients(members, before, partAEdit).map(user => user.id).sort(), ['factory-head', 'storekeeper']);
    assert.deepEqual(getOrderEditReviewRowsForRecipient(partARows, 'STORE_KEEPER_WAREHOUSE').map(row => row.rowNumber), [1]);
    assert.deepEqual(getOrderEditReviewRowsForRecipient(partARows, 'PRODUCTION_TEAM'), []);

    const bothPartsEdit = structuredClone(partAEdit);
    bothPartsEdit.items[1].quantity = 7;
    const bothRows = buildOrderEditReviewRows(before, bothPartsEdit, true);
    assert.deepEqual(getOrderEditReviewRecipients(members, before, bothPartsEdit).map(user => user.id).sort(), ['factory-head', 'production', 'storekeeper']);
    assert.deepEqual(getOrderEditReviewRowsForRecipient(bothRows, 'STORE_KEEPER_WAREHOUSE').map(row => row.rowNumber), [1]);
    assert.deepEqual(getOrderEditReviewRowsForRecipient(bothRows, 'PRODUCTION_TEAM').map(row => row.rowNumber), [2]);
    assert.deepEqual(getOrderEditReviewRowsForRecipient(bothRows, 'FACTORY_HEAD').map(row => row.rowNumber), [1, 2]);
  }},
  { name: 'Mixed Line child rows receive unique SQL identities without changing master line IDs', run: () => {
    const masterItems = [{ id: 'master-line-1', modelNumber: 'SKD-1' }, { id: 'master-line-2', modelNumber: 'PROD-1' }];
    const partA = createMixedPartOrderItems([masterItems[0]], 'A');
    const partB = createMixedPartOrderItems([masterItems[1]], 'B');
    const ids = [
      getStableOrderItemId('master-order', masterItems[0], 0),
      getStableOrderItemId('master-order', masterItems[1], 1),
      getStableOrderItemId('part-a', partA[0], 0),
      getStableOrderItemId('part-b', partB[0], 0)
    ];
    assert.equal(new Set(ids).size, ids.length, 'the SQL write set must not reuse a line primary key across master and child orders');
    assert.equal(masterItems[0].id, 'master-line-1');
    assert.equal(partA[0].mixedSourceItemId, 'master-line-1');
    assert.equal(partB[0].mixedSourceItemId, 'master-line-2');
  }},
  { name: 'legacy order review alerts recover editor attribution and suppress repeated derived totals', run: () => {
    assert.deepEqual(getOrderEditEditor({ details: ['Editor: Dishant V (SALES_HEAD)', 'Edited at: 8/12/2026'] }), {
      name: 'Dishant V', role: 'SALES_HEAD'
    });
    assert.deepEqual(getOrderEditEditor({ updatedBy: 'Paresh', details: ['Editor: Other User (ADMIN)'] }), {
      name: 'Paresh', role: 'ADMIN'
    });
    assert.deepEqual(getOrderEditFallbackChanges([
      'Editor: Dishant V (SALES_HEAD)', 'Edited at: 8/12/2026',
      'Total quantity: 200 Units → 250 Units', 'Total ordered quantity: 200 → 250',
      'Row 1 · Quantity: 200 → 250', 'Row 1 · Quoted price: 95 → 99'
    ], false), ['Row 1 · Quantity: 200 → 250']);
    assert.deepEqual(getOrderEditFallbackChanges(['Row 1 · Price: 95 → 99'], true), ['Row 1 · Price: 95 → 99']);
    assert.deepEqual(getOrderEditFallbackChanges(['Row 1 · Price: 95 → 99'], false), []);
  }},
  { name: 'order edit blocking alert uses a responsive blurred modal Notification Center with one modal owner', run: () => {
    const notificationCenter = readFileSync('src/components/dashboard/NotificationCenter.tsx', 'utf8');
    const app = readFileSync('src/App.tsx', 'utf8');
    const dashboardApiCache = readFileSync('src/utils/dashboardApiCache.ts', 'utf8');
    const dashboardAlertOwners = [
      readFileSync('src/pages/FactoryManagerDashboardPage.tsx', 'utf8'),
      readFileSync('src/pages/ProductionManagerDashboardPage.tsx', 'utf8'),
      readFileSync('src/pages/StoreKeeperDashboardPage.tsx', 'utf8')
    ];
    assert.match(notificationCenter, /role="alertdialog"/);
    assert.match(notificationCenter, /fixed inset-0/);
    assert.match(notificationCenter, /max-h-\[45dvh\] overflow-y-auto/);
    assert.match(notificationCenter, /max-w-3xl/);
    assert.match(notificationCenter, /backdrop-blur-md/);
    assert.match(notificationCenter, /bg-slate-950\/45/);
    assert.match(notificationCenter, /bg-rose-700/);
    assert.match(notificationCenter, /ReactDOM\.createPortal/);
    assert.match(notificationCenter, /document\.body/);
    const normalizedCacheSource = dashboardApiCache.replaceAll('\\/', '/');
    assert(normalizedCacheSource.includes('!/^/api/admin/alerts') && normalizedCacheSource.includes('!/^/api/notifications'),
      'recipient alert and notification reads must bypass stale-while-revalidate cache');
    for (const dashboard of dashboardAlertOwners) {
      assert.doesNotMatch(dashboard, /activeAlerts|fetchActiveAlerts|handleAcknowledgeAlert/,
        'only NotificationCenter may own and acknowledge the full-screen alert');
    }
    assert.doesNotMatch(app, /DashboardAlerts|ORDER_MODIFIED/);
  }},
  { name: 'order review checks stay silent and acknowledgements navigate with theme-safe five-flash highlighting', run: () => {
    const notificationCenter = readFileSync('src/components/dashboard/NotificationCenter.tsx', 'utf8');
    const navigation = readFileSync('src/utils/notificationNavigation.ts', 'utf8');
    const themeFixes = readFileSync('src/theme-ui-fixes.css', 'utf8');
    const server = readFileSync('server/crmServer.ts', 'utf8');
    assert.doesNotMatch(notificationCenter, /order-alert-status-unverified|Checking required order reviews/);
    assert.match(notificationCenter, /Review polling is intentionally silent/);
    assert.match(notificationCenter, /openNotificationTarget\(target\)/);
    assert.match(notificationCenter, /row\.oldLine\.price/);
    assert.match(notificationCenter, /identity\?\.role\?\.toUpperCase\(\) === 'ACCOUNTING'/);
    assert.match(navigation, /Five alternating flashes/);
    assert.match(navigation, /duration: 2200, iterations: 1/);
    assert.match(themeFixes, /data-order-cancelled="true"/);
    assert.match(server, /changeRows: buildOrderEditReviewRows/);
    assert.match(server, /if \(role === 'ACCOUNTING'\) return enriched/);
    assert.match(notificationCenter, /gain\.gain\.setValueAtTime\(0\.32/);
    assert.match(notificationCenter, /navigator\.vibrate\?\.\(\[650, 120, 650, 120, 650\]\)/);
    assert.match(notificationCenter, /Could not acknowledge notification \(\$\{response\.status\}\)/);
    assert.match(server, /This review alert is no longer available/);
  }},
  { name: 'filtered billing totals and cancellation review alerts remain event-specific and durable', run: () => {
    const accounting = readFileSync('src/pages/AccountingDashboardPage.tsx', 'utf8');
    const notificationCenter = readFileSync('src/components/dashboard/NotificationCenter.tsx', 'utf8');
    const navigation = readFileSync('src/utils/notificationNavigation.ts', 'utf8');
    const crm = readFileSync('src/components/admin/CrmManagementTab.tsx', 'utf8');
    const salesRep = readFileSync('src/pages/SalesRepDashboardPage.tsx', 'utf8');
    const orderWrites = readFileSync('src/utils/orderWriteIdempotency.ts', 'utf8');
    const server = readFileSync('server/crmServer.ts', 'utf8');
    const themeFixes = readFileSync('src/theme-ui-fixes.css', 'utf8');
    assert.match(accounting, /filteredBillingHistoryOrders/);
    assert.match(accounting, /filteredBillingHistoryTotal/);
    assert.match(accounting, /Search results:/);
    assert.match(accounting, /Filtered total:/);
    assert.match(notificationCenter, /ORDER_CANCELLATION_REQUESTED/);
    assert.match(notificationCenter, /cancel-request/);
    assert.match(notificationCenter, /ORDER_MODIFIED/);
    assert.match(server, /createCancellationReviewAlert/);
    assert.match(server, /ORDER_CANCELLATION_REQUESTED/);
    assert.match(server, /ORDER_CANCELLATION_REVIEW_PENDING/);
    assert.match(server, /eventType: 'ORDER_CANCELLED'/);
    assert.match(crm, /attempt < 3/);
    assert.match(orderWrites, /method !== 'GET'/);
    assert.match(orderWrites, /response.status < 500/);
    assert.match(crm, /Filtered billed value:/);
    assert.match(salesRep, /Filtered billed value:/);
    assert.match(salesRep, /getOrderCardStateAttributes\(ord\)/);
    assert.match(themeFixes, /\[data-order-edit-actor="sales"\]/);
    assert.match(themeFixes, /\[data-order-edit-actor="admin"\]/);
    assert.match(navigation, /duration: 2200, iterations: 1/);
  }},
  { name: 'Finish Driver text survives suggestion formatting, stage display, and order JSON round trips', run: () => {
    const exact = 'Finish Driver 12W 300MA HPF';
    const selected: any = {
      id: 'finish-driver-line', supplyType: 'Driver', itemType: 'Driver',
      modelNumber: 'Driver', productName: exact, customName: exact, variant: exact,
      orderLine: exact, quantity: 20, unit: 'Pcs'
    };
    assert.equal(formatUniversalItemLine(selected, { includeSupplyType: false, includeQuantity: false }), exact);
    assert.equal(formatOrderItemLine(selected, { includeSupplyType: false }), exact);
    const persisted = JSON.parse(JSON.stringify(selected));
    for (const stage of ['new_order', 'order_confirmed', 'material_requested', 'in_production', 'qc_inspection', 'packing', 'dispatch', 'completed']) {
      const stagedOrder = JSON.parse(JSON.stringify({ id: stage, factoryStage: stage, items: [persisted] }));
      const html = renderToStaticMarkup(React.createElement(OrderItemMatrixTable, { items: stagedOrder.items }));
      assert(html.includes(exact), `Finish Driver wording must remain visible at ${stage}`);
    }
  }},
  { name: 'transient SQL order reads retry once while permanent errors fail without retry', run: async () => {
    let attempts = 0;
    const value = await retryTransientOrderSqlRead(async () => {
      attempts += 1;
      if (attempts === 1) throw Object.assign(new Error('temporary socket reset'), { code: 'ECONNRESET' });
      return 'read successfully';
    }, 'regression fixture');
    assert.equal(value, 'read successfully');
    assert.equal(attempts, 2, 'one transient failure should permit exactly one retry');

    let permanentAttempts = 0;
    await assert.rejects(() => retryTransientOrderSqlRead(async () => {
      permanentAttempts += 1;
      throw Object.assign(new Error('bad SQL'), { code: 'ER_BAD_FIELD_ERROR' });
    }, 'permanent regression fixture'));
    assert.equal(permanentAttempts, 1, 'SQL/schema errors must fail immediately without retry');

    let quotaAttempts = 0;
    await assert.rejects(() => retryTransientOrderSqlRead(async () => {
      quotaAttempts += 1;
      throw Object.assign(new Error("User has exceeded the 'max_connections_per_hour' resource"), { code: 'ER_USER_LIMIT_REACHED' });
    }, 'connection quota regression fixture'));
    assert.equal(quotaAttempts, 1, 'Hostinger connection quota errors must not trigger another query attempt');
    assert.equal(getMySQLPoolRetryCooldownMs({ code: 'ER_USER_LIMIT_REACHED' }), 60 * 60 * 1000);
    assert.equal(getMySQLPoolRetryCooldownMs(new Error('socket reset')), 15000);
  }},
  { name: 'Stock planning names and order counts follow physical stock families', run: () => {
    const line = (productName: string, supplyType: string) => ({
      productName, supplyType, variant: supplyType + ' · ' + productName, quantity: 2
    });
    const rows = [
      line('8-24W 300MA HPF Driver', 'Driver'), line('8-24W 300MA HPF finish Driver', 'Driver'),
      line('SMPS 24V 2.5 amp 60W', 'Finish'), line('12V 240LED premium 4K', 'Strip'),
      line('Consile 208 12W WH WH', 'Housing'), line('Consil 208 12w wh wh 4K', 'Finish'),
      line('Consil 208 7W WH BK', 'Housing')
    ];
    const grouped = stockPlanningFamilies(rows.map((item, i) => ({ id: String(i), items: [item] })));
    assert.equal(grouped.length, 5);
    const [extra] = stockPlanningFamilies([{ id: 'extra', items: [
      { ...line('12W COB BOX Extra Item', 'Extra Item'), modelNumber: 'Extra Item' },
      line('12W COB BOX', 'Extra Item'),
    ] }]);
    assert.equal(extra.productName, '12W COB BOX');
    assert.equal(extra.supplyType, 'Extra Item');
    assert.equal(extra.quantity, 4);
    const driver = grouped.find(f => f.supplyType === 'Driver')!;
    assert.equal(driver.productName, '8-24W 300MA HPF');
    assert.equal(driver.orderIds.size, 2);
    assert.equal(driver.quantity, 4);
    assert.deepEqual(driver.lines.map(l => [l.kind, l.detail]), [
      ['Bare driver', driver.productName], ['Finish driver', driver.productName]
    ]);
    assert.equal(grouped.find(f => f.supplyType === 'SMPS')?.productName, 'SMPS 24V 2.5 AMP 60W');
    assert.equal(grouped.find(f => f.supplyType === 'Strip')?.productName, '12V 240LED PREMIUM 4K');
    const finishCount = (model: string, finishes: string[], labels: string[]) => stockPlanningFamilies([
      { id: 'order', items: labels.map(label => line(model + ' 12W BK ' + label, 'Housing')) }
    ], [{ model, colors: finishes }]).length;
    for (const watts of [12, 18]) {
      const base = '213 ' + watts + 'W BK ';
      const families = stockPlanningFamilies([{ id: 'order', items: [
        line(base + 'BK', 'Housing'), line(base + 'G.BK 4K', 'Finish')
      ] }], [{ model: '213', colors: ['Gun Black'] }]);
      assert.deepEqual(families.map(family => family.productName), [base + 'GBK']);
    }
    assert.equal(finishCount('213', [], ['BK', 'G.BK']), 1);
    assert.equal(finishCount('210', ['Gun Black'], ['BK', 'GBK']), 1);
    assert.equal(finishCount('211', ['Matte Black'], ['BK', 'M.BK']), 1);
    for (const model of ['209', '214']) assert.equal(finishCount(model, [], ['BK', 'M.BK', 'G.BK']), 3);
  }},
  { name: 'Factory order WhatsApp message exactly matches the direct order form format', run: () => {
    const url = buildFactoryOrderWhatsAppUrl({
      id: 'HOC-123',
      customerName: 'Amit Patel',
      customerShopName: 'Amit Electricals',
      shareInstructions: 'Keep separate',
      items: [{ productName: 'Custom Downlight', supplyType: 'Housing', quantity: 12, unit: 'PCS', quotedPrice: '85' }]
    }, '+91 98765 43210');
    assert(url);
    const parsed = new URL(url);
    assert.equal(parsed.hostname, 'wa.me');
    assert.equal(parsed.pathname, '/919876543210');
    assert.equal(parsed.searchParams.get('text'), [
      'Direct Factory Order #HOC-123',
      'Shop: Amit Electricals',
      'Contact: Amit Patel',
      'Housing: Custom Downlight — 12 PCS — ₹85',
      'Instructions: Keep separate'
    ].join('\n'));
    assert.equal(buildFactoryOrderWhatsAppUrl({ id: 'HOC-124', items: [] }, ''), null, 'missing valid customer phone must not create a WhatsApp URL');
  }},
  { name: 'MySQL fallback order item IDs remain stable across full database syncs', run: () => {
    assert.equal(getStableOrderItemId('order-1', {}, 0), 'order-1_line_1');
    assert.equal(getStableOrderItemId('order-1', {}, 0), getStableOrderItemId('order-1', {}, 0));
    assert.equal(getStableOrderItemId('order-1', { id: 'custom-line' }, 3), 'custom-line');
  }},
  { name: 'QC-or-later orders remain in Accounting billing pending until invoiced', run: () => {
    assert.equal(isAccountingBillingPendingOrder({ factoryStage: 'qc_inspection' }), true, 'QC entry must queue billing');
    assert.equal(isAccountingBillingPendingOrder({ factoryStage: 'completed', orderStatus: 'completed' }), true, 'completed orders without invoices remain visible for reconciliation');
    assert.equal(isAccountingBillingPendingOrder({ billingStatus: 'BILLING_PENDING', orderStatus: 'completed' }), true, 'pending status survives dispatch');
    assert.equal(isAccountingBillingPendingOrder({ factoryStage: 'completed', invoiceNumber: 'INV-1' }), false, 'invoiced orders leave the pending queue');
    assert.equal(isAccountingBillingPendingOrder({ factoryStage: 'qc_inspection', orderStatus: 'cancelled' }), false, 'cancelled orders stay out of the queue');
  }},
  { name: 'Accounting Stock JV remains actionable until posted for eligible orders', run: () => {
    const issued = { materialStatus: 'FULL_ISSUED', factoryStage: 'dispatch' };
    assert.equal(isAccountingStockJvPendingOrder({ ...issued, stockJournalStatus: 'PENDING' }), true);
    assert.equal(isAccountingStockJvPendingOrder({ ...issued, stockJournalStatus: 'POSTED' }), false);
    assert.equal(isAccountingStockJvPendingOrder({ ...issued, stockJournalStatus: 'NOT_APPLICABLE' }), false);
    assert.equal(isAccountingStockJvPendingOrder({ ...issued, orderType: 'SKD' }), false);
  }},
  { name: 'order edit editor matches the compact order-entry field sequence', run: () => {
    const html = renderToStaticMarkup(React.createElement(OrderEditItemsEditor, {
      items: [{ id: 'line-1', itemType: 'Finish', productName: 'Testing order 102 12W BK 4K', variant: 'Finish · Testing order 102 12W BK 4K', quantity: 50, unit: 'PCS', quotedPrice: 230 }],
      onItemsChange: () => {},
      showPriceFields: true,
      onShowPriceFieldsChange: () => {}
    }));
    assert(html.includes('Item 1 supply type'));
    assert(html.includes('Item 1 order line'));
    assert(html.includes('Item 1 quantity'));
    assert(html.includes('Item 1 unit'));
    assert(html.includes('Item 1 quoted price'));
    assert(html.includes('Reject order line 1'));
    assert(!html.includes('Model Number'));
    assert(!html.includes('Product Name'));
    assert(!html.includes('Live Department Notification'));
    assert(!html.includes('Swipe horizontally'), 'the shared editor must fit its card without horizontal scrolling');
  }},
  { name: 'order specification: legacy free-text and authorized edits stay identical at every stage without rewriting ledger facts', run: () => {
    const exact = '213 12w bk G.bk 3k';
    const legacy = { id: 'edited', modelNumber: '', variant: exact, wattage: '12W', cct: '4K', quantity: 4, issuedQuantity: 4, readyStockQty: 0 };
    assert.equal(formatOrderItemLine(legacy, { includeSupplyType: false }), exact);
    assert.equal(formatOrderItemLine({ ...legacy, modelNumber: 'HOC-DIRECT', productName: 'Old name' }, { includeSupplyType: false }), exact);
    for (const stage of ['new_order', 'stock_check', 'in_production', 'qc_inspection', 'packing', 'dispatch', 'completed', 'delivered']) {
      const pi = { id: 'approved', linePrices: [{ itemId: 'edited', specification: formatUniversalItemLine(legacy, { includeQuantity: false }), amount: 99 }] };
      const jv = { items: [{ ...legacy, quantity: 4 }], totalQuantity: 4 };
      const order: any = { id: stage, factoryStage: stage, items: [legacy], currentApprovedPi: pi, stockJv: jv, invoiceAmount: 99 };
      const financial = JSON.stringify({ pi, jv });
      applyOrderEditsAndAudit(order, { items: [{ id: 'edited', variant: exact + ' custom long specification', quantity: 4, issuedQuantity: 999 }] }, 'Sales Editor', 'SALES_HEAD');
      const item = order.items[0];
      assert.equal(formatOrderItemLine(item, { includeSupplyType: false }), exact + ' custom long specification');
      assert.equal(item.id, 'edited'); assert.equal(item.issuedQuantity, 4); assert.equal(item.readyStockQty, 0);
      assert.equal(order.invoiceAmount, 99); assert.equal(JSON.stringify({ pi: order.currentApprovedPi, jv: order.stockJv }), financial);
      const html = renderToStaticMarkup(React.createElement(OrderItemMatrixTable, { items: order.items }));
      assert(html.includes(exact + ' custom long specification')); assert(!html.includes('HOC-ITEM'));
      applyOrderEditsAndAudit(order, { items: [{ id: 'edited', quantity: 5, orderLine: 'Forged override' }] }, 'Sales Editor', 'SALES_HEAD');
      assert.equal(order.items[0].orderLine, exact + ' custom long specification');
      applyOrderEditsAndAudit(order, { items: [{ id: 'edited', modelNumber: '214 18W WH 4K' }] }, 'Sales Editor', 'SALES_HEAD');
      assert.equal(formatOrderItemLine(order.items[0], { includeSupplyType: false }), '214 18W WH 4K');
    }
    assert.equal(formatOrderItemLine({ modelNumber: '101', variant: 'Standard', wattage: '12W', quantity: 1 }, { includeSupplyType: false }), '101 12W');
    assert.equal(formatOrderItemLine({ modelNumber: '101', variant: 'Finish 101 12W', quantity: 1 }), 'Finish 101 12W');
  }},

  { name: 'Accounting factory running queue excludes all completed, rejected, and cancelled orders', run: () => {
    for (const factoryStage of ['new_order', 'stock_check', 'in_production', 'qc_inspection', 'packing', 'dispatch']) {
      assert.equal(isStockPlanningActiveOrder({ factoryStage, orderStatus: 'processing' }), true);
    }
    for (const order of [
      { factoryStage: 'completed', orderStatus: 'processing' },
      { factoryStage: 'in_production', orderStatus: 'completed' },
      { factoryStage: 'dispatched' },
      { factoryStage: 'delivered' },
      { factoryStage: 'in_production', status: 'rejected' },
      { factoryStage: 'cancelled' },
      { isRejected: true }
    ]) assert.equal(isStockPlanningActiveOrder(order), false);
  }},
  { name: 'order audit: IST midnight boundaries and missing legacy data are honest', run: () => {
    const stamp = auditDateTime(new Date('2026-10-22T20:30:10Z'));
    assert.equal(stamp.date, '23/10/2026'); assert.equal(stamp.timeZone, 'Asia/Kolkata');
    assert(stamp.time.includes('02:00:10')); assert(stamp.formattedDate.endsWith('IST'));
    assert.equal(formatAuditTimestamp('2026-10-22T20:30:10Z', 'Billing Completed'), stamp.formattedDate);
    assert.equal(formatAuditTimestamp('', 'Billing Completed'), 'Date / time not recorded (legacy)');
    assert.equal(formatAuditTimestamp('2026-10-22'), '22/10/2026 · time not recorded (legacy)');
    assert.equal(formatAuditTimestamp('', '22/10/2026 03:00 pm'), '22/10/2026 03:00 pm IST');
    assert.equal(auditDepartment('STORE_KEEPER_WAREHOUSE'), 'Store / Warehouse');
  }},
  { name: 'order audit: authenticated directory names and concurrent request scopes cannot cross', run: async () => {
    const db = { members: [{ id: 'member-operator', name: 'Full Production Operator Name', role: 'PRODUCTION_TEAM' }], salesReps: [] };
    const actor = resolveOrderAuditIdentity(db, { userId: 'member-operator', name: 'Outdated Session Name', role: 'PRODUCTION_TEAM' })!;
    assert.equal(actor.actorName, 'Full Production Operator Name');
    assert.equal(actor.actorDepartment, 'Production Line');
    assert.equal(resolveOrderAuditIdentity({ members: [{ id: 'custom-dept', name: 'Named Staff', department: 'Factory QC' }] }, { userId: 'custom-dept', role: 'PRODUCTION_TEAM' })?.actorDepartment, 'Factory QC');
    const orders = await Promise.all([actor, { actorId: 'accountant', actorName: 'Full Accounting Operator Name', actorRole: 'ACCOUNTING', actorDepartment: 'Accounting' }].map((identity, index) => orderAuditContext.run(identity, async () => {
      await new Promise(resolve => setTimeout(resolve, index ? 1 : 5));
      const order: any = { id: 'concurrent-' + index };
      const entry = appendOrderAudit(order, 'STAGE_UPDATE', 'Stage changed', 'Test stage', 'Forged Client Name', 'MAIN_ADMIN');
      assert.equal(entry.actorName, identity.actorName); assert.equal(entry.actorId, identity.actorId);
      assert.equal(entry.actorRole, identity.actorRole); assert.equal(entry.actorDepartment, identity.actorDepartment);
      assert.equal(entry.formattedDate, formatAuditTimestamp(entry.timestamp));
      return order;
    })));
    assert.notEqual(orders[0].orderAuditTrail[0].actorId, orders[1].orderAuditTrail[0].actorId);
    assert.equal(orderAuditContext.getStore(), undefined);
  }},
  { name: 'stock journal displays only a recorded storekeeper name', run: () => {
    assert.equal(getRecordedStorekeeperName({ materialIssuedByName: 'Ravi Patel' }), 'Ravi Patel');
    assert.equal(getRecordedStorekeeperName({ storeKeeperName: 'Store Keeper', materialIssuedBy: 'Nita Shah' }), 'Nita Shah');
    assert.equal(getRecordedStorekeeperName({ materialIssuedByName: 'dummy test' }), 'Not recorded');
    assert.equal(getRecordedStorekeeperName({}), 'Not recorded');
  }},
  { name: 'ready-stock quantities: one finished piece plus five issued pieces bill six, JV posts only five', run: () => {
    const order = { id: 'ready-stock-example', readyStockQty: 1, materialIssuedQty: 5, factoryDivision: 'PRODUCTION_LINE', items: [
      { id: 'finished', quantity: 1, readyStockQty: 1, issuedQuantity: 0, producedQuantity: 99, quotedPrice: 290 },
      { id: 'manufactured', quantity: 5, readyStockQty: 0, issuedQuantity: 5, quotedPrice: 100 }
    ] };
    const before = JSON.stringify(order);
    const [finished, manufactured] = order.items.map(item => calculateItemQuantities(item));
    assert.equal(finished.readyQty, 1); assert.equal(finished.issuedQty, 0); assert.equal(finished.deliverableQty, 1);
    assert.equal(manufactured.readyQty, 0); assert.equal(manufactured.issuedQty, 5); assert.equal(manufactured.deliverableQty, 5);
    assert.equal(calculateOrderDeliverableQty(order), 6);
    const ledger = verifiedStockJvItems(order);
    assert.equal(ledger.reduce((sum, row) => sum + (row.checked ? row.issuedQuantity : 0), 0), 5);
    assert.equal(ledger[0].checked, false);
    assert.equal(JSON.stringify(order), before);
    const unissued = { quantity: 10, readyStockQty: 2, toManufactureQty: 8, materialRequestedQty: 8 };
    assert.equal(calculateItemQuantities(unissued).issuedQty, 0);
    assert.equal(calculateItemQuantities(unissued).deliverableQty, 2);
    assert.equal(stockJvItems({ id: 'unissued', items: [unissued] })[0].actualIssuedQty, 0);
    assert.throws(() => verifiedStockJvItems({ id: 'unissued', items: [unissued] }));
    assert.equal(calculateItemQuantities({ quantity: 5, producedQuantity: 0, toManufactureQty: 5 }).issuedQty, 0);
    assert.equal(calculateOrderDeliverableQty({ readyStockQty: 1, toManufactureQty: 5 }), 1);
    assert.equal(calculateOrderDeliverableQty({ readyStockQty: 1, materialIssuedQty: 5 }), 6);
    assert.equal(calculateOrderDeliverableQty({ readyStockQty: 5, materialIssuedQty: 5, items: [{ quantity: 5, isRejected: true }] }), 0);
  }},
  { name: 'production and storekeeper pipeline show planned make qty until issue, then actual issued qty', run: () => {
    const pendingItem = { quantity: 100, readyStockQty: 25, toManufactureQty: 75, issuedQuantity: 0 };
    const pending = calculatePipelineItemQuantities(pendingItem, false, false);
    assert.equal(pending.issuedQty, 75);
    assert.equal(pending.deliverableQty, 100);
    // Accounting and ledger calculations still treat the stored zero as no actual issue.
    assert.equal(calculateItemQuantities(pendingItem).issuedQty, 0);
    assert.equal(calculateItemQuantities(pendingItem).deliverableQty, 25);

    const full = calculatePipelineItemQuantities({ ...pendingItem, issuedQuantity: 75 }, false, true);
    assert.equal(full.issuedQty, 75);
    assert.equal(full.deliverableQty, 100);
    const partial = calculatePipelineItemQuantities({ ...pendingItem, issuedQuantity: 70 }, false, true);
    assert.equal(partial.issuedQty, 70);
    assert.equal(partial.deliverableQty, 95);
  }},
  { name: 'accounting fixes: canonical issued facts, legacy rows, rejected selections and forged JV inputs', run: () => {
    const order: any = { id: 'stock-test', items: [
      { id: 'issued', modelNumber: 'LED', quantity: 10, readyStockQty: 8, actualIssuedQty: 2, quotedPrice: 75 },
      { modelNumber: 'Legacy', quantity: 3, issuedQuantity: 0 },
      { id: 'rejected', quantity: 7, issuedQuantity: 7, isRejected: true }
    ] };
    const before = JSON.stringify(order);
    assert.equal(stockJvItems(order)[0].actualIssuedQty, 2);
    assert.equal(stockJvItems(order)[1].actualIssuedQty, 0);
    const posted = verifiedStockJvItems(order, [{ id: 'issued', checked: true, modelNumber: 'FORGED' }]);
    assert.equal(posted[0].modelNumber, 'LED'); assert.equal(posted[0].issuedQuantity, 2);
    for (const selection of [
      [{ id: 'issued', checked: true, actualIssuedQty: 999 }],
      [{ id: 'issued', checked: true, quantity: -1 }],
      [{ id: 'issued', checked: true, issuedQuantity: null }],
      [{ id: 'missing', checked: true }],
      [{ id: 'issued', checked: true }, { id: 'issued', checked: true }],
      [{ id: 'rejected', checked: true }], [{ id: 'item-1', checked: true }], [], {}
    ]) assert.throws(() => verifiedStockJvItems(order, selection));
    assert.equal(JSON.stringify(order), before);
    const legacy = { id: 'legacy', materialIssuedQty: 4, items: [] };
    assert.equal(verifiedStockJvItems(legacy, [{ id: 'order-legacy-item-1', checked: true }])[0].quantity, 4);
    const readyStock = { id: 'ready', items: [{ quantity: 100, readyStockQty: 100, issuedQuantity: 0 }, { quantity: 1, issuedQuantity: 1 }] };
    assert.equal(verifiedStockJvItems(readyStock).reduce((sum, row) => sum + (row.checked ? row.issuedQuantity : 0), 0), 1);
    const legacyFullReady = { id: 'ready-legacy', readyStockQty: 6, toManufactureQty: 0, materialIssuedQty: 6, items: [{ quantity: 6, readyStockQty: 6, producedQuantity: 6, issuedQuantity: 0 }] };
    assert.equal(stockJvItems(legacyFullReady)[0].actualIssuedQty, 0);
    assert.throws(() => verifiedStockJvItems(legacyFullReady));
    for (const value of ['9876543210', '+91 98765 43210', '91 (98765) 43210']) assert(isPhoneLikeModel(value));
    for (const value of ['HOC-213', '213', '101', '']) assert(!isPhoneLikeModel(value));
  }},
  { name: 'development: monetary zero, explicit zero issuance, rejected rows and shared table selections', run: () => {
    assert.equal(calculateItemQuantities({ quantity: 10, readyStockQty: 2, issuedQuantity: 0 }).deliverableQty, 2);
    assert.equal(calculateItemQuantities({ quantity: 10, issuedQuantity: 0 }, true).deliverableQty, 0);
    assert.equal(calculateItemQuantities({ quantity: 10, isRejected: true, issuedQuantity: 9 }).deliverableQty, 0);
    const items = [{ id: 'zero', modelNumber: 'LED', quantity: 0, quotedPrice: 0, unitPrice: 0, totalPrice: 0 }];
    const html = renderToStaticMarkup(React.createElement(OrderItemMatrixTable, { items, showQuotedPrice: true, selection: { checked: [true], onToggle: () => {}, onToggleAll: () => {} } }));
    assert(html.includes('₹0')); assert(html.includes('0 Pcs')); assert(html.includes('Verify item 1')); assert(html.includes('checked=""'));
    const enquiry = renderToStaticMarkup(React.createElement(EnquiryItemTable, { items }));
    const custom = renderToStaticMarkup(React.createElement(EnquiryItemTable, { items: [{ isCustom: true, description: 'Custom linear panel 12W', variant: '12W', quantity: 1 }] }));
    assert.equal((custom.match(/linear panel 12W/g) || []).length, 1);
    const approved = { verified: true, isCurrentApproved: true, revisionNumber: 1, linePrices: [{ itemId: 'zero', specification: 'Finish LED', unitPrice: 0, quantity: 1, amount: 0 }] };
    const priced = renderToStaticMarkup(React.createElement(OrderItemMatrixTable, { items, showApprovedPrices: true, approvedPi: approved }));
    assert(priced.includes('Approved PI Rate')); assert(priced.includes('₹0 / 1'));
    assert(enquiry.includes('₹0')); assert(enquiry.includes('0 Pcs')); assert.equal((enquiry.match(/<tr/g) || []).length, 2);
  }},
  { name: 'development: date validation, IST boundaries, closed/invalid follow-up filtering', run: () => {
    assert(isValidFollowupDate('2028-02-29'));
    for (const value of ['2026-02-29', '2026-04-31', '', 'tomorrow', '2026-10-22T99:00:00Z']) assert(!isValidFollowupDate(value));
    assert.equal(indianDateKey('2026-10-22T20:00:00Z'), '2026-10-23');
    assert(matchesFollowupView({ status: 'Pending', dueDate: '2026-10-22T20:00:00Z' }, 'today', '2026-10-23'));
    for (const status of ['Completed', 'DONE', 'Cancelled']) assert(!matchesFollowupView({ status, dueDate: '2026-10-01' }, 'overdue', '2026-10-23'));
    assert(!matchesFollowupView({ dueDate: '' }, 'overdue', '2026-10-23'));
  }},
  { name: 'development: mobile model exclusion, stable item facts and strict approved PI selection', run: () => {
    for (const phone of ['9876543210', '+91 98765 43210', '91 (98765) 43210']) assert.equal(parseToUniversalItem({ modelNumber: phone }).modelNumber, 'HOC-ITEM');
    assert.equal(parseToUniversalItem({ modelNumber: 'HOC-213' }).modelNumber, 'HOC-213');
    const pi = { id: 'approved-1', revisionNumber: 1, verified: true, isCurrentApproved: true, piFileUrl: '/approved.pdf' };
    const order: any = { id: 'o', items: [{ id: 'i', modelNumber: 'LED', quantity: 8, issuedQuantity: 4, readyStockQty: 2 }], currentApprovedPi: pi, piRevisions: [pi, { id: 'draft', revisionNumber: 2 }] };
    assert.equal(getApprovedPi(order).id, pi.id);
    assert.equal(getApprovedPi({ piRevisions: [{ verified: false, isCurrentApproved: true }] }), undefined);
    applyOrderEditsAndAudit(order, { items: [{ id: 'i', modelNumber: 'LED-NEW', quantity: 8, issuedQuantity: 0 }] }, 'Editor', 'MAIN_ADMIN');
    assert.equal(order.items[0].issuedQuantity, 4);
    assert.equal(order.items[0].readyStockQty, 2);
    assert.equal(order.items[0].id, 'i');
    assert.equal(order.currentApprovedPi, pi);
  }},
  { name: 'approved Inquiry PI remains the billing reference after conversion until an Order PI is approved', run: () => {
    const order: any = {
      piRevisions: [{ revisionNumber: 2, verified: false, isCurrentApproved: false }],
      sourceInquiryPiHistory: [
        { id: 'old-approved', status: 'VERIFIED', issuedAt: '2026-01-01T00:00:00Z', paymentBreakdown: { billingComparableTotal: 900 } },
        { id: 'current-approved', status: 'ACCEPTED', issuedAt: '2026-02-01T00:00:00Z', paymentBreakdown: { billingComparableTotal: 1200, cashAmount: 300, bankAmount: 900 } },
        { id: 'newer-rejected', status: 'REJECTED', issuedAt: '2026-03-01T00:00:00Z', paymentBreakdown: { billingComparableTotal: 2500 } }
      ]
    };
    assert.equal(getApprovedPiPaymentBreakdown(order)?.billingComparableTotal, 1200);
    assert.equal(getApprovedPiPaymentBreakdown(order)?.cashAmount, 300);
    assert.equal(getApprovedPiPaymentBreakdown({
      inquiryPiStatus: 'ACCEPTED',
      inquiryPiPaymentBreakdown: { billingComparableTotal: 1350, paymentMode: 'SPLIT' }
    })?.billingComparableTotal, 1350, 'approved inquiry PI totals must survive compact order summaries');
    assert.equal(getApprovedPiPaymentBreakdown({
      inquiryPiStatus: 'REJECTED',
      inquiryPiPaymentBreakdown: { billingComparableTotal: 9999 }
    }), null, 'rejected inquiry PIs must not become billing references');
    assert.equal(getApprovedPiPaymentBreakdown({ sourceInquiryPiHistory: [{ status: 'GENERATED', paymentBreakdown: { billingComparableTotal: 1200 } }] }), null);
    const approvedOrderPi = { id: 'approved-order-pi', revisionNumber: 3, verified: true, isCurrentApproved: true, paymentBreakdown: { billingComparableTotal: 1350 } };
    assert.equal(getApprovedPiPaymentBreakdown({ ...order, currentApprovedPi: approvedOrderPi })?.billingComparableTotal, 1350);
  }},
  { name: 'development: missing team mapping fails closed and shop name resolves without changing identity', run: () => {
    const db = { members: [], salesReps: [], customers: [{ id: 'CUST-1', fullName: 'Person', shopName: 'HOC Dealer' }] };
    assert(!canAccessSalesRecord(db, { userId: 'head-1', role: 'SALES_HEAD' }, { userId: 'rep-other' }));
    assert(!canAccessSalesRecord(db, { role: 'SALES_REPRESENTATIVE' }, { userId: '' }));
    assert.equal(sessionDisplayName(db, { role: 'customer', userId: 'CUST-1', name: 'CUST-1' }), 'HOC Dealer');
    const staffDb = { members: [{ id: 'member-rep-x', name: 'Rep X' }, { id: 'head-x', memberId: 'head-x', name: 'Head X' }], salesReps: [{ id: 'rep-x', salesHeadId: 'head-x' }] };
    assert.equal(sessionDisplayName(staffDb, { role: 'SALES_HEAD', userId: 'head-x' }), 'Head X');
  }},
  { name: 'development: English CRM PDF exports every record across multiple pages', run: async () => {
    const calls = Array.from({ length: 120 }, (_, i) => ({
      date: '2026-11-18T09:00:00Z', party: `HOC Light House ${i}`, outcome: 'Interested', followUp: '0 times'
    }));
    const bytes = await createCrmReportPdf(['Total Calls: 120'], { calls, visits: [], inquiries: [], orders: [] }, true);
    const pdf = await PDFDocument.load(bytes);
    assert(pdf.getPageCount() >= 3);
  }},
  { name: 'development: API role/ownership negatives, reschedule audit, financial references and notification isolation', run: async () => {
    const pi = { id: 'pi-v1', revisionNumber: 1, verified: true, isCurrentApproved: true, piFileUrl: '/approved.pdf' };
    const db: any = {
      products: [], categories: [], settings: {}, members: [
        { id: 'dev-b', memberId: 'employee-dev-b', name: 'Rep B', role: 'SALES_REPRESENTATIVE', status: 'active', canViewOrderHistoryTimeline: false },
        { id: 'member-dev-a', memberId: 'employee-dev-a', name: 'Rep A', role: 'SALES_REPRESENTATIVE', status: 'active', canViewOrderHistoryTimeline: false },
        { id: 'dev-head', memberId: 'employee-dev-head', name: 'Head', role: 'SALES_HEAD', status: 'active', canViewOrderHistoryTimeline: false },
        { id: 'dev-accounting', memberId: 'accounting', name: 'Full Accounting Staff Name', role: 'ACCOUNTING', status: 'active', canViewOrderHistoryTimeline: false },
        { id: 'dev-factory', memberId: 'factory', name: 'Factory Staff', role: 'FACTORY_MANAGER', status: 'active', canViewOrderHistoryTimeline: false },
        { id: 'standard-admin', memberId: 'standard-admin', name: 'Standard Admin', role: 'ADMIN', status: 'active' },
        { id: 'dev-prod-assigned', memberId: 'prod-assigned', name: 'Assigned Production Manager', role: 'PRODUCTION_TEAM', status: 'active' },
        { id: 'dev-prod-other', memberId: 'prod-other', name: 'Other Production Manager', role: 'PRODUCTION_TEAM', status: 'active' },
        { id: 'dev-store', memberId: 'store', name: 'Store Keeper', role: 'STORE_KEEPER_WAREHOUSE', status: 'active' }
      ], salesReps: [{ id: 'dev-a', name: 'Rep A', employeeId: 'employee-dev-a', status: 'active', salesHeadId: 'dev-head', monthlyTarget: 0 }],
      customers: [{ id: 'dev-customer', shopName: 'Dealer A', fullName: 'Person A', mobile: '9990000000', assignedSalesRepId: 'dev-a', assignedSalesHeadId: 'dev-head', createdAt: '2020-01-01', passwordHash: 'secret', plainPassword: 'secret' }],
      orders: [
        { id: 'dev-order-a', salesRepId: 'dev-a', customerId: 'dev-customer', createdAt: '2026-10-01', orderStatus: 'pending', factoryDivision: 'PRODUCTION_LINE', responsibleMemberId: 'dev-prod-assigned', items: [{ id: 'dev-item', modelNumber: 'LED', quantity: 2, quotedPrice: 99, issuedQuantity: 2 }], currentApprovedPi: pi, piRevisions: [pi, { id: 'draft', revisionNumber: 2 }], stockJournalStatus: 'PENDING' },
        { id: 'dev-order-b', salesRepId: 'dev-b', createdAt: '2026-10-01', factoryDivision: 'PRODUCTION_LINE', factoryStage: 'new_order', responsibleMemberId: 'dev-prod-assigned', items: [], invoiceAmount: 123, orderAuditTrail: [{ metadata: { invoiceAmount: 123 } }] },
        { id: 'dev-ready-production', createdAt: '2026-10-01', readyStockQty: 6, toManufactureQty: 6, items: [{ id: 'ready-production-item', modelNumber: 'LED', productName: 'Finished lamp', supplyType: 'Finish', quantity: 6 }] },
        { id: 'dev-ready-legacy', createdAt: '2026-10-01', readyStockQty: 6, toManufactureQty: 0, materialStatus: 'FULL_ISSUED', materialIssuedQty: 6, stockJournalStatus: 'PENDING', items: [{ id: 'ready-legacy-item', modelNumber: 'LED', quantity: 6, readyStockQty: 6, issuedQuantity: 0 }] }
      ],
      crmCalls: [{ id: 'call-a', userId: 'dev-a' }, { id: 'call-b', userId: 'dev-b' }],
      crmVisits: [{ id: 'visit-a', userId: 'dev-a' }, { id: 'visit-b', userId: 'dev-b' }],
      crmProspects: [{ id: 'prospect-b', userId: 'dev-b', shopName: 'Other' }],
      crmOpportunities: [{ id: 'opp-b', userId: 'dev-b', stage: 'New' }],
      crmFollowUps: [{ id: 'follow-a', userId: 'dev-a', dueDate: '2026-10-20', status: 'Pending' }, { id: 'follow-b', userId: 'dev-b', dueDate: '2026-10-20', status: 'Pending' }],
      notifications: [{ id: 'notif-b', recipientId: 'dev-b', recipientRole: 'SALES_REPRESENTATIVE', masterOrderId: 'dev-order-a', readBy: [] }],
      enquiries: [], auditLogs: [], stockJvRecords: [], stockGeneral: [
        { id: 'sg-ready-legacy', masterOrderId: 'dev-ready-legacy', status: 'PENDING', quantity: 6 },
        { id: 'sg-ready-production', masterOrderId: 'dev-ready-production', status: 'PENDING', quantity: 6 }
      ], orderRequests: [], approvalRequests: []
    };
    let saves = 0;
    let failNextSave = false;
    const app = express(); app.use(express.json()); app.use('/api', createCrmRouter(() => db, async () => {
      saves++;
      const shouldFail = failNextSave;
      failNextSave = false;
      return !shouldFail;
    }));
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address: any = server.address();
    const sessions: any = { a: ['member-dev-a', 'SALES_REPRESENTATIVE'], b: ['dev-b', 'SALES_REPRESENTATIVE'], orphan: ['missing-member', 'SALES_REPRESENTATIVE'], head: ['dev-head', 'SALES_HEAD'], admin: ['admin', 'MAIN_ADMIN'], standardAdmin: ['standard-admin', 'ADMIN'], factory: ['dev-factory', 'FACTORY_MANAGER'], production: ['dev-prod-assigned', 'PRODUCTION_TEAM'], productionOther: ['dev-prod-other', 'PRODUCTION_TEAM'], store: ['dev-store', 'STORE_KEEPER_WAREHOUSE'], accounting: ['dev-accounting', 'ACCOUNTING'], customer: ['dev-customer', 'customer'] };
    const tokens: string[] = [];
    for (const [key, [userId, role]] of Object.entries(sessions) as any) {
      const token = `development-${key}-test-session-token`; tokens.push(token);
      activeSessions.set(token, { token, userId, role, name: key, createdAt: Date.now() });
    }
    const request = (role: string, url: string, method = 'GET', body?: any) => fetch(`http://127.0.0.1:${address.port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(role ? { Authorization: `Bearer development-${role}-test-session-token` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    try {
      for (const role of ['', 'customer']) assert([401, 403].includes((await request(role, '/orders/universal-search')).status));
      assert.equal(canRevealCustomerCredential(db, { userId: 'member-dev-a', role: 'SALES_REPRESENTATIVE' }, db.customers[0]), true);
      assert.equal(canRevealCustomerCredential(db, { userId: 'dev-b', role: 'SALES_REPRESENTATIVE' }, db.customers[0]), false);
      assert.equal(canRevealCustomerCredential(db, { userId: 'dev-head', role: 'SALES_HEAD' }, db.customers[0]), true);
      assert.equal(canRevealCustomerCredential(db, { userId: 'dev-factory', role: 'FACTORY_MANAGER' }, db.customers[0]), false);
      assert.equal((await request('', '/customers/dev-customer/reveal-password')).status, 401);
      assert.equal((await request('customer', '/customers/dev-customer/reveal-password')).status, 403);
      assert.equal((await request('factory', '/customers/dev-customer/reveal-password')).status, 403);
      assert.equal((await request('b', '/customers/dev-customer/reveal-password')).status, 404, 'a Sales Rep outside the assigned customer scope must not reveal the credential');
      const ownCustomerCredential = await request('a', '/customers/dev-customer/reveal-password');
      assert.equal(ownCustomerCredential.status, 200);
      assert.match(ownCustomerCredential.headers.get('cache-control') || '', /no-store/);
      const unavailableCredential: any = await ownCustomerCredential.json();
      assert.equal(unavailableCredential.isAvailable, false, 'plaintext-only legacy credentials are not revealed');
      assert.equal('password' in unavailableCredential, false);
      const headCustomerCredential = await request('head', '/customers/dev-customer/reveal-password');
      assert.equal(headCustomerCredential.status, 200, 'a Sales Head may reveal credentials for an assigned team customer');
      const adminCustomerDirectory: any = await (await request('admin', '/customers')).json();
      assert.equal(adminCustomerDirectory.some((customer: any) => 'passwordHash' in customer || 'plainPassword' in customer || 'encryptedPassword' in customer), false);
      const passwordReset = await request('admin', '/customers/dev-customer', 'PUT', { password: 'NewCustomerPassword123' });
      assert.equal(passwordReset.status, 200);
      assert.equal('plainPassword' in db.customers[0], false, 'customer password changes must not persist plaintext credentials');
      assert.equal('password' in db.customers[0], false, 'legacy password fields are removed when a customer credential changes');
      assert.equal(db.customers[0].passwordVersion, 1);
      assert(!JSON.stringify(await passwordReset.json()).includes('NewCustomerPassword123'), 'customer update responses must not disclose the submitted password');
      const found: any = await (await request('a', '/orders/universal-search')).json();
      assert.deepEqual(found.orders.map((o: any) => o.id), ['dev-order-a', 'dev-order-b', 'dev-ready-production', 'dev-ready-legacy']);
      assert(!JSON.stringify(found).includes('quotedPrice')); assert(!JSON.stringify(found).includes('invoiceAmount'));
      const repFiltered: any = await (await request('a', '/orders/universal-search?rep=dev-b')).json();
      assert.equal(repFiltered.totalMatches, 1); assert.equal(repFiltered.orders[0].id, 'dev-order-b');
      assert(!JSON.stringify(repFiltered).includes('invoiceAmount'));
      const headSearch: any = await (await request('head', '/orders/universal-search')).json();
      assert.equal(headSearch.totalMatches, 4); assert(!JSON.stringify(headSearch).includes('invoiceAmount'));
      const adminSearch: any = await (await request('admin', '/orders/universal-search')).json();
      assert.equal(adminSearch.totalMatches, 4); assert(JSON.stringify(adminSearch).includes('quotedPrice')); assert(JSON.stringify(adminSearch).includes('invoiceAmount'));
      const accountingSearch: any = await (await request('accounting', '/orders/universal-search')).json();
      assert(!JSON.stringify(accountingSearch).includes('quotedPrice'), 'Accounting should not receive sales-only quoted prices.'); assert(JSON.stringify(accountingSearch).includes('invoiceAmount'), 'Accounting must receive invoice amounts for billing history.');
      const operational = await request('factory', '/orders/universal-search'); assert.equal(operational.status, 200);
      const redacted = JSON.stringify(await operational.json()); assert(!redacted.includes('quotedPrice')); assert(!redacted.includes('invoiceAmount'));

      assert.equal((await request('a', '/orders/dev-order-b')).status, 404, 'Sales Rep without history permission cannot open another rep’s order detail.');
      db.members.find((member: any) => member.id === 'member-dev-a').canViewOrderHistoryTimeline = true;
      const grantedSearch: any = await (await request('a', '/orders/universal-search')).json();
      assert(!JSON.stringify(grantedSearch).includes('quotedPrice')); assert(!JSON.stringify(grantedSearch).includes('invoiceAmount'));
      const grantedDetail: any = await (await request('a', '/orders/dev-order-b')).json();
      assert.equal(grantedDetail.invoiceAmount, undefined, 'Timeline access must not grant accounting data.');
      db.members.find((member: any) => member.id === 'member-dev-a').canViewAccountingData = true;
      const accountingGrantedSearch: any = await (await request('a', '/orders/universal-search')).json();
      assert(!JSON.stringify(accountingGrantedSearch).includes('quotedPrice')); assert(JSON.stringify(accountingGrantedSearch).includes('invoiceAmount'));
      const accountingGrantedDetail: any = await (await request('a', '/orders/dev-order-b')).json();
      assert.equal(accountingGrantedDetail.invoiceAmount, 123);
      db.members.find((member: any) => member.id === 'member-dev-a').canViewAccountingData = false;
      db.members.find((member: any) => member.id === 'member-dev-a').canViewOrderHistoryTimeline = false;
      const ownDetail: any = await (await request('a', '/orders/dev-order-a')).json();
      assert.equal(ownDetail.items[0].quotedPrice, 99, 'Sales reps must see their own quoted order prices.');
      assert.equal(ownDetail.invoiceAmount, undefined, 'Quoted prices must not grant accounting data.');

      db.members.find((member: any) => member.id === 'dev-head').canViewOrderHistoryTimeline = true;
      const grantedHead: any = await (await request('head', '/orders/universal-search')).json();
      assert(!JSON.stringify(grantedHead).includes('invoiceAmount'));
      db.members.find((member: any) => member.id === 'dev-accounting').canViewOrderHistoryTimeline = true;
      const grantedAccounting: any = await (await request('accounting', '/orders/universal-search')).json();
      assert(JSON.stringify(grantedAccounting).includes('invoiceAmount'), 'Accounting role must receive billing fields without an extra member flag.');
      db.members.find((member: any) => member.id === 'dev-accounting').canViewAccountingData = true;
      const explicitlyGrantedAccounting: any = await (await request('accounting', '/orders/universal-search')).json();
      assert(!JSON.stringify(explicitlyGrantedAccounting).includes('quotedPrice')); assert(JSON.stringify(explicitlyGrantedAccounting).includes('invoiceAmount'));
      db.members.find((member: any) => member.id === 'dev-factory').canViewOrderHistoryTimeline = true;
      const grantedFactory: any = await (await request('factory', '/orders/universal-search')).json();
      assert(!JSON.stringify(grantedFactory).includes('invoiceAmount'));
      for (const [url, method, body] of [ ['/crm/opportunities/opp-b', 'PUT', { stage: 'Closed' }], ['/crm/prospects/prospect-b/convert', 'POST', {}], ['/crm/followups/follow-b/status', 'PUT', { status: 'Completed' }] ] as any) assert.equal((await request('a', url, method, body)).status, 403);
      assert.equal(db.crmOpportunities[0].stage, 'New');
      const before = saves;
      assert.equal((await request('a', '/crm/followups/follow-a/status', 'PUT', { rescheduleDate: '2026-02-30' })).status, 400); assert.equal(saves, before);
      assert.equal((await request('a', '/crm/followups/follow-a/status', 'PUT', { status: 'Rescheduled', rescheduleDate: '2026-10-25' })).status, 200);
      assert.equal(db.crmFollowUps[0].history.length, 1); assert.equal(db.crmFollowUps[0].history[0].previousDueDate, '2026-10-20');
      assert.equal((await request('a', '/crm/followups', 'POST', { shopName: 'Shop', dueDate: 'not-a-date' })).status, 400);
      for (const [url, key] of [['/crm/calls', 'calls'], ['/crm/visits', 'visits'], ['/crm/followups', 'followups']]) {
        const result: any = await (await request('a', url)).json(); assert.equal(result[key].length, 1);
      }
      const inactive: any = await (await request('a', '/crm/inactive-customers?days=1')).json(); assert(!JSON.stringify(inactive).includes('secret'));
      await request('a', '/notifications/mark-read-by-context', 'POST', { orderId: 'dev-order-a', userId: 'dev-b', userRole: 'SALES_REPRESENTATIVE' }); assert.deepEqual(db.notifications[0].readBy, []);
      assert.equal((await request('a', '/accounting/stock-jv-history')).status, 403);
      assert.equal((await request('a', '/accounting/stock-jv/dev-order-a/post', 'POST', { jvNumber: 'JV-DEV' })).status, 403);
      assert.equal((await request('accounting', '/accounting/stock-jv/dev-order-a/post', 'POST', { jvNumber: 'JV-INVALID', totalQuantity: 999 })).status, 400);
      assert.equal(db.stockJvRecords.length, 0);

      const readyCheck = await request('factory', '/orders/dev-ready-production/production-stock-check', 'POST', {
        readyStockQty: 6, manufacturingQty: 0, itemStockSplits: [{
          id: 'ready-production-item', itemIndex: 0, modelNumber: 'LED', orderedQty: 6,
          readyStockQty: 6, toManufactureQty: 0, isRejected: false
        }], updatedBy: 'Production Supervisor'
      });
      assert.equal(readyCheck.status, 200);
      assert.equal(db.orders.find((o: any) => o.id === 'dev-ready-production').factoryStage, 'qc_inspection');
      assert.equal(db.orders.find((o: any) => o.id === 'dev-ready-production').materialStatus, 'NOT_APPLICABLE');
      assert.equal(db.orders.find((o: any) => o.id === 'dev-ready-production').materialIssuedQty, 0);
      assert.equal(db.orders.find((o: any) => o.id === 'dev-ready-production').stockJournalStatus, 'NOT_APPLICABLE');
      assert.equal(db.stockGeneral.find((x: any) => x.masterOrderId === 'dev-ready-production').status, 'NOT_APPLICABLE');

      assert.equal((await request('a', '/accounting/stock-jv/dev-ready-legacy/not-required', 'POST', { reason: 'Mistaken 100 percent ready stock row' })).status, 403);
      assert.equal((await request('accounting', '/accounting/stock-jv/dev-ready-legacy/not-required', 'POST', { reason: 'bad' })).status, 400);
      assert.equal((await request('accounting', '/accounting/stock-jv/dev-ready-legacy/not-required', 'POST', { reason: 'Mistaken 100 percent ready stock row', updatedBy: 'Full Accounting Staff Name' })).status, 200);
      assert.equal(db.orders.find((o: any) => o.id === 'dev-ready-legacy').stockJournalStatus, 'NOT_APPLICABLE');
      assert.equal(db.orders.find((o: any) => o.id === 'dev-ready-legacy').materialIssuedQty, 0);
      assert.equal(db.stockGeneral.find((x: any) => x.masterOrderId === 'dev-ready-legacy').status, 'NOT_APPLICABLE');
      assert.equal(db.stockGeneral[0].terminationReason, 'Mistaken 100 percent ready stock row');
      assert.equal(db.orders.find((o: any) => o.id === 'dev-ready-legacy').orderAuditTrail.some((e: any) => e.stage === 'STOCK_JV_NOT_REQUIRED'), true);
      for (const items of [
        [{ id: 'dev-item', checked: true, actualIssuedQty: 999 }],
        [{ id: 'FAKE', modelNumber: 'FAKE-MODEL', quantity: 999, checked: true }],
        [{ id: 'dev-item', checked: true }, { id: 'dev-item', checked: true }]
      ]) {
        const beforeSaves = saves;
        assert.equal((await request('accounting', '/accounting/stock-jv/dev-order-a/post', 'POST', { jvNumber: 'FORGED-JV', items, totalQuantity: 999 })).status, 400);
        assert.equal(saves, beforeSaves); assert.equal(db.stockJvRecords.length, 0);
      }
      const posted = await request('accounting', '/accounting/stock-jv/dev-order-a/post', 'POST', { jvNumber: 'JV-DEV', updatedBy: 'Forged Request Name', items: [{ id: 'dev-item', checked: true }], totalQuantity: 2 }); assert.equal(posted.status, 200);
      assert.equal(db.stockJvRecords[0].approvedPiReference.id, 'pi-v1');
      assert.equal(db.stockJvRecords[0].postedBy, 'Full Accounting Staff Name');
      const jvEvent = db.orders[0].orderAuditTrail.find((e: any) => e.stage === 'STOCK_JV_POSTED');
      assert.equal(jvEvent.actorName, 'Full Accounting Staff Name'); assert.equal(jvEvent.actorRole, 'ACCOUNTING');
      assert.equal(jvEvent.actorDepartment, 'Accounting'); assert.equal(jvEvent.actorId, 'dev-accounting');

      const savedJv = JSON.stringify(db.stockJvRecords[0]);
      const duplicateJv = await request('accounting', '/accounting/stock-jv/dev-order-a/post', 'POST', { jvNumber: 'JV-OTHER' });
      assert.equal(duplicateJv.status, 200);
      assert.equal((await duplicateJv.json()).alreadyPosted, true);
      assert.equal(JSON.stringify(db.stockJvRecords[0]), savedJv);
      assert.equal((await request('a', '/orders/dev-order-a/pi', 'POST', { piFileUrl: '/draft.pdf', linePrices: [] })).status, 403);
      assert.equal((await request('accounting', '/orders/dev-order-a/pi', 'POST', { piFileUrl: '/draft.pdf', linePrices: [{ itemId: 'unknown', quantity: 2, unitPrice: 90 }] })).status, 400);
      assert.equal((await request('accounting', '/orders/dev-order-a/pi', 'POST', { piFileUrl: '/draft.pdf', linePrices: [{ itemId: 'dev-item', quantity: 2, unitPrice: -1 }] })).status, 400);
      const draftResponse = await request('accounting', '/orders/dev-order-a/pi', 'POST', { piFileUrl: '/draft.pdf', linePrices: [{ itemId: 'dev-item', quantity: 2, unitPrice: 90, amount: 999 }] }); assert.equal(draftResponse.status, 200);
      const draft: any = await draftResponse.json(); assert.equal(draft.revision.linePrices[0].amount, 180);
      assert.equal(getApprovedPi(db.orders[0]).id, 'pi-v1'); assert.equal(getApprovedPiLinePrice(draft.revision, db.orders[0].items[0]), undefined);
      assert.equal((await request('b', '/orders/dev-order-a/pi/verify', 'POST', {})).status, 403);
      assert.equal((await request('accounting', '/orders/dev-order-a/pi/verify', 'POST', {})).status, 403);
      assert.equal((await request('a', '/orders/dev-order-a/pi-decision', 'POST', { decision: 'APPROVE' })).status, 200);
      assert.equal(getApprovedPiLinePrice(getApprovedPi(db.orders[0]), db.orders[0].items[0]).unitPrice, 90);
      assert.equal(getApprovedPiLinePrice(getApprovedPi(db.orders[0]), { ...db.orders[0].items[0], modelNumber: 'CHANGED' }), undefined);
      assert.equal(db.stockJvRecords[0].approvedPiReference.id, 'pi-v1');
      for (const path of ['/orders', '/orders/dev-order-a']) { const response = await request('factory', path); assert.equal(response.status, 200); const body = JSON.stringify(await response.json()); assert(!body.includes('linePrices'), 'factory timeline access must not expose PI line pricing'); assert(!body.includes('quotedPrice'), 'factory timeline access must not expose quoted prices'); }
      assert.equal((await request('accounting', '/orders/dev-order-a/billing', 'POST', { invoiceNumber: 'DEV-INV', invoiceAmount: 198 })).status, 200);
      assert.equal(db.orders[0].billingHistory[0].approvedPiReference.id, draft.revision.id);
      const documentOnly = await request('accounting', '/orders/dev-order-a/pi', 'POST', { piFileUrl: '/scanned-pi.jpg', changeReason: 'Document upload' });
      assert.equal(documentOnly.status, 200);
      const documentRevision: any = await documentOnly.json();
      assert.deepEqual(documentRevision.revision.linePrices, []);
      assert.equal(getApprovedPi(db.orders[0]).id, draft.revision.id);

      assert.equal((await request('a', '/reports/pdf?type=summary&token=ignored')).status, 400);
      assert.equal((await request('a', '/reports/pdf?type=summary')).status, 200);
      const headBefore: any = await (await request('head', '/sales-head/dashboard')).json(); assert.equal(headBefore.orders.length, 0); assert.equal(headBefore.customers.length, 0);
      assert.equal((await request('head', '/crm/team-assignment', 'PUT', { repId: 'dev-a', salesHeadId: 'dev-head' })).status, 403);
      assert.equal((await request('admin', '/crm/team-assignment', 'PUT', { repId: 'dev-a', salesHeadId: 'dev-head' })).status, 200);
      assert.equal((await (await request('head', '/orders/universal-search')).json() as any).totalMatches, 4);
      const headAfter: any = await (await request('head', '/sales-head/dashboard')).json(); assert.equal(headAfter.orders.length, 1); assert.equal(headAfter.customers.length, 1);
      const analytics: any = await (await request('a', '/crm/analytics?month=2026-10')).json(); assert.equal(analytics.monthly.orders, 1); assert.equal(analytics.targets[0].monthlyTarget, 0);
      assert.equal((await request('a', '/crm/analytics?month=garbage')).status, 400);
      assert.equal((await request('a', '/crm/targets', 'PUT', { repId: 'dev-a', monthlyTarget: 50, month: '2026-10' })).status, 403);
      assert.equal((await request('head', '/crm/targets', 'PUT', { repId: 'dev-a', monthlyTarget: 50, month: '2026-10' })).status, 200);
      assert.equal(db.crmTargets[0].monthlyTarget, 50); assert.equal(db.crmTargets[0].previousTarget, 0);
      assert.equal((await (await request('a', '/crm/analytics?month=2026-10')).json() as any).targets[0].monthlyTarget, 50);
      assert.equal((await request('a', '/crm/calls', 'POST', { customerId: 'dev-customer', shopName: 'Dealer A', purpose: 'Follow-up', nextFollowUpDate: '2026-10-29' })).status, 200);
      const c360: any = await (await request('a', '/crm/customer-360')).json(); assert.equal(c360.customers[0].calls.length, 1); assert.equal(c360.customers[0].followups.length, 1); assert(!JSON.stringify(c360).includes('secret'));
      activeSessions.set('development-expired-test-session-token', { token: 'development-expired-test-session-token', userId: 'dev-a', role: 'SALES_REPRESENTATIVE', name: 'Expired', createdAt: Date.now() - 31 * 86400000, expiresAt: Date.now() - 1 }); tokens.push('development-expired-test-session-token');
      assert.equal((await request('expired', '/orders/universal-search')).status, 401);
      assert.equal((await request('accounting', '/orders/dev-order-a/hold', 'POST', { reason: 'Test audit attribution', heldBy: 'Forged Name', heldByRole: 'MAIN_ADMIN' })).status, 200);
      assert.equal(db.orders[0].holdBy, 'Full Accounting Staff Name');
      assert.equal(db.orders[0].holdHistory.at(-1).heldByRole, 'ACCOUNTING');
      assert.equal((await request('accounting', '/orders/dev-order-a/resume', 'POST', { resumedBy: 'Forged Name', resumedByRole: 'MAIN_ADMIN' })).status, 200);
      assert.equal(db.orders[0].holdHistory.at(-1).resumedBy, 'Full Accounting Staff Name');
      assert.equal((await request('admin', '/orders/dev-order-a/status', 'PUT', { orderStatus: 'processing' })).status, 200);
      for (const event of db.orders[0].orderAuditTrail) {
        assert(event.actorId); assert(event.actorName); assert(event.actorDepartment);
        assert(event.date); assert(event.time); assert.equal(event.timeZone, 'Asia/Kolkata');
        assert.equal(event.formattedDate, formatAuditTimestamp(event.timestamp));
      }
      const persistedOrderBeforeFailedEdit = JSON.stringify(db.orders.find((order: any) => order.id === 'dev-order-a'));
      const alertsBeforeFailedEdit = (db.settings.dashboardAlerts || []).length;
      failNextSave = true;
      const failedOrderEdit = await request('admin', '/admin/orders/dev-order-a/modify-items', 'PUT', {
        items: [{ id: 'dev-item', variant: 'This edit must roll back', quantity: 2 }]
      });
      assert.equal(failedOrderEdit.status, 503, 'an order edit must fail closed when persistence declines the commit');
      assert.equal(JSON.stringify(db.orders.find((order: any) => order.id === 'dev-order-a')), persistedOrderBeforeFailedEdit,
        'a failed order save must restore the complete order and version');
      assert.equal((db.settings.dashboardAlerts || []).length, alertsBeforeFailedEdit,
        'a failed order save must not publish a blocking review event');
      const alertsAfterFailedEdit: any[] = await (await request('factory', '/admin/alerts')).json();
      assert(!alertsAfterFailedEdit.some(alert => alert.details?.some((detail: string) => detail.includes('This edit must roll back'))));

      const ledgerBeforeEdit = JSON.stringify(db.stockJvRecords);
      const approvalBeforeEdit = JSON.stringify(db.orders[0].piRevisions);
      assert.equal((await request('factory', '/admin/orders/dev-order-a/modify-items', 'PUT', { items: [{ id: 'dev-item', variant: 'Forged operational edit' }] })).status, 403);
      const orderEditResponse = await request('admin', '/admin/orders/dev-order-a/modify-items', 'PUT', { updatedBy: 'Forged Request Editor', items: [{ id: 'dev-item', variant: '213 12w bk G.bk 3k', quantity: 2 }] });
      assert.equal(orderEditResponse.status, 200);
      const orderEditResult: any = await orderEditResponse.json();
      const firstReviewEvent = db.settings.dashboardAlerts.find((alert: any) => alert.id === orderEditResult.reviewEventId);
      assert(firstReviewEvent && firstReviewEvent.eventId && firstReviewEvent.requiresAcknowledgement);
      assert.equal(firstReviewEvent.updatedBy, 'admin', 'editor identity must come from the authenticated session, not the request body');
      assert.equal(firstReviewEvent.updatedByRole, 'MAIN_ADMIN');
      assert(firstReviewEvent.details.some((detail: string) => detail.includes('Variant: — → 213 12w bk G.bk 3k')));
      assert(firstReviewEvent.details.some((detail: string) => detail.includes('Edited at:')));
      assert(firstReviewEvent.recipientIds.includes('dev-factory'));
      assert(firstReviewEvent.recipientIds.includes('dev-prod-assigned'));
      assert(!firstReviewEvent.recipientIds.includes('dev-prod-other'), 'assigned production user must be the only production recipient');
      assert(!firstReviewEvent.recipientIds.includes('dev-store'), 'unrelated store staff must not receive a production order alert');
      assert(firstReviewEvent.recipientIds.includes('dev-accounting'), 'accounting must review an order with a posted journal or completed billing');
      assert(!firstReviewEvent.recipientIds.includes('dev-head'), 'unrelated sales staff must not receive the blocking alert');
      const factoryAlertsBeforeAck: any[] = await (await request('factory', '/admin/alerts')).json();
      assert(factoryAlertsBeforeAck.some(alert => alert.id === firstReviewEvent.id));
      const factoryAlertsInSecondTab: any[] = await (await request('factory', '/admin/alerts')).json();
      assert(factoryAlertsInSecondTab.some(alert => alert.eventId === firstReviewEvent.eventId), 'reconnects and additional tabs must replay the durable unacknowledged event');
      const unrelatedAlerts: any[] = await (await request('productionOther', '/admin/alerts')).json();
      assert(!unrelatedAlerts.some(alert => alert.id === firstReviewEvent.id));
      const storeAlerts: any[] = await (await request('store', '/admin/alerts')).json();
      assert(!storeAlerts.some(alert => alert.id === firstReviewEvent.id));
      const accountingAlerts: any[] = await (await request('accounting', '/admin/alerts')).json();
      assert(accountingAlerts.some(alert => alert.id === firstReviewEvent.id));
      failNextSave = true;
      const failedAcknowledgement = await request('factory', `/admin/alerts/${firstReviewEvent.id}/acknowledge`, 'POST', {});
      assert.equal(failedAcknowledgement.status, 503, 'acknowledgement must not report success when persistence fails');
      assert.deepEqual(firstReviewEvent.acknowledgedBy, [], 'failed persistence must restore the pending per-user acknowledgement');
      const stillPendingAlerts: any[] = await (await request('factory', '/admin/alerts')).json();
      assert(stillPendingAlerts.some(alert => alert.eventId === firstReviewEvent.eventId), 'failed acknowledgement must remain pending for retry');
      assert.equal((await request('factory', `/admin/alerts/${firstReviewEvent.id}/acknowledge`, 'POST', {})).status, 200);
      assert.deepEqual(firstReviewEvent.acknowledgedBy, ['dev-factory']);
      const factoryNotification = db.notifications.find((notification: any) => notification.eventKey === `order-edit:${firstReviewEvent.eventId}:dev-factory`);
      assert(factoryNotification.readBy.includes('dev-factory'), 'acknowledgement must clear this user’s matching Notification Center item');
      assert.equal((await request('factory', `/admin/alerts/${firstReviewEvent.id}/acknowledge`, 'POST', {})).status, 200, 'replayed acknowledgement must be idempotent');
      const assignedAlertsAfterOtherUserAck: any[] = await (await request('production', '/admin/alerts')).json();
      assert(assignedAlertsAfterOtherUserAck.some(alert => alert.id === firstReviewEvent.id), "one recipient acknowledgement must not clear another user's alert");
      assert.equal((await request('production', `/admin/alerts/${firstReviewEvent.id}/acknowledge`, 'POST', {})).status, 200);
      assert.deepEqual(firstReviewEvent.acknowledgedBy, ['dev-factory', 'dev-prod-assigned']);
      const factoryAlertsAfterAck: any[] = await (await request('factory', '/admin/alerts')).json();
      assert(!factoryAlertsAfterAck.some(alert => alert.id === firstReviewEvent.id));
      const assignedAlertsAfterAck: any[] = await (await request('production', '/admin/alerts')).json();
      assert(!assignedAlertsAfterAck.some(alert => alert.id === firstReviewEvent.id));
      const accountingAlertsStillPending: any[] = await (await request('accounting', '/admin/alerts')).json();
      assert(accountingAlertsStillPending.some(alert => alert.id === firstReviewEvent.id));
      assert.equal(db.orders[0].items[0].orderLine, '213 12w bk G.bk 3k');
      const journalBeforeEdit = JSON.parse(ledgerBeforeEdit);
      assert.equal(db.stockJvRecords.length, journalBeforeEdit.length);
      for (const priorJournal of journalBeforeEdit) {
        const updatedJournal = db.stockJvRecords.find((row: any) => row.id === priorJournal.id);
        assert(updatedJournal, 'order edits must preserve the posted stock journal row');
        const preservedJournal = JSON.parse(JSON.stringify(updatedJournal));
        delete preservedJournal.orderRevisionReviewRequired;
        delete preservedJournal.orderRevisionReviewAt;
        delete preservedJournal.orderRevisionReviewBy;
        delete preservedJournal.orderRevisionReviewReason;
        if (priorJournal.status === undefined) delete preservedJournal.status;
        else preservedJournal.status = priorJournal.status;
        assert.deepEqual(preservedJournal, priorJournal, 'order edits may reopen review without rewriting voucher history');
      }
      const reopenedJournal = db.stockJvRecords.find((row: any) => row.orderId === 'dev-order-a' || row.masterOrderId === 'dev-order-a');
      assert.equal(reopenedJournal?.orderRevisionReviewRequired, true);
      assert.equal(reopenedJournal?.status, 'REVERSAL_PENDING');
      assert.equal(JSON.stringify(db.orders[0].piRevisions), approvalBeforeEdit);
      for (const role of ['factory', 'accounting', 'a', 'head']) {
        const response = await request(role, '/orders/dev-order-a'); assert.equal(response.status, 200);
        const updated: any = await response.json();
        assert.equal(formatOrderItemLine(updated.items[0], { includeSupplyType: false }), '213 12w bk G.bk 3k');
        assert.equal(updated.items[0].issuedQuantity, 2);
      }
      const cancellationRequestResponse = await request('b', '/orders/dev-order-b/request-approval', 'POST', {
        type: 'CANCEL', reason: 'Customer requested cancellation', requestedBy: 'Forged requester', requestedByRole: 'ADMIN'
      });
      assert.equal(cancellationRequestResponse.status, 200);
      const cancellationRequestResult: any = await cancellationRequestResponse.json();
      const cancellationRequestAlert = db.settings.dashboardAlerts.find((alert: any) =>
        alert.eventId === cancellationRequestResult.approvalRequest.id || (alert.eventType === 'ORDER_CANCELLATION_REQUESTED' && alert.orderId === 'dev-order-b')
      );
      assert(cancellationRequestAlert?.eventId);
      assert.equal(cancellationRequestAlert.eventType, 'ORDER_CANCELLATION_REQUESTED');
      assert.equal(cancellationRequestAlert.colorVariant, 'cancel-request');
      assert.notEqual(cancellationRequestAlert.updatedBy, 'Forged requester');
      assert(cancellationRequestAlert.recipientIds.includes('dev-head'), 'Sales Head receives cancellation request review');
      assert(cancellationRequestAlert.recipientIds.includes('dev-factory'), 'Factory Head receives cancellation request review');
      assert(cancellationRequestAlert.recipientIds.includes('dev-prod-assigned'), 'assigned production receives cancellation request review');
      assert(!cancellationRequestAlert.recipientIds.includes('dev-store'), 'unrelated store staff do not receive this production-order request');
      const cancellationRequestFactoryNotification = db.notifications.find((notification: any) => notification.eventKey === `order-alert:${cancellationRequestAlert.eventId}:dev-factory`);
      const cancellationRequestSalesHeadNotification = db.notifications.find((notification: any) => notification.eventKey === `order-alert:${cancellationRequestAlert.eventId}:dev-head`);
      assert.equal(cancellationRequestFactoryNotification?.requiresAcknowledgement, true, 'the cancellation request also has a durable per-user blocker fallback');
      assert.equal(cancellationRequestFactoryNotification?.eventType, 'ORDER_CANCELLATION_REQUESTED');
      const requestAlertsForSales: any[] = await (await request('head', '/admin/alerts')).json();
      assert(requestAlertsForSales.some(alert => alert.id === cancellationRequestAlert.id));
      const requestAlertsForFactory: any[] = await (await request('factory', '/admin/alerts')).json();
      assert(requestAlertsForFactory.some(alert => alert.id === cancellationRequestAlert.id));
      const blockedFactoryTransition = await request('factory', '/orders/dev-order-b/route-division', 'POST', { division: 'PRODUCTION_LINE' });
      assert.equal(blockedFactoryTransition.status, 409, 'running order stage transitions pause while cancellation is pending');
      assert.equal((await request('head', `/admin/alerts/${cancellationRequestAlert.id}/acknowledge`, 'POST', {})).status, 200);
      assert(cancellationRequestSalesHeadNotification.acknowledgedBy.includes('dev-head'), 'request acknowledgement is persisted only on the acknowledging recipient notification');
      const requestAlertStillForFactory: any[] = await (await request('factory', '/admin/alerts')).json();
      assert(requestAlertStillForFactory.some(alert => alert.id === cancellationRequestAlert.id), 'acknowledgement is per recipient user');
      const approvedCancellation = await request('admin', '/orders/dev-order-b/admin-approval-decision', 'POST', { decision: 'APPROVE', adminName: 'Main Admin' });
      assert.equal(approvedCancellation.status, 200);
      const finalCancellationAlert = db.settings.dashboardAlerts.find((alert: any) =>
        alert.eventType === 'ORDER_CANCELLED' && alert.orderId === 'dev-order-b'
      );
      assert(finalCancellationAlert?.eventId);
      assert.notEqual(finalCancellationAlert.eventId, cancellationRequestAlert.eventId, 'request and approval use distinct event IDs and acknowledgements');
      assert(finalCancellationAlert.details.some((detail: string) => detail.includes('Cancellation requested by:')));
      assert(finalCancellationAlert.details.some((detail: string) => detail.includes('Admin approved by:')));
      const finalCancellationNotification = db.notifications.find((notification: any) => notification.eventKey === `order-alert:${finalCancellationAlert.eventId}:dev-factory`);
      assert.equal(finalCancellationNotification?.eventType, 'ORDER_CANCELLED');
      assert.equal(finalCancellationNotification?.requiresAcknowledgement, true);
      const finalAlertsForFactory: any[] = await (await request('factory', '/admin/alerts')).json();
      assert(finalAlertsForFactory.some(alert => alert.id === finalCancellationAlert.id), 'final approval remains blocking after reload/replay');
      assert.equal((await request('factory', `/admin/alerts/${finalCancellationAlert.id}/acknowledge`, 'POST', {})).status, 200);
      assert(finalCancellationNotification.acknowledgedBy.includes('dev-factory'));
      const finalAlertsAfterAck: any[] = await (await request('factory', '/admin/alerts')).json();
      assert(!finalAlertsAfterAck.some(alert => alert.id === finalCancellationAlert.id));
      const legacyFallbackNotification = {
        id: 'legacy-notif-review-event-dev-factory', recipientId: 'dev-factory', recipientRole: 'FACTORY_MANAGER',
        eventType: 'ORDER_MODIFIED', eventId: 'legacy-review-event', alertId: 'legacy-review-event',
        orderId: 'dev-order-a', requiresAcknowledgement: true, read: false, readBy: [], acknowledgedBy: []
      };
      db.notifications.push(legacyFallbackNotification);
      const legacyFallbackAck = await request('factory', '/admin/alerts/legacy-review-event/acknowledge', 'POST', {});
      assert.equal(legacyFallbackAck.status, 200, 'notification-only durable fallback alerts must acknowledge successfully');
      assert(legacyFallbackNotification.acknowledgedBy.includes('dev-factory'));
      assert(legacyFallbackNotification.readBy.includes('dev-factory'));
      assert.equal(legacyFallbackNotification.acknowledged, true);
      assert.equal((await request('factory', '/admin/alerts/legacy-review-event/acknowledge', 'POST', {})).status, 200, 'notification-only acknowledgement replays are idempotent');
      assert.equal((await request('production', '/admin/alerts/legacy-review-event/acknowledge', 'POST', {})).status, 404, 'a different user cannot acknowledge another recipient fallback');
      const names: any = await (await request('admin', '/admin/active-sessions')).json(); assert(JSON.stringify(names).includes('Dealer A'));
      assert.equal((await request('standardAdmin', '/admin/active-sessions')).status, 403, 'the active sessions route must remain strictly MAIN_ADMIN only');
      const orderCountBeforeIdempotencyCheck = db.orders.length;
      const repMember = db.members.find((member: any) => member.id === 'member-dev-a');
      const linkedRep = db.salesReps.find((rep: any) => rep.id === 'dev-a');
      repMember.canPlaceCustomOrder = false;
      linkedRep.canPlaceCustomOrder = true;
      const memberPermissionResponse: any = await (await request('a', '/members/me')).json();
      assert.equal(memberPermissionResponse.canPlaceCustomOrder, false, 'the member permission is authoritative even when the linked sales-rep snapshot is stale');
      const orphanPermissionResponse = await request('orphan', '/members/me');
      const orphanPermission: any = await orphanPermissionResponse.json();
      assert(
        orphanPermissionResponse.status === 401 ||
        orphanPermissionResponse.status === 403 ||
        (orphanPermissionResponse.status === 200 && orphanPermission.canPlaceCustomOrder === false),
        'a session with no matching member or sales-rep row must fail closed'
      );
      const enquiryCountBeforeForbiddenCustomOrder = (db.enquiries || []).length;
      const forbiddenCustomOrderResponse = await request('a', '/crm/custom-order', 'POST', {
        clientSubmissionId: 'regression-custom-order-forbidden',
        customerName: 'Forbidden Custom Order',
        items: [{ productName: 'Test model', quantity: 1 }]
      });
      assert.equal(forbiddenCustomOrderResponse.status, 403, 'a staff member without custom-order access is rejected by the create endpoint');
      assert.equal((db.enquiries || []).length, enquiryCountBeforeForbiddenCustomOrder, 'forbidden custom order must not create an enquiry');
      repMember.canPlaceDirectFactoryOrder = false;
      const forbiddenDirectOrderResponse = await request('a', '/crm/direct-factory-order', 'POST', {
        clientSubmissionId: 'regression-direct-order-forbidden',
        customerName: 'Forbidden Direct Order',
        items: [{ productName: 'Test model', quantity: 1 }]
      });
      assert.equal(forbiddenDirectOrderResponse.status, 403, 'a sales rep without explicit direct factory order access is rejected');
      assert.equal(db.orders.length, orderCountBeforeIdempotencyCheck, 'forbidden direct factory order must not be created');
      repMember.canPlaceDirectFactoryOrder = true;
      repMember.memberId = '7990101414';
      repMember.mobile = '7990101414';
      linkedRep.employeeId = '7990101414';
      linkedRep.mobile = '7990101414';
      const permissionSaveResponse = await request('admin', '/members/member-dev-a', 'PUT', {
        memberId: '7990101414',
        mobile: '7990101414',
        canPlaceCustomOrder: false,
        canPlaceDirectFactoryOrder: true
      });
      assert.equal(permissionSaveResponse.status, 200, 'admin can save updated order permissions');
      assert.equal((await request('a', '/members/me')).status, 200, 'saving unchanged login identifiers and permissions does not sign the member out');
      const directFactoryPayload = {
        clientSubmissionId: 'regression-direct-order-submit-001',
        customerName: 'Idempotency Test Customer',
        customerShopName: 'Idempotency Test Shop',
        customerCity: 'Surat',
        salesRepId: 'dev-a',
        salesRepName: 'Rep A',
        createdBy: 'Rep A',
        items: [{ productName: 'Test model', modelNumber: 'TEST', quantity: 2, unit: 'PCS', status: 'active' }]
      };
      const [firstCreateResponse, retryCreateResponse] = await Promise.all([
        request('a', '/crm/direct-factory-order', 'POST', directFactoryPayload),
        request('a', '/crm/direct-factory-order', 'POST', directFactoryPayload)
      ]);
      assert.equal(firstCreateResponse.status, 201, 'first request creates the order');
      assert.equal(retryCreateResponse.status, 200, 'idempotent retry returns the existing order');
      const firstCreatedOrder: any = await firstCreateResponse.json();
      const retriedCreatedOrder: any = await retryCreateResponse.json();
      assert.equal(firstCreatedOrder.order.id, retriedCreatedOrder.order.id, 'same submission key returns the original order');
      assert.equal(db.orders.length, orderCountBeforeIdempotencyCheck + 1, 'retry must not add another order');
      assert.equal(db.orders[0].items[0].id, `${db.orders[0].id}_line_1`, 'new order lines receive stable IDs');

      const intentionalSecondOrderResponse = await request('a', '/crm/direct-factory-order', 'POST', {
        ...directFactoryPayload,
        clientSubmissionId: 'regression-direct-order-submit-002'
      });
      assert.equal(intentionalSecondOrderResponse.status, 201, 'a different submission key creates a new order');
      assert.equal(db.orders.length, orderCountBeforeIdempotencyCheck + 2, 'a new submission key can create a deliberate second order');
    } finally {
      tokens.forEach(token => activeSessions.delete(token));
      await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
    }
  }},
  { name: 'Factory and Production departments receive both order and Factory Head instructions with author names', run: () => {
    const entries = getCleanOrderInstructionEntries({
      factoryInstructions: 'Keep original order instruction.',
      shareInstructions: 'Keep original order instruction.',
      factoryRoutingNotes: 'Check for ready stock.',
      factoryRoutingNoteBy: 'Paresh Vasoya',
      instructionHistory: [
        { stage: 'ORDER_CREATION', instruction: 'Keep original order instruction.', createdBy: 'Sales Rep Name' },
        { stage: 'FACTORY_ROUTING', instruction: 'Check for ready stock.', createdBy: 'Paresh Vasoya' }
      ]
    });
    assert.deepEqual(entries, [
      { label: 'Sales Rep Name', text: 'Keep original order instruction.' },
      { label: 'Paresh Vasoya', text: 'Check for ready stock.' }
    ], 'both distinct instructions should display their authors, while duplicate legacy aliases are collapsed');
  }},
  { name: 'stock instructions retain the authenticated staff member as author', run: () => {
    const order: any = { id: 'instruction-author-test', instructionHistory: [] };
    appendInstructionHistory(order, {
      stage: 'PRODUCTION_STOCK_CHECK',
      stageLabel: 'Production stock check',
      instruction: 'Check the ready stock before issuing.',
      createdBy: 'Paresh Vasoya',
      createdRole: 'FACTORY_MANAGER'
    });
    appendInstructionHistory(order, {
      stage: 'FINISHED_STOCK_CHANGE',
      stageLabel: 'Finished stock change',
      instruction: 'Change the ready stock finish to 4K.',
      createdBy: 'Production Manager Name',
      createdRole: 'PRODUCTION_TEAM'
    });
    assert.equal(getInstructionAuthor(order, 'Check the ready stock before issuing.', 'PRODUCTION_STOCK_CHECK'), 'Paresh Vasoya');
    assert.equal(getInstructionAuthor(order, 'Change the ready stock finish to 4K.', 'FINISHED_STOCK_CHANGE'), 'Production Manager Name');
    assert.equal(getInstructionAuthor(order, 'Missing note', 'PRODUCTION_STOCK_CHECK'), undefined);
  }},
  { name: 'instruction displays resolve the staff author and short stage from the order ledger', run: () => {
    const order: any = { id: 'stock-history-author', instructionHistory: [{
      id: 'stock-instruction', stage: 'PRODUCTION_STOCK_CHECK', stageLabel: 'Production stock check / material request',
      instruction: 'Use 40 pcs from ready stock.', createdBy: 'Paresh Vasoya', createdRole: 'PRODUCTION_TEAM',
      createdAt: '2026-10-24T02:00:00.000Z'
    }] };
    assert.equal(getInstructionAuthor(order, 'Use 40 pcs from ready stock.', 'PRODUCTION_STOCK_CHECK'), 'Paresh Vasoya');
    assert.equal(getInstructionStageShortLabel('PRODUCTION_STOCK_CHECK'), 'Stock');
    assert.equal(formatInstructionByline(order.instructionHistory[0]), 'Paresh Vasoya (Stock)');
    assert.equal(formatInstructionByline({ stage: 'FINISHED_STOCK_CHANGE', createdBy: 'Not recorded (legacy order)' }), 'Legacy record (Finish)');
  }},
  { name: 'browser Back stays within the app and restores the previous nested tab', run: () => {
    const root = createAppNavigationState(null, 'accounting-dashboard', 0, { hocDashboardTab: 'stock_jv' });
    assert.equal(canGoBackFromAppState(root), false);
    const previousTab = createAppNavigationState(root, undefined, 1, { hocDashboardTab: 'order_pi' });
    assert.equal(canGoBackFromAppState(previousTab), true);
    assert.equal(previousTab.hocDashboardTab, 'order_pi');
    const restoredRoot = createAppNavigationState(root, undefined, 0);
    assert.equal(canGoBackFromAppState(restoredRoot), false);
  }},
  { name: 'order instructions are shown once even when propagated across stages or legacy fields', run: () => {
    const order: any = { id: 'instruction-dedupe-test', createdAt: '2026-10-23T10:00:00.000Z' };
    const first = appendInstructionHistory(order, {
      stage: 'ORDER_CREATION', stageLabel: 'Order creation',
      instruction: 'Deliver the order to Ahmedabad tomorrow.',
      createdBy: 'Sales Rep', createdRole: 'SALES_REPRESENTATIVE'
    });
    const forwarded = appendInstructionHistory(order, {
      stage: 'FACTORY_ROUTING', stageLabel: 'Factory routing',
      instruction: '  Deliver   the order to Ahmedabad tomorrow.  ',
      createdBy: 'Factory Head', createdRole: 'FACTORY_MANAGER'
    });
    const newInstruction = appendInstructionHistory(order, {
      stage: 'PRODUCTION_STOCK_CHECK', stageLabel: 'Production stock check',
      instruction: 'Keep the housing batch separate.',
      createdBy: 'Production Manager', createdRole: 'PRODUCTION_TEAM'
    });
    assert(first, 'first instruction should be recorded');
    assert.equal(forwarded, null, 'forwarding the same instruction must not create another ledger entry');
    assert(newInstruction, 'a distinct stage instruction should be recorded');

    const history = getOrderInstructionHistory({
      ...order,
      shareInstructions: 'Deliver the order to Ahmedabad tomorrow.',
      notes: 'Deliver the order to Ahmedabad tomorrow.',
      factoryInstructions: 'Deliver the order to Ahmedabad tomorrow.',
      factoryStageInstructions: 'Keep the factory label visible.',
      storeIssueInstructions: 'Issue only the approved material batch.',
      qcInstructions: 'QC confirmed the batch for billing.'
    });
    assert.equal(history.length, 5, 'legacy aliases must not duplicate ledger records, while stage-specific notes remain visible');
    assert.equal(history.find(entry => entry.instruction === 'Deliver the order to Ahmedabad tomorrow.')?.createdBy, 'Sales Rep', 'the original author record should be retained');
    assert(history.some(entry => entry.instruction === 'Keep the housing batch separate.'));
    assert(history.some(entry => entry.instruction === 'Issue only the approved material batch.'));
    assert(history.some(entry => entry.instruction === 'QC confirmed the batch for billing.'));
    assert(history.some(entry => entry.instruction === 'Keep the factory label visible.'));
  }},
  { name: 'dashboard polling and cache persistence avoid unnecessary work across roles', run: () => {
    const cache = readFileSync('src/utils/dashboardApiCache.ts', 'utf8');
    const admin = readFileSync('src/pages/admin/AdminDashboardPage.tsx', 'utf8');
    const customer = readFileSync('src/pages/CustomerDashboardPage.tsx', 'utf8');
    const salesHead = readFileSync('src/pages/SalesHeadTeamOverview.tsx', 'utf8');
    assert.match(cache, /window\.setInterval\(\(\) => refreshActiveEntries\(\), 30000\)/,
      'the shared dashboard cache should scan no more often than the 30-second refresh cadence');
    assert.match(cache, /function persistApiCache\(\)[\s\S]*?window\.setTimeout\([\s\S]*?writePersistentApiCache\(\)/,
      'cache snapshot serialization and storage writes must be debounced off API response handling');
    assert.match(admin, /registerBackgroundRefresh\([\s\S]*?\}, 30000\)/,
      'Admin polling should use the shared visible-tab-aware 30-second scheduler');
    assert.match(customer, /registerBackgroundRefresh\(\(\) => fetchUserData\(true\), 30000\)/,
      'Customer polling should match the shared 30-second scheduler');
    assert.doesNotMatch(customer, /setInterval\(\(\) => \{ void fetchUserData\(true\); \}, 8000\)/,
      'Customer dashboard must not poll every eight seconds');
    assert.match(salesHead, /registerBackgroundRefresh\(\(\) => loadData\(true\), 30000\)/,
      'Sales Head dashboard should retain event refreshes with a visible-tab-aware fallback');
  }},
  { name: 'Accounting pending inquiry startup fetches one page and preserves load-more access', run: () => {
    const accounting = readFileSync('src/pages/AccountingDashboardPage.tsx', 'utf8');
    assert.match(accounting, /new URLSearchParams\(\{ status: 'pending', limit: '50', q: search \}\)/,
      'Accounting should fetch only the first pending inquiry page during startup');
    assert.doesNotMatch(accounting, /for \(let pageIndex = 0; pageIndex < 20; pageIndex\+\+\)/,
      'Accounting startup must not serially fetch up to twenty inquiry pages');
    assert.match(accounting, /pendingInquiryPiCursor/);
    assert.match(accounting, /Load more pending inquiries/,
      'Accounting must keep access to the remaining pending inquiry pages');
  }},
  { name: 'pending PI is view-only until approval and desktop share carries payment details', run: () => {
    const viewer = readFileSync('src/context/DocumentViewerContext.tsx', 'utf8');
    const sales = readFileSync('src/pages/SalesRepDashboardPage.tsx', 'utf8');
    assert.match(viewer, /readOnly\?: boolean/);
    assert.match(viewer, /!currentDocument\.readOnly && <div className="flex items-center justify-between gap-2\.5 flex-wrap">/,
      'read-only PI preview must hide download/share controls');
    assert.match(viewer, /'image\/jpeg': file,[\s\S]*?'text\/plain': new Blob\(\[piCaption\]/,
      'desktop clipboard copy must include the PI image and payment caption');
    assert.match(sales, /readOnly: true,[\s\S]{0,100}documentType: 'PI'/,
      'Sales must open pending order PI revisions in read-only mode');
    assert.match(sales, /readOnly: !\['VERIFIED', 'ACCEPTED'\]\.includes/,
      'Inquiry PI export actions must remain locked until accepted');
    const bank = formatPiSplitShareMessage({
      paymentMode: 'bank', bankAmount: 37800, cashAmount: 0, totalAmount: 37800, billingComparableTotal: 37800
    });
    assert.match(bank, /Bank Amount: ₹37,800\.00/);
    assert.match(bank, /Total Amount: ₹37,800\.00/);
    assert.doesNotMatch(bank, /Cash Amount:/);
    const split = formatPiSplitShareMessage({
      paymentMode: 'split', bankAmount: 20000, cashAmount: 10000, totalAmount: 33000,
      billingComparableTotal: 30000, oldBankAmount: 2000, oldCashAmount: 1000
    });
    assert.match(split, /Cash Amount: ₹10,000\.00/);
    assert.match(split, /Bank Amount: ₹20,000\.00/);
    assert.match(split, /Old Cash Amount: ₹1,000\.00/);
    assert.match(split, /Old Bank Amount: ₹2,000\.00/);
    assert.match(split, /Total Amount: ₹33,000\.00/);
  }},
  { name: 'large report and document exporters load only when users request them', run: () => {
    const salesCrm = readFileSync('src/components/crm/SalesCrmMasterHub.tsx', 'utf8');
    const adminCrm = readFileSync('src/components/admin/CrmManagementTab.tsx', 'utf8');
    const invoice = readFileSync('src/components/dashboard/InternalProformaInvoiceGenerator.tsx', 'utf8');
    const thermal = readFileSync('src/utils/thermalPdfGenerator.ts', 'utf8');
    assert.doesNotMatch(salesCrm, /import \{ buildXlsxWorkbook \} from/);
    assert.match(salesCrm, /await import\('\.\.\/\.\.\/utils\/xlsxExport'\)/);
    assert.doesNotMatch(adminCrm, /import \{ buildXlsxWorkbook \} from/);
    assert.match(adminCrm, /await import\('\.\.\/\.\.\/utils\/xlsxExport'\)/);
    assert.doesNotMatch(invoice, /import .* from ['"](?:html2canvas|html-to-image)['"]/);
    assert.match(invoice, /await import\('html2canvas'\)/);
    assert.match(invoice, /await import\('html-to-image'\)/);
    assert.doesNotMatch(thermal, /import .* from ['"](?:pdf-lib|html-to-image)['"]/);
    assert.match(thermal, /await import\('pdf-lib'\)/);
    assert.match(thermal, /await import\('html-to-image'\)/);
  }}
];
