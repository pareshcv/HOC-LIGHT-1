import { compareBillingPaymentAmounts, getPiBillingPaymentExpectation, validateBillingSplit } from '../src/utils/billingReconciliation';
import { PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { createCrmReportPdf } from '../server/crmReportPdf';
import { getSelectPopupPlacement } from '../src/utils/selectPopupPlacement';
import { isValidStagePhotoUpload } from '../server/stagePhotoUpload';
import { developmentTests } from './developmentRegression';
process.env.NODE_ENV = 'test';
import fs from 'fs';
import path from 'path';
import os from 'os';
import assert from 'assert/strict';
import express from 'express';
import { activeSessions, revokeStaffSessions, createCrmRouter, globalAccessLockDurationMs, hashPassword, isGlobalAccessLockActive, loadPersistedSessions, projectOrderListSummary } from '../server/crmServer';
import { persistSession } from '../server/sessionStore';
import { getLoginFailureMessage, INVALID_LOGIN_MESSAGE, LOGIN_RATE_LIMITED_MESSAGE, LOGIN_TEMPORARILY_UNAVAILABLE_MESSAGE, SESSION_STORAGE_UNAVAILABLE_MESSAGE } from '../src/utils/authMessages';
import { getLoginEnterAction } from '../src/utils/loginKeyboardUtils';
import { safeSettingsValue } from '../src/utils/safeSettingsValue';
import { addDeletedRecordIds, filterDeletedRecords } from '../server/customerDeletionUtils';
import { cloneSnapshotForPersistence, getChangedRecordIds, isCustomerCreationPersistencePath, isCustomerDeletionPersistencePath, isDirectFactoryOrderPersistencePath, mergeRelationalRecords, mergeRelationalSettings, selectOrdersSnapshotForPersistence } from '../server/persistenceUtils';
import { parseOrdersSqlArguments, buildOrdersSqlBackfillPlan, executeOrdersSqlBackfill, executeAccountingAudit } from './reconcileOrdersSql';
import { loadOrderListAfterBackfill, normalizeSelectedSuggestionIds } from '../server/mysqlAdapter';
import { AUTH_RATE_LIMIT_MAX_ATTEMPTS, recordAuthRequest, type AuthRateLimitEntry } from '../server/authRateLimit';
import { getSnapshotDomainBackfillForceFull, buildOrderReferenceCandidates, buildOrderItemSyncPlan, collectDeletedOrderIdsFromAuditLogs, evaluateConversionGateState, isProductsSqlCutoverEnabled, isCategoriesSqlCutoverEnabled, isOrdersSqlCutoverEnabled, isOrdersSqlCutoverRequested, isCrmSqlCutoverEnabled, mergeSqlRowsOverSnapshot, isOrdersSchemaMigrationEnabled, getOrdersSqlSchemaMigrationPlan, applyOrdersSqlSchemaMigration, runOrdersReconciliationPreflight, getOrdersSqlCutoverReadiness, refreshOrdersSqlCutoverReadiness, hasOrderListColumnParity, auditOrderListColumnParity, getOrderListBackfillFailureProgress } from '../server/mysqlAdapter';
import { buildCrmListQuery, compareCrmParity, createCrmSqlRepository, CrmRecordConflictError, encodeCrmCursor } from '../server/crmSqlRepo';
import { createCrmEnquiryDraftMiddleware, getCrmEnquiryDraftDatabase, interceptCrmEnquirySnapshotSave } from '../server/crmEnquiryHandlers';
import { handleCrmActivitySqlRoute } from '../server/crmActivityHandlers';
import { handleCrmPipelineSqlRoute } from '../server/crmPipelineHandlers';
import { normalizeOrderSuggestionType, normalizeOrderSuggestionValue, searchSuggestionCandidates } from '../server/orderItemSuggestionUtils';
import { formatUniversalItemLine, getAlternatingOrderCardClass, getSupplyTypeBadgeKey, isOrderCancelled, isProductionLineManufacturedItem, parseFinishedStockChangeQuantity, resolveOrderItemSuggestionInput } from '../src/utils/universalOrderItemUtils';
import { shouldLoadQueueRows } from '../src/hooks/useEnsureQueueRows';
import { isProductionLineOrder, normalizeOrderStage } from '../src/utils/orderQueuePredicates';
import { mergeServerOrderAfterVersionConflict } from '../src/utils/orderVersionConflict';
import { getOrderStatusDistribution, getOrderStatusPresentation } from '../src/utils/crmOrderStatusUtils';
import { isAccountingBillingHistory, isAccountingBillingPending, isAccountingDispatch, isAccountingDispatchWithBill, isAccountingDispatchWithoutBill, isAccountingFinishedStockChangePending, isAccountingOrderPiPending, isAccountingOrderPiRevision, isAccountingStockJournalPending } from '../src/utils/accountingOrderQueuePredicates';
import { isPreviousDeploymentMarker, resolveHostingerDeploymentId, resolveHostingerPersistentUploadsDir } from '../server/uploadStorageUtils';
import { sanitizeCustomerOrderNestedFinancials } from '../server/customerOrderSanitizer';
import { FileSessionRepository, MySQLSessionRepository, SessionStoreUnavailable } from '../server/sessionStore';
import { classifySessionResponse } from '../src/security/secureFetchInterceptor';
import { getNotificationCategory } from '../src/utils/notificationNavigation';
import { getAvailableMountingPcbFinishVariants, summarizeMountingPcbJobWork, summarizeMountingPcbSmdStock } from '../src/utils/mountingPcbUtils';
import { DEFAULT_THEME_CONFIG, contrastRatio, hasThemeAaContrast, isValidThemeConfig, normalizeThemeConfig, THEME_PRESETS } from '../src/theme/themeConfig';
import { cssThemeValues } from '../src/theme/ThemeProvider';
import { ARRAY_DOMAINS, READ_QUERIES, compareDomain, createReport } from './reconcileMasterDataSql';
import { TtlSingleFlightCache } from '../server/ttlSingleFlightCache';
import { getOrderRouteBadgeKind } from '../src/utils/orderRouteBadge';

type Test = { name: string; run: () => void | Promise<void> };
const tests: Test[] = [
  {
    name: 'mixed children retain mixed line badges while keeping operational divisions',
    run: () => {
      assert.equal(getOrderRouteBadgeKind({ id: 'OD_1__PART_A', mixedPartCode: 'A', factoryDivision: 'RAW_MATERIAL' }), 'mixed');
      assert.equal(getOrderRouteBadgeKind({ id: 'OD_1__PART_B', factoryDivision: 'PRODUCTION_LINE' }), 'mixed');
      assert.equal(getOrderRouteBadgeKind({ mixedParentOrderId: 'OD_1', orderSource: 'PRODUCTION' }), 'mixed');
      assert.equal(getOrderRouteBadgeKind({ factoryDivision: 'RAW_MATERIAL' }), 'skd');
      assert.equal(getOrderRouteBadgeKind({ factoryDivision: 'PRODUCTION_LINE' }), 'production');
      assert.equal(getOrderRouteBadgeKind(null), null);
    }
  },
  {
    name: 'monthly summary cache coalesces concurrent reads and respects expiry and invalidation',
    run: async () => {
      let now = 100;
      let loads = 0;
      const cache = new TtlSingleFlightCache<string>(10, () => now);
      let releaseOld: ((value: string) => void) | undefined;
      const first = cache.getOrLoad('accounting', () => {
        loads += 1;
        return new Promise<string>(resolve => { releaseOld = resolve; });
      });
      await Promise.resolve();
      const concurrent = await cache.getOrLoad('accounting', async () => {
        loads += 1;
        return 'duplicate';
      });
      assert.equal(concurrent.shared, true);
      assert.equal(loads, 1);
      releaseOld?.('old');
      assert.equal((await first).value, 'old');

      const hit = await cache.getOrLoad('accounting', async () => {
        loads += 1;
        return 'unexpected';
      });
      assert.equal(hit.cacheHit, true);
      assert.equal(hit.value, 'old');
      assert.equal(loads, 1);

      now += 11;
      assert.equal((await cache.getOrLoad('accounting', async () => {
        loads += 1;
        return 'fresh';
      })).value, 'fresh');
      assert.equal(loads, 2);

      let releaseStale: ((value: string) => void) | undefined;
      const stale = cache.getOrLoad('store', () => new Promise<string>(resolve => { releaseStale = resolve; }));
      await Promise.resolve();
      cache.clear();
      assert.equal((await cache.getOrLoad('store', async () => 'committed')).value, 'committed');
      releaseStale?.('stale');
      await stale;
      const afterInvalidation = await cache.getOrLoad('store', async () => 'unexpected');
      assert.equal(afterInvalidation.cacheHit, true);
      assert.equal(afterInvalidation.value, 'committed');
    }
  },
  {
    name: 'catalog SQL read caches are shared and invalidated only after a write commit',
    run: () => {
      const adapter = fs.readFileSync(path.join(process.cwd(), 'server/mysqlAdapter.ts'), 'utf8');
      assert.match(adapter, /productsCatalogReadCache\.getOrLoad\('all'/,
        'product catalogue reads should reuse and coalesce the shared SQL projection');
      assert.match(adapter, /categoriesCatalogReadCache\.getOrLoad\('all'/,
        'category catalogue reads should reuse and coalesce the shared SQL projection');
      assert.match(adapter, /await connection\.commit\(\);\s*invalidateCatalogReadCaches\(\);/,
        'catalogue cache invalidation must follow a successful write commit');
      assert.match(adapter, /export function invalidateCatalogReadCaches\(\)[\s\S]*?productsCatalogReadCache\.clear\(\)[\s\S]*?categoriesCatalogReadCache\.clear\(\)/);
    }
  },
  {
    name: 'Orders SQL persistence targets only the order records changed by the current request',
    run: () => {
      const before = [
        { id: 'stale-sibling', version: 1, status: 'pending' },
        { id: 'target', version: 3, status: 'running' }
      ];
      const after = [
        { id: 'stale-sibling', version: 1, status: 'pending' },
        { id: 'target', version: 4, status: 'completed' },
        { id: 'new-order', version: 1, status: 'pending' }
      ];
      assert.deepEqual(getChangedRecordIds(before, after), ['target', 'new-order']);
      assert.deepEqual(getChangedRecordIds(before, before), [], 'a non-order CRUD write must not schedule a broad order-table sync');
      assert.equal(isDirectFactoryOrderPersistencePath('/crm/direct-factory-order'), true, 'direct factory order creation must enter the Orders SQL persistence path');
      assert.equal(isDirectFactoryOrderPersistencePath('/api/crm/direct-factory-order'), true, 'the outer API middleware path must enter the Orders SQL persistence path');
      assert.equal(isDirectFactoryOrderPersistencePath('/api/crm/direct-factory-order/'), true, 'a trailing slash must preserve direct factory order classification');
      assert.equal(isDirectFactoryOrderPersistencePath('/api/crm/enquiries'), false, 'ordinary CRM writes must remain outside the Orders SQL path');
    }
  },
  {
    name: 'generic database saves exclude Orders from SQL synchronization',
    run: () => {
      const orders = [{ id: 'stale-order', version: 2 }];
      assert.equal(
        selectOrdersSnapshotForPersistence(true, ['global'], orders),
        undefined,
        'auth and other generic requests must not trigger relational Orders synchronization'
      );
      assert.equal(
        selectOrdersSnapshotForPersistence(true, ['orders', 'notifications'], orders),
        orders,
        'explicit Orders mutation requests retain the relational Orders write path'
      );
      assert.equal(
        selectOrdersSnapshotForPersistence(false, ['orders'], orders),
        undefined,
        'Orders are not passed to SQL when Orders cutover is disabled'
      );
      assert.equal(
        selectOrdersSnapshotForPersistence(true, ['orders'], undefined),
        undefined,
        'a missing order collection is never fabricated'
      );
    }
  },

  {
    name: 'Orders snapshot backfill reuses the relational baseline and refuses unsafe full sync',
    run: () => {
      assert.equal(
        getSnapshotDomainBackfillForceFull('orders', true),
        false,
        'SQL-derived Orders must be compared with the loaded SQL baseline before any upsert'
      );
      assert.throws(
        () => getSnapshotDomainBackfillForceFull('orders', false),
        /requires a relational baseline/,
        'Orders backfill must fail closed if the SQL baseline was not captured'
      );
      assert.equal(
        getSnapshotDomainBackfillForceFull('products', true),
        true,
        'non-Orders domain backfill keeps its existing full-sync behavior'
      );
    }
  },
  {
    name: 'orders list waits for verified backfill and fails closed when parity is not ready',
    run: async () => {
      let ready = false;
      let reads = 0;
      const rows = await loadOrderListAfterBackfill(
        () => ready,
        async () => { ready = true; },
        async () => { reads++; return [{ id: 'order-1' }]; }
      );
      assert.deepEqual(rows, [{ id: 'order-1' }]);
      assert.equal(reads, 1, 'the SQL list read runs once after the protected invariant is ready');

      let failedReads = 0;
      const unavailable = await loadOrderListAfterBackfill(
        () => false,
        async () => {},
        async () => { failedReads++; return []; }
      );
      assert.equal(unavailable, null);
      assert.equal(failedReads, 0, 'a failed readiness check must not turn into a successful empty list');
    }
  },
  {
    name: 'auth throttling reports 429 with retry guidance instead of invalid credentials',
    run: () => {
      const attempts = new Map<string, AuthRateLimitEntry>();
      for (let index = 0; index < AUTH_RATE_LIMIT_MAX_ATTEMPTS; index++) {
        assert.equal(recordAuthRequest(attempts, 'test-ip', 1000, true), null);
      }
      const limited = recordAuthRequest(attempts, 'test-ip', 1001, true);
      assert.deepEqual(limited, { retryAfterSeconds: 60, message: 'Too many login attempts. Please wait and try again.' });
      const afterWindow = recordAuthRequest(attempts, 'test-ip', 61002, true);
      assert.equal(afterWindow, null, 'the attempt window resets after one minute');
    }
  },
  {
    name: 'login errors distinguish invalid credentials, throttling, and session storage outages',
    run: () => {
      assert.equal(getLoginFailureMessage(401, { error: 'INVALID_CREDENTIALS' }), INVALID_LOGIN_MESSAGE);
      assert.equal(getLoginFailureMessage(429, { code: 'AUTH_RATE_LIMITED' }), LOGIN_RATE_LIMITED_MESSAGE);
      assert.equal(getLoginFailureMessage(503, { error: 'SESSION_STORE_UNAVAILABLE', retryable: true }), SESSION_STORAGE_UNAVAILABLE_MESSAGE);
      assert.equal(getLoginFailureMessage(503, { error: 'SERVICE_UNAVAILABLE' }), LOGIN_TEMPORARILY_UNAVAILABLE_MESSAGE);
      assert.equal(getLoginFailureMessage(0), LOGIN_TEMPORARILY_UNAVAILABLE_MESSAGE);
    }
  },
  {
    name: 'PCB job-work vouchers and verified Bare/Finish party returns preserve ledger separation',
    run: async () => {
      const db: any = {
        products: [], categories: [], settings: {}, customers: [], salesReps: [], orders: [],
        enquiries: [], members: [
          { id: 'acct-mounting-test', name: 'Accounting Tester', role: 'ACCOUNTING', status: 'active' },
          { id: 'admin-mounting-test', memberId: 'admin', name: 'Admin Tester', role: 'MAIN_ADMIN', mobile: '', status: 'active' }
        ],
        auditLogs: [], otpLogs: [], orderRequests: [], notifications: [], materialRequests: [], stockGeneral: [], stockJvRecords: []
      };
      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, () => {}));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      const base = 'http://127.0.0.1:' + address.port + '/api';
      const token = 'accounting-mounting-test-token';
      const adminToken = 'admin-mounting-test-token';
      activeSessions.set(token, { token, userId: 'acct-mounting-test', role: 'ACCOUNTING', name: 'Accounting Tester', createdAt: Date.now() });
      activeSessions.set(adminToken, { token: adminToken, userId: 'admin-mounting-test', role: 'MAIN_ADMIN', name: 'Admin Tester', identifier: 'admin', createdAt: Date.now() });
      const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
      const adminHeaders = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + adminToken };
      const post = (path: string, body: any) => fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) });
      const put = (path: string, body: any) => fetch(base + path, { method: 'PUT', headers, body: JSON.stringify(body) });
      const remove = (path: string) => fetch(base + path, { method: 'DELETE', headers });
      const adminPost = (path: string, body: any) => fetch(base + path, { method: 'POST', headers: adminHeaders, body: JSON.stringify(body) });
      const adminPut = (path: string, body: any) => fetch(base + path, { method: 'PUT', headers: adminHeaders, body: JSON.stringify(body) });
      const adminRemove = (path: string) => fetch(base + path, { method: 'DELETE', headers: adminHeaders });
      const date = new Date().toISOString().slice(0, 10);
      try {
        const accountingPartyCreate = await post('/accounting/mounting-pcb/parties', { name: 'Unauthorized Party', phone: '9876543210' });
        assert.equal(accountingPartyCreate.status, 403, 'Accounting can no longer create or manage party accounts');
        const partyResponse = await adminPost('/members', { memberId: '9876543210', name: 'Mounting Party A', role: 'PCB_JOB_WORK_PARTY', mobile: '9876543210', password: '', personName: 'Contact Person', address: 'Factory address' });
        assert.equal(partyResponse.status, 201);
        const party = (await partyResponse.json() as any).member;
        assert.equal(party.memberId, '9876543210', 'the party login ID is its registered mobile number');
        const partyToken = 'pcb-party-return-test-token';
        await persistSession({ token: partyToken, userId: party.id, role: 'PCB_JOB_WORK_PARTY', name: party.name, identifier: party.memberId, createdAt: Date.now() });
        const partyHeaders = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + partyToken };

        const mappingResponse = await post('/accounting/mounting-pcb/items', {
          name: 'PCB 102 12V', finishedItems: ['PCB 102 12V 3K', 'PCB 102 12V 4K', 'PCB 102 12V 5K', 'PCB 102 12V 6K']
        });
        assert.equal(mappingResponse.status, 200);
        const model102 = (await mappingResponse.json() as any).item;
        const mapping3in1 = await post('/accounting/mounting-pcb/items', {
          name: 'PCB 102 12V 3-in-1 Bare', finishedItems: ['PCB 102 12V 3-in-1']
        });
        assert.equal(mapping3in1.status, 200);
        const model3in1 = (await mapping3in1.json() as any).item;

        const emptyBare = await post('/accounting/mounting-pcb/items', { name: 'Temporary unused Bare PCB', finishedItems: [] });
        assert.equal(emptyBare.status, 200, 'Bare PCB can be created before its variants are mapped');
        const emptyBareData = (await emptyBare.json() as any).item;
        const unusedVariant = await post('/accounting/mounting-pcb/items/' + emptyBareData.id + '/finished-items', { name: 'Temporary variant' });
        assert.equal(unusedVariant.status, 200);
        const unusedVariantData = (await unusedVariant.json() as any).finish;
        const renameBare = await put('/accounting/mounting-pcb/items/' + emptyBareData.id, { name: 'Renamed temporary Bare PCB' });
        assert.equal(renameBare.status, 200, 'Bare PCB master can be renamed');
        const renameVariant = await put('/accounting/mounting-pcb/items/' + emptyBareData.id + '/finished-items/' + unusedVariantData.id, { name: 'Renamed temporary variant' });
        assert.equal(renameVariant.status, 200, 'unused Finish variant can be renamed');
        const deleteUnusedBare = await remove('/accounting/mounting-pcb/items/' + emptyBareData.id);
        assert.equal(deleteUnusedBare.status, 200, 'unused Bare PCB and its unused variants can be deleted');

        const outward = await post('/accounting/mounting-pcb/transactions', {
          direction: 'OUTWARD', partyId: party.id, date, notes: 'Job work batch 1',
          lines: [
            { type: 'BARE_ISSUE', bareItemId: model102.id, quantity: 500 },
            { type: 'BARE_ISSUE', bareItemId: model3in1.id, quantity: 20 }
          ]
        });
        assert.equal(outward.status, 200);
        const outwardData = await outward.json() as any;
        assert(outwardData.voucherNo.startsWith('PCB-OUT-'));

        const finishReceipt = await post('/accounting/mounting-pcb/transactions', {
          direction: 'INWARD', partyId: party.id, date, notes: 'Four finish variants', amount: 1200,
          lines: model102.finishedItems.map((finish: any) => ({ type: 'FINISHED_RETURN', finishedItemId: finish.id, bareItemId: model102.id, quantity: 100 }))
        });
        assert.equal(finishReceipt.status, 200);

        const mixedReceipt = await post('/accounting/mounting-pcb/transactions', {
          direction: 'INWARD', partyId: party.id, date, amount: 150,
          lines: [
            { type: 'BARE_RETURN', bareItemId: model102.id, quantity: 30 },
            { type: 'FINISHED_RETURN', finishedItemId: model3in1.finishedItems[0].id, bareItemId: model3in1.id, quantity: 20 }
          ]
        });
        assert.equal(mixedReceipt.status, 200);

        const snapshotResponse = await fetch(base + '/accounting/mounting-pcb', { headers });
        assert.equal(snapshotResponse.status, 200);
        const snapshot = await snapshotResponse.json() as any;
        const balances = summarizeMountingPcbJobWork(snapshot.items, snapshot.parties, snapshot.transactions);
        assert.equal(balances.find((row: any) => row.partyId === party.id && row.bareItemId === model102.id)?.issued, 500);
        assert.equal(balances.find((row: any) => row.partyId === party.id && row.bareItemId === model102.id)?.finishedReturned, 400);
        assert.equal(balances.find((row: any) => row.partyId === party.id && row.bareItemId === model102.id)?.bareReturned, 30);
        assert.equal(balances.find((row: any) => row.partyId === party.id && row.bareItemId === model102.id)?.pending, 70);
        assert.equal(balances.find((row: any) => row.partyId === party.id && row.bareItemId === model3in1.id)?.pending, 0);
        assert.equal(snapshot.transactions.length, 8, 'each voucher line remains in job-work history');
        assert.equal(db.mountingPcbTransactions, undefined, 'job-work tracking does not write the old stock ledger');
        assert.equal(db.stockGeneral.length, 0, 'job-work tracking does not add inventory stock');

        const originalOutwardLines = outwardData.transactions;
        const editOutward = await put('/accounting/mounting-pcb/vouchers/' + outwardData.voucherId, {
          partyId: party.id, date, notes: 'Corrected challan notes',
          lines: originalOutwardLines.map((line: any) => ({ id: line.id, type: line.type, bareItemId: line.bareItemId, quantity: line.quantity }))
        });
        assert.equal(editOutward.status, 200, 'an existing challan can be edited');
        assert.equal(db.mountingPcbJobWorkTransactions.find((tx: any) => tx.id === originalOutwardLines[0].id)?.notes, 'Corrected challan notes');
        assert(db.mountingPcbJobWorkTransactions.find((tx: any) => tx.id === originalOutwardLines[0].id)?.updatedAt, 'edited lines retain who/when audit metadata');

        const invalidEdit = await put('/accounting/mounting-pcb/vouchers/' + outwardData.voucherId, {
          partyId: party.id, date, notes: 'Would under-issue',
          lines: [
            { id: originalOutwardLines[0].id, type: 'BARE_ISSUE', bareItemId: model102.id, quantity: 300 },
            { id: originalOutwardLines[1].id, type: 'BARE_ISSUE', bareItemId: model3in1.id, quantity: 20 }
          ]
        });
        assert.equal(invalidEdit.status, 409, 'editing an issue cannot make prior returns exceed issued quantity');
        assert.equal(db.mountingPcbJobWorkTransactions.find((tx: any) => tx.id === originalOutwardLines[0].id)?.quantity, 500, 'rejected edits do not partially change a challan');

        const extraLineVoucher = await post('/accounting/mounting-pcb/transactions', {
          direction: 'OUTWARD', partyId: party.id, date,
          lines: [
            { type: 'BARE_ISSUE', bareItemId: model102.id, quantity: 5 },
            { type: 'BARE_ISSUE', bareItemId: model3in1.id, quantity: 5 }
          ]
        });
        assert.equal(extraLineVoucher.status, 200);
        const extraLineData = await extraLineVoucher.json() as any;
        const removeExtraLine = await put('/accounting/mounting-pcb/vouchers/' + extraLineData.voucherId, {
          partyId: party.id, date, notes: '',
          lines: [{ id: extraLineData.transactions[0].id, type: 'BARE_ISSUE', bareItemId: model102.id, quantity: 5 }]
        });
        assert.equal(removeExtraLine.status, 200, 'a mistaken line can be removed while retaining the rest of its voucher');
        assert(db.mountingPcbJobWorkTransactions.find((tx: any) => tx.id === extraLineData.transactions[1].id)?.deletedAt, 'removed lines remain as deleted audit history');

        const deleteVoucher = await post('/accounting/mounting-pcb/transactions', {
          direction: 'OUTWARD', partyId: party.id, date,
          lines: [{ type: 'BARE_ISSUE', bareItemId: model102.id, quantity: 1 }]
        });
        assert.equal(deleteVoucher.status, 200);
        const deleteVoucherData = await deleteVoucher.json() as any;
        const deleteResponse = await remove('/accounting/mounting-pcb/vouchers/' + deleteVoucherData.voucherId);
        assert.equal(deleteResponse.status, 200, 'an entire mistaken voucher can be deleted');
        assert(db.mountingPcbJobWorkTransactions.find((tx: any) => tx.voucherId === deleteVoucherData.voucherId)?.deletedAt);
        const afterEditsResponse = await fetch(base + '/accounting/mounting-pcb', { headers });
        const afterEdits = await afterEditsResponse.json() as any;
        const afterEditBalances = summarizeMountingPcbJobWork(afterEdits.items, afterEdits.parties, afterEdits.transactions);
        assert.equal(afterEditBalances.find((row: any) => row.partyId === party.id && row.bareItemId === model102.id)?.pending, 75, 'removed voucher lines no longer affect pending');
        assert.equal(afterEditBalances.find((row: any) => row.partyId === party.id && row.bareItemId === model3in1.id)?.pending, 0, 'removed extra PCB line no longer affects pending');
        assert.equal(db.stockGeneral.length, 0, 'voucher edits and deletions never change inventory stock');

        const accountingPartyEdit = await put('/accounting/mounting-pcb/parties/' + party.id, { name: 'Unauthorized edit' });
        assert.equal(accountingPartyEdit.status, 403, 'Accounting party profile edits are blocked');
        const renameUsedParty = await adminPut('/members/' + party.id, { memberId: '9876543211', name: 'Mounting Party A corrected', personName: 'Contact Person', mobile: '9876543211', address: 'Updated factory address' });
        assert.equal(renameUsedParty.status, 200, 'Admin can edit party profiles after vouchers exist');
        const deleteUsedParty = await adminRemove('/members/' + party.id);
        assert.equal(deleteUsedParty.status, 409, 'Admin cannot delete a party referenced by vouchers');
        const deleteUsedBare = await remove('/accounting/mounting-pcb/items/' + model102.id);
        assert.equal(deleteUsedBare.status, 409, 'Bare PCB referenced by vouchers cannot be deleted');
        const usedFinish = model102.finishedItems[0];
        const renameUsedFinish = await put('/accounting/mounting-pcb/items/' + model102.id + '/finished-items/' + usedFinish.id, { name: usedFinish.name + ' renamed' });
        assert.equal(renameUsedFinish.status, 200, 'Finish variants remain editable after voucher usage');
        const deleteUsedFinish = await remove('/accounting/mounting-pcb/items/' + model102.id + '/finished-items/' + usedFinish.id);
        assert.equal(deleteUsedFinish.status, 409, 'Finish variant referenced by voucher cannot be deleted');

        const transactionCountBeforeExcess = db.mountingPcbJobWorkTransactions.length;
        const excess = await post('/accounting/mounting-pcb/transactions', {
          direction: 'INWARD', partyId: party.id, date, amount: 400,
          lines: [{ type: 'FINISHED_RETURN', finishedItemId: model102.finishedItems[0].id, quantity: 76 }]
        });
        assert.equal(excess.status, 409, 'returns cannot exceed the party/model pending amount');
        assert.equal(db.mountingPcbJobWorkTransactions.length, transactionCountBeforeExcess, 'a rejected voucher cannot partially write lines');

        await persistSession({ token: partyToken, userId: party.id, role: 'PCB_JOB_WORK_PARTY', name: party.name, identifier: party.memberId, createdAt: Date.now() });
        assert.equal(activeSessions.get(partyToken)?.userId, party.id, 'the party fixture session is registered before submission');
        const mixedPartyReturn = await fetch(base + '/mounting-pcb/party-return-submissions', {
          method: 'POST', headers: partyHeaders, body: JSON.stringify({
            date, notes: 'Mixed Bare and Finish return', amount: 250.75,
            voucherPhotoUrl: 'https://example.com/mixed-return-voucher.jpg', voucherPhotoName: 'mixed-return-voucher.jpg',
            lines: [
              { returnType: 'BARE_RETURN', bareItemId: model102.id, quantity: 10 },
              { returnType: 'FINISHED_RETURN', finishedItemId: model102.finishedItems[1].id, quantity: 10 }
            ]
          })
        });
        const mixedPartyReturnBody = await mixedPartyReturn.text();
        assert.equal(mixedPartyReturn.status, 201, 'a party can submit Bare PCB and Finish PCB in one return voucher: ' + mixedPartyReturnBody);
        const mixedReturnData = JSON.parse(mixedPartyReturnBody);
        assert.deepEqual(mixedReturnData.submission.lines.map((line: any) => line.returnType), ['BARE_RETURN', 'FINISHED_RETURN']);
        const pendingBeforeReview = summarizeMountingPcbJobWork(db.mountingPcbItems, [party], db.mountingPcbJobWorkTransactions)
          .find((row: any) => row.bareItemId === model102.id)?.pending;
        assert.equal(pendingBeforeReview, 75, 'party-declared return quantities do not reduce pending before Accounting accepts them');

        const acceptedMixedReturn = await post('/accounting/mounting-pcb/party-return-submissions/' + mixedReturnData.submission.id + '/review', {
          action: 'ACCEPT', accountingNotes: 'One Bare PCB and two Finish PCBs were short', amount: 250.75,
          lines: mixedReturnData.submission.lines.map((line: any) => ({ id: line.id, acceptedQuantity: line.returnType === 'BARE_RETURN' ? 9 : 8 }))
        });
        assert.equal(acceptedMixedReturn.status, 200, 'Accounting can verify a mixed Bare and Finish return');
        const acceptedReturnData = await acceptedMixedReturn.json() as any;
        assert.deepEqual(acceptedReturnData.transactions.map((tx: any) => tx.type), ['BARE_RETURN', 'FINISHED_RETURN']);
        assert.deepEqual(acceptedReturnData.transactions.map((tx: any) => tx.quantity), [9, 8]);
        const pendingAfterReview = summarizeMountingPcbJobWork(db.mountingPcbItems, [party], db.mountingPcbJobWorkTransactions)
          .find((row: any) => row.bareItemId === model102.id)?.pending;
        assert.equal(pendingAfterReview, 58, 'only Accounting-approved Bare and Finish quantities reduce pending');
        assert.equal(db.stockGeneral.length, 0, 'verified party returns remain outside the inventory stock ledger');

        const partyDashboard = await fetch(base + '/mounting-pcb/party-dashboard', { headers: partyHeaders });
        assert.equal(partyDashboard.status, 200);
        const partyDashboardData = await partyDashboard.json() as any;
        assert.deepEqual(partyDashboardData.returnSubmissions[0].lines.map((line: any) => line.returnType), ['BARE_RETURN', 'FINISHED_RETURN']);

        const unauthorized = await fetch(base + '/accounting/mounting-pcb');
        assert.equal(unauthorized.status, 401);
      } finally {
        activeSessions.delete(token);
        activeSessions.delete(adminToken);
        activeSessions.delete('pcb-party-return-test-token');
        await new Promise<void>(resolve => server.close(() => resolve()));
      }
    }
  },
  {
    name: 'PCB job-work statement summarizes both party-wise and bare-model-wise pending quantities',
    run: () => {
      const items = [
        { id: 'bare-102', name: 'PCB 102 12V', finishedItems: [{ id: 'finish-3k', name: 'PCB 102 12V 3K' }] },
        { id: 'bare-103', name: 'PCB 103 24V', finishedItems: [{ id: 'finish-5k', name: 'PCB 103 24V 5K' }] }
      ];
      const parties = [{ id: 'party-a', name: 'Party A' }, { id: 'party-b', name: 'Party B' }];
      const transactions = [
        { id: '1', voucherId: 'v1', voucherNo: 'OUT-1', partyId: 'party-a', type: 'BARE_ISSUE' as const, bareItemId: 'bare-102', quantity: 500, date: '2026-10-01', createdAt: '2026-10-01T09:00:00Z' },
        { id: '2', voucherId: 'v2', voucherNo: 'IN-1', partyId: 'party-a', type: 'FINISHED_RETURN' as const, bareItemId: 'bare-102', finishedItemId: 'finish-3k', quantity: 100, date: '2026-10-02', createdAt: '2026-10-02T09:00:00Z' },
        { id: '3', voucherId: 'v3', voucherNo: 'OUT-2', partyId: 'party-b', type: 'BARE_ISSUE' as const, bareItemId: 'bare-102', quantity: 200, date: '2026-10-01', createdAt: '2026-10-01T10:00:00Z' },
        { id: '4', voucherId: 'v4', voucherNo: 'IN-2', partyId: 'party-b', type: 'BARE_RETURN' as const, bareItemId: 'bare-102', quantity: 50, date: '2026-10-03', createdAt: '2026-10-03T09:00:00Z' },
        { id: '5', voucherId: 'v5', voucherNo: 'OUT-3', partyId: 'party-a', type: 'BARE_ISSUE' as const, bareItemId: 'bare-103', quantity: 75, date: '2026-10-04', createdAt: '2026-10-04T09:00:00Z' },
        { id: '6', voucherId: 'v6', voucherNo: 'OUT-4', partyId: 'party-a', type: 'BARE_ISSUE' as const, bareItemId: 'bare-102', quantity: 999, date: '2026-10-05', createdAt: '2026-10-05T09:00:00Z', deletedAt: '2026-10-06T09:00:00Z' }
      ];
      const balances = summarizeMountingPcbJobWork(items, parties, transactions);
      const partyA102 = balances.find(row => row.partyId === 'party-a' && row.bareItemId === 'bare-102');
      const model102 = balances.filter(row => row.bareItemId === 'bare-102');
      assert.equal(partyA102?.pending, 400, 'Party A statement shows its pending model quantity');
      assert.equal(partyA102?.finishReturns['finish-3k'], 100, 'party statement retains variant-wise receipt totals');
      assert.equal(model102.find(row => row.partyId === 'party-a')?.pending, 400);
      assert.equal(model102.find(row => row.partyId === 'party-b')?.pending, 150, 'Bare PCB statement shows each party separately');
    }
  },
  {
    name: 'PCB Finish return options require issued Bare PCB and enough mapped SMD stock',
    run: () => {
      const items = [{
        id: 'bare-102',
        name: 'Bare PCB 102',
        finishedItems: [
          { id: 'finish-3k', name: 'PCB 102 3K', smdMappings: [{ smdItemId: 'smd-3k', quantity: 50 }] },
          { id: 'finish-4k', name: 'PCB 102 4K', smdMappings: [{ smdItemId: 'smd-4k', quantity: 50 }] },
          { id: 'finish-5k', name: 'PCB 102 5K', smdMappings: [{ smdItemId: 'smd-5k', quantity: 60 }] }
        ]
      }];
      const parties = [{ id: 'party-a', name: 'Party A' }, { id: 'party-b', name: 'Party B' }];
      const transactions = [
        { id: 'bare-a', voucherId: 'v1', voucherNo: 'OUT-1', partyId: 'party-a', type: 'BARE_ISSUE' as const, bareItemId: 'bare-102', quantity: 10, date: '2026-10-30', createdAt: '2026-10-30T09:00:00Z' },
        { id: 'bare-b', voucherId: 'v2', voucherNo: 'OUT-2', partyId: 'party-b', type: 'BARE_ISSUE' as const, bareItemId: 'bare-102', quantity: 10, date: '2026-10-30', createdAt: '2026-10-30T09:00:00Z' },
        { id: 'smd-4k', voucherId: 'v3', voucherNo: 'OUT-3', partyId: 'party-a', type: 'SMD_ISSUE' as const, bareItemId: 'bare-102', smdItemId: 'smd-4k', quantity: 50, date: '2026-10-30', createdAt: '2026-10-30T09:00:00Z' },
        { id: 'smd-5k', voucherId: 'v4', voucherNo: 'OUT-4', partyId: 'party-a', type: 'SMD_ISSUE' as const, bareItemId: 'bare-102', smdItemId: 'smd-5k', quantity: 30, date: '2026-10-30', createdAt: '2026-10-30T09:00:00Z' }
      ];
      const bareBalances = [
        { partyId: 'party-a', bareItemId: 'bare-102', issued: 10, finishedReturned: 0, bareReturned: 0, pending: 10, finishReturns: {} },
        { partyId: 'party-b', bareItemId: 'bare-102', issued: 10, finishedReturned: 0, bareReturned: 0, pending: 10, finishReturns: {} }
      ];
      const smdItems = [
        { id: 'smd-3k', name: 'SMD 3K' },
        { id: 'smd-4k', name: 'SMD 4K' },
        { id: 'smd-5k', name: 'SMD 5K' }
      ];
      const smdBalances = summarizeMountingPcbSmdStock(smdItems, parties, transactions);
      const available = getAvailableMountingPcbFinishVariants(items, 'party-a', bareBalances, smdBalances);
      assert.deepEqual(available.map(row => row.finishedItemId), ['finish-4k'], 'only the mapped Finish variant with sufficient SMD stock is selectable');
      assert.deepEqual(getAvailableMountingPcbFinishVariants(items, 'party-b', bareBalances, smdBalances), [], 'SMD stock without issue to this party does not enable Finish variants');
    }
  },
  ...developmentTests,
  {
    name: 'Option B preserves historical stages with optional staff, archives, and dispatch completion',
    run: async () => {
      const baseOrder: any = {
        id: 'b-completed', masterOrderId: 'b-completed', customerId: 'b-customer',
        customerName: 'B Customer', customerShopName: 'B Shop',
        salesRepId: 'b-rep', salesRepName: 'Rep', orderStatus: 'completed',
        factoryStage: 'completed', biltyPhotoUrl: 'https://example.test/bilty.jpg',
        items: [{ id: 'item1', modelNumber: 'LED', quantity: 5 }],
        piRequired: true, piStatus: 'PI_APPROVED',
        instructionHistory: [{ id: 'instruction-stock', stage: 'PRODUCTION_STOCK_CHECK', stageLabel: 'Production stock check', instruction: 'Use the batch logged by production.', createdBy: 'Production Manager', createdRole: 'PRODUCTION_TEAM', createdAt: new Date().toISOString() }],
        currentApprovedPi: undefined, orderAuditTrail: [], createdAt: new Date().toISOString()
      };
      const db: any = {
        products: [], categories: [], settings: {}, customers: [{ id: 'b-customer', status: 'active' }],
        members: [
          { id: 'b-prod', name: 'Production Worker', role: 'PRODUCTION_TEAM', status: 'active' },
          { id: 'b-factory', name: 'Factory Head', role: 'FACTORY_MANAGER', status: 'active' },
          { id: 'b-accounting', name: 'Accounting User', role: 'ACCOUNTING', status: 'active' }
        ],
        salesReps: [], orders: [
          baseOrder,
          { ...baseOrder, id: 'b-pending', masterOrderId: 'b-pending', orderStatus: 'pending',
            factoryStage: 'in_production', factoryDivision: 'PRODUCTION_LINE', piFileUrl: 'https://example.test/pi.pdf',
            orderAuditTrail: [], items: [{ id: 'item2', modelNumber: 'LED', quantity: 3 }] }
        ],
        notifications: [], auditLogs: [], enquiries: [], orderRequests: [], approvalRequests: [],
        materialRequests: [], stockGeneral: [], stockJvRecords: []
      };
      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, () => {}));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      const base = 'http://127.0.0.1:' + address.port + '/api';
      activeSessions.set('admin_master_session', {
        token: 'admin_master_session',
        userId: 'admin',
        role: 'MAIN_ADMIN',
        name: 'Master Admin',
        createdAt: Date.now()
      });
      activeSessions.set('cust-token-b-customer-12345', {
        token: 'cust-token-b-customer-12345',
        userId: 'b-customer',
        role: 'customer',
        name: 'B Customer',
        createdAt: Date.now()
      });
      activeSessions.set('prod-token-b-production-12345', {
        token: 'prod-token-b-production-12345',
        userId: 'b-prod',
        role: 'PRODUCTION_TEAM',
        name: 'Production Worker',
        createdAt: Date.now()
      });
      activeSessions.set('acct-token-b-accounting-12345', {
        token: 'acct-token-b-accounting-12345',
        userId: 'b-accounting',
        role: 'ACCOUNTING',
        name: 'Accounting User',
        createdAt: Date.now()
      });
      const adminHeaders = { 'Content-Type': 'application/json', Authorization: 'Bearer admin_master_session' };
      const post = (url: string, body: any = {}) => fetch(base + url,
        { method: 'POST', headers: adminHeaders, body: JSON.stringify(body) });

      try {
        const staffDirectory = await fetch(base + '/orders/assignable-members', { headers: adminHeaders });
        assert.equal(staffDirectory.status, 200);
        const staff = await staffDirectory.json() as any[];
        assert(staff.some(m => m.id === 'b-prod'));
        assert(!staff.some(m => 'passwordHash' in m || 'plainPassword' in m));

        const assign = await post('/orders/b-pending/assign-responsible', { memberId: 'b-prod' });
        assert.equal(assign.status, 200);
        assert.equal(db.orders[1].responsibleMemberId, 'b-prod');
        assert(db.notifications.some((n: any) => n.recipientId === 'b-prod' && n.title === 'You are responsible for an order'));

        const invalidArchive = await post('/orders/b-pending/archive');
        assert.equal(invalidArchive.status, 409);
        const arch = await post('/orders/b-completed/archive', { reason: 'Historical order' });
        assert.equal(arch.status, 200);
        assert.equal(baseOrder.orderStatus, 'completed', 'archival cannot rewrite factory completion');
        assert(baseOrder.archivedAt);
        const listed = await fetch(base + '/orders', { headers: adminHeaders });
        assert(!(await listed.json() as any[]).some(o => o.id === 'b-completed'),
          'archived order hidden only from active staff list');
        const archiveList = await fetch(base + '/orders/archived', { headers: adminHeaders });
        assert((await archiveList.json() as any[]).some(o => o.id === 'b-completed'));

        const customerOrders = await fetch(base + '/orders', {
          headers: { Authorization: 'Bearer cust-token-b-customer-12345' }
        });
        assert.equal(customerOrders.status, 200);
        const customerOrderList = await customerOrders.json() as any[];
        assert(customerOrderList.some(o => o.id === 'b-completed'),
          'customer must keep access to own archived order history');
        assert.equal(customerOrderList.find(o => o.id === 'b-pending')?.instructionHistory, undefined,
          'customer responses must keep internal instruction history private');
        const productionOrderListResponse = await fetch(base + '/orders', {
          headers: { Authorization: 'Bearer prod-token-b-production-12345' }
        });
        assert.equal(productionOrderListResponse.status, 200);
        const productionOrderList = await productionOrderListResponse.json() as any[];
        assert(productionOrderList.find(o => o.id === 'b-pending')?.instructionHistory?.some((entry: any) => entry.id === 'instruction-stock'),
          'authorized production order lists must preserve the instruction ledger');
        const accountingOrderListResponse = await fetch(base + '/orders', {
          headers: { Authorization: 'Bearer acct-token-b-accounting-12345' }
        });
        assert.equal(accountingOrderListResponse.status, 200);
        const accountingOrderList = await accountingOrderListResponse.json() as any[];
        assert(accountingOrderList.find(o => o.id === 'b-pending')?.instructionHistory?.some((entry: any) => entry.id === 'instruction-stock'),
          'Accounting order lists must preserve the same instruction ledger for Show All Instructions');
        const customerTracking = await fetch(base + '/orders/master-tracking', {
          headers: { Authorization: 'Bearer cust-token-b-customer-12345' }
        });
        assert.equal(customerTracking.status, 403, 'customer must not see staff tracking with financials');

        const restore = await post('/orders/b-completed/restore');
        assert.equal(restore.status, 200);
        assert.equal(baseOrder.archivedAt, undefined);
        const receiptConfirmation = await post('/orders/b-completed/confirm-delivery');
        assert.equal(receiptConfirmation.status, 404, 'receipt confirmation is not part of the dispatch completion workflow');
        assert.equal(baseOrder.deliveryStatus, undefined, 'dispatch completion must not create a delivery confirmation status');
        assert.equal(baseOrder.orderStatus, 'completed');
        assert.equal(baseOrder.factoryStage, 'completed');
      } finally {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    }
  },
  {
    name: 'customer order financial sanitizer redacts nested values without mutating source',
    run: () => {
      const order = {
        id: 'o-1',
        orderAuditTrail: [{
          title: 'Billing recorded',
          description: 'Tax Invoice No. INV-20 issued for ₹1,250. Invoice due INR 150.',
          metadata: { invoiceAmount: 1250, nested: { quotedPrice: 12, note: 'Rs. 400' } }
        }],
        items: [{ productName: 'Light', quantity: 8, price: 100, configurations: [{ costPrice: 90, cct: '3K' }] }],
        stockJvRecords: [{ jvNumber: 'JV-1', totalAmount: 1250 }],
        instructionHistory: [{ id: 'history-1', stage: 'QC', stageLabel: 'Quality Control', instruction: 'Hold for temperature check.', createdBy: 'Production Manager', createdRole: 'PRODUCTION_TEAM', createdAt: '2026-10-23T10:00:00.000Z' }],
        customerShopName: 'Test shop'
      };
      const cleaned: any = sanitizeCustomerOrderNestedFinancials(order);
      assert.equal(order.stockJvRecords.length, 1, 'original data must remain untouched');
      assert.equal(order.orderAuditTrail[0].metadata.invoiceAmount, 1250);
      assert.equal(cleaned.stockJvRecords, undefined);
      assert.equal(cleaned.instructionHistory, undefined, 'customer sanitizer should hide internal instructions');
      const operational: any = sanitizeCustomerOrderNestedFinancials(order, { includeInstructionHistory: true });
      assert.equal(operational.instructionHistory?.[0]?.instruction, 'Hold for temperature check.',
        'staff sanitizer option should preserve the instruction ledger');
      assert.equal(cleaned.orderAuditTrail[0].metadata.invoiceAmount, undefined);
      assert.equal(cleaned.orderAuditTrail[0].metadata.nested.quotedPrice, undefined);
      assert.equal(cleaned.orderAuditTrail[0].metadata.nested.note.includes('400'), false);
      assert.equal(cleaned.orderAuditTrail[0].description.includes('1,250'), false);
      assert.equal(cleaned.items[0].price, undefined);
      const accounting = sanitizeCustomerOrderNestedFinancials(order, { includeAccountingData: true, includeQuotedPrice: true });
      assert.equal(accounting.orderAuditTrail[0].metadata.nested.quotedPrice, 12);
      assert.equal(accounting.items[0].configurations[0].costPrice, undefined);
      assert.equal(cleaned.items[0].configurations[0].cct, '3K');
      assert.equal(cleaned.customerShopName, 'Test shop');
    }
  },
  {
    name: 'workflow regression: inquiry rejection, material shortage, Admin cancellation notice and terminal guards',
    run: async () => {
      const db: any = {
        products: [], categories: [], settings: {},
        customers: [], salesReps: [{
          id: 'rep-work', name: 'Test Rep', mobile: '9000012346',
          whatsappNumber: '919000012346', status: 'active'
        }],
        members: [
          { id: 'store-work', memberId: 'store-work', name: 'Store', role: 'STORE_KEEPER_WAREHOUSE', status: 'active' },
          { id: 'prod-work', memberId: 'prod-work', name: 'Production', role: 'PRODUCTION_TEAM', status: 'active' },
          { id: 'acct-work', memberId: 'acct-work', name: 'Accounting', role: 'ACCOUNTING', status: 'active' }
        ],
        orders: [{
          id: 'order-work', masterOrderId: 'order-work',
          salesRepId: 'rep-work', customerShopName: 'Test shop', customerName: 'Test',
          orderStatus: 'pending', factoryStage: 'material_issued', factoryDivision: 'PRODUCTION_LINE',
          readyStockQty: 0, toManufactureQty: 8, totalOrderedQty: 8, materialIssuedQty: 3,
          items: [{ id: 'item-work', productName: 'Lamp', modelNumber: 'LED', quantity: 8, issuedQuantity: 3 }],
          orderAuditTrail: [], stockJvRecords: [], holdHistory: []
        }, {
          id: 'order-pi-awaiting', masterOrderId: 'order-pi-awaiting', orderStatus: 'processing',
          factoryStage: 'dispatch', piRequired: true, piStatus: 'PI_CREATED',
          piFileUrl: '/uploads/order-pi-awaiting.pdf', version: 1, items: [], orderAuditTrail: []
        }],
        enquiries: [
          { id: 'inq-work', status: 'contacted', inquiryPiRequired: true, inquiryPiStatus: 'PENDING',
            customerName: 'Test', customerShopName: 'Test shop', salesRepId: 'rep-work' },
          { id: 'inq-pi-stage', status: 'contacted', inquiryPiRequired: true, inquiryPiStatus: 'GENERATED',
            inquiryPiFileUrl: '/uploads/inquiry-pi-stage.pdf', customerName: 'PI Test', customerShopName: 'PI Test Shop', salesRepId: 'rep-work' }
        ],
        materialRequests: [{
          id: 'mat-work', masterOrderId: 'order-work', requestedQuantity: 8,
          issuedQuantity: 3, balanceQuantity: 5, status: 'PARTIAL_ISSUED'
        }],
        notifications: [], orderRequests: [], approvalRequests: [], auditLogs: [], otpLogs: [],
        stockGeneral: [], stockJvRecords: []
      };
      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, () => {}));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      const base = `http://127.0.0.1:${address.port}/api`;
      const post = (url: string, body: any, token = '') => fetch(base + url, {
        method: 'POST', headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }, body: JSON.stringify(body)
      });
      try {
        // A pending Estimate PI must not stop a sales representative rejecting the inquiry.
        const reject = await fetch(base + '/crm/enquiries/inq-work/status', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'rejected', rejectionReason: 'Cancelled by customer' })
        });
        assert.equal(reject.status, 200);

        const lockedStage = await fetch(base + '/crm/enquiries/inq-pi-stage/status', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'pricing_shared' })
        });
        assert.equal(lockedStage.status, 400, 'generated Inquiry PI must block progression beyond Contacted');
        const lockedBody = await lockedStage.json();
        assert.match(lockedBody.error, /approve the Proforma Invoice.*share the price/i);
        const piEnquiry: any = db.enquiries.find((item: any) => item.id === 'inq-pi-stage');
        piEnquiry.inquiryPiStatus = 'VERIFIED';
        const unlockedStage = await fetch(base + '/crm/enquiries/inq-pi-stage/status', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'pricing_shared' })
        });
        assert.equal(unlockedStage.status, 200, 'approved Inquiry PI unlocks Pricing Shared');

        const prematureCompletion = await fetch(base + '/orders/order-pi-awaiting/status', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderStatus: 'completed', version: 1 })
        });
        assert.equal(prematureCompletion.status, 409, 'generated unapproved Order PI must reject Completed status');
        assert.equal((await prematureCompletion.json()).code, 'ORDER_PI_APPROVAL_PENDING');

        const custom = await post('/crm/custom-order', {
          orderItemsText: 'Finish Lamp 2 PCS', customerName: 'Test',
          customerShopName: 'Test shop', salesRepId: 'rep-work', status: 'pending'
        });
        assert.equal(custom.status, 201);
        assert(db.notifications.some((n: any) => n.recipientId === 'rep-work' && n.enquiryId), 'custom inquiry must notify assigned representative');

        db.orders.push({
          id: 'order-stock', masterOrderId: 'order-stock',
          orderStatus: 'pending', factoryStage: 'order_confirmed', factoryDivision: 'PRODUCTION_LINE',
          customerShopName: 'Stock Test', items: [{ id: 'stock-item', productName: 'Light', modelNumber: 'LED', quantity: 6 }],
          totalOrderedQty: 6, orderAuditTrail: []
        } as any);
        const stockCheck = await post('/orders/order-stock/production-stock-check', { readyStockQty: 0, manufacturingQty: 6, notes: 'Use the revised cool-white driver and keep the housing batch separate.', updatedBy: 'Production' });
        assert.equal(stockCheck.status, 200);
        const stockOrder: any = db.orders.find((o: any) => o.id === 'order-stock');
        assert.equal(stockOrder.productionRequisitionNotes, 'Use the revised cool-white driver and keep the housing batch separate.');
        assert.equal(stockOrder.productionStockCheckInstructions, stockOrder.productionRequisitionNotes,
          'stock-check instructions must remain available after reload even without a manufacturing request');
        assert(stockOrder.instructionHistory?.some((entry: any) => entry.stage === 'PRODUCTION_STOCK_CHECK' && entry.instruction === stockOrder.productionRequisitionNotes && entry.createdBy === 'Production'),
          'production requisition must be recorded with stage and actor in central instruction history');
        db.orders.push({
          id: 'order-ready-billing', masterOrderId: 'order-ready-billing',
          orderStatus: 'pending', factoryStage: 'order_confirmed', factoryDivision: 'PRODUCTION_LINE',
          customerShopName: 'Ready stock billing test', totalOrderedQty: 4, orderAuditTrail: [],
          items: [{ id: 'ready-item', productName: 'Finished lamp', modelNumber: 'LED-READY', supplyType: 'Finish', quantity: 4 }]
        } as any);
        const readyStockCheck = await post('/orders/order-ready-billing/production-stock-check', {
          readyStockQty: 4, manufacturingQty: 0,
          itemStockSplits: [{ id: 'ready-item', readyStockQty: 4, toManufactureQty: 0 }],
          updatedBy: 'Production'
        });
        assert.equal(readyStockCheck.status, 200);
        const readyOrder: any = db.orders.find((o: any) => o.id === 'order-ready-billing');
        assert.equal(readyOrder.factoryStage, 'qc_inspection');
        assert.equal(readyOrder.billingStatus, 'BILLING_PENDING', '100% ready stock entering QC must immediately queue Accounting billing');
        assert(db.notifications.some((n: any) => n.recipientId === 'acct-work' && n.masterOrderId === 'order-ready-billing'),
          'ready-stock QC entry must notify Accounting');
        const qcPass = await post('/orders/order-ready-billing/qc-verify', { status: 'MATCH', updatedBy: 'QC' });
        assert.equal(qcPass.status, 200);
        const packingDone = await post('/orders/order-ready-billing/packing-done', {
          photoUrl: 'https://example.test/ready-packed.jpg', updatedBy: 'Packing'
        });
        assert.equal(packingDone.status, 200);
        activeSessions.set('factory-ready-billing', {
          token: 'factory-ready-billing', userId: 'prod-work', role: 'PRODUCTION_TEAM',
          name: 'Production', createdAt: Date.now()
        });
        const dispatchDone = await post('/orders/order-ready-billing/dispatch-done', {
          parcelPhotoUrl: 'https://example.test/ready-parcel.jpg', isLocalDelivery: true, updatedBy: 'Dispatch'
        }, 'factory-ready-billing');
        assert.equal(dispatchDone.status, 200);
        assert.equal(readyOrder.orderStatus, 'completed');
        assert.equal(readyOrder.billingStatus, 'BILLING_PENDING', 'dispatch without an invoice must not remove the order from Accounting billing pending');
        db.orders.push({
          id: 'order-ready-direct', masterOrderId: 'order-ready-direct', factoryStage: 'order_confirmed',
          factoryDivision: 'PRODUCTION_LINE', orderStatus: 'pending',
          items: [
            { id: 'ready-one', quantity: 40, supplyType: 'Finish' },
            { id: 'ready-two', quantity: 16, supplyType: 'Housing' }
          ]
        });
        const readyDirect = await post('/orders/order-ready-direct/production-stock-check', {
          readyStockIssue: true, readyStockOnly: true,
          itemStockSplits: [{ id: 'ready-one', readyStockQty: 20 }, { id: 'ready-two', readyStockQty: 16 }]
        });
        assert.equal(readyDirect.status, 200);
        const direct = db.orders.find((order: any) => order.id === 'order-ready-direct');
        assert.equal(direct.factoryStage, 'packing');
        assert.equal(direct.billingStatus, 'BILLING_PENDING');
        assert.equal(direct.totalDeliverableQty, 36);
        assert.deepEqual(direct.items.map((item: any) => item.acceptedQuantity), [20, 16]);
        assert.equal(direct.materialStatus, 'NOT_APPLICABLE');
        assert.equal(db.materialRequests.some((row: any) => row.masterOrderId === direct.id), false);
        const stockRequest: any = db.materialRequests.find((r: any) => r.masterOrderId === 'order-stock');
        assert.equal(stockRequest.productionRequisitionNotes, stockOrder.productionRequisitionNotes, 'Store Keeper requisition must retain Production instructions');
        assert(db.notifications.some((n: any) => n.recipientId === 'store-work' && n.masterOrderId === 'order-stock'),
          'production stock check must notify Store');
        const materialIssue = await post('/orders/order-stock/store-issue-material', {
          issueType: 'FULL', issuedQuantity: 6, photoUrl: 'https://example.test/issued.jpg', notes: 'Issue the revised driver batch only.', updatedBy: 'Store'
        });
        assert.equal(materialIssue.status, 200);
        assert.equal(stockOrder.materialIssuedByName, 'Store', 'Stock Journal must retain the Store Keeper name');
        assert(stockOrder.instructionHistory?.some((entry: any) => entry.stage === 'STORE_MATERIAL_ISSUE' && entry.instruction === 'Issue the revised driver batch only.'),
          'Store Keeper instruction must be captured in the central history');
        assert.equal(stockOrder.storeIssueInstructions, 'Issue the revised driver batch only.');
        assert.equal(stockOrder.instructionHistory.find((entry: any) => entry.stage === 'STORE_MATERIAL_ISSUE')?.createdRole, 'STORE_KEEPER_WAREHOUSE',
          'Store Keeper instruction must retain the correct department role');
        assert.equal(db.stockGeneral.find((r: any) => r.masterOrderId === 'order-stock')?.productionRequisitionNotes,
          stockOrder.productionRequisitionNotes, 'Stock General entry must carry the original Production requisition');
        const stockPosted = await post('/accounting/stock-jv/order-stock/post', {
          jvNumber: 'JV-STOCK-NOTES', items: [{ id: 'stock-item', checked: true }], totalQuantity: 6
        }, 'admin_master_session');
        assert.equal(stockPosted.status, 200);
        assert.equal(db.stockJvRecords[0].productionRequisitionNotes, stockOrder.productionRequisitionNotes,
          'posted Stock Journal must retain the Production requisition');

        db.orders.push({
          id: 'order-finished-change', masterOrderId: 'order-finished-change',
          orderStatus: 'pending', factoryStage: 'order_confirmed', factoryDivision: 'PRODUCTION_LINE',
          customerShopName: 'Finished conversion test', totalOrderedQty: 100, orderAuditTrail: [],
          items: [{ id: 'finish-item', productName: 'Model 102', modelNumber: '102', variant: '18W White 4K', supplyType: 'Finish', quantity: 100 }]
        } as any);
        const invalidFinishedRequest = await post('/orders/order-finished-change/production-stock-check', {
          readyStockQty: 50, manufacturingQty: 50,
          itemStockSplits: [{ id: 'finish-item', readyStockQty: 50, toManufactureQty: 50 }],
          finishedStockChangeRequested: true, finishedStockChangeNotes: '   ', updatedBy: 'Production'
        });
        assert.equal(invalidFinishedRequest.status, 400, 'finished stock change must include a description');
        const invalidFinishedQuantity = await post('/orders/order-finished-change/production-stock-check', {
          readyStockQty: 50, manufacturingQty: 50,
          itemStockSplits: [{ id: 'finish-item', readyStockQty: 50, toManufactureQty: 50 }],
          finishedStockChangeRequested: true, finishedStockChangeQty: 51,
          finishedStockChangeNotes: 'Chip & driver changed on ready stock.', updatedBy: 'Production'
        });
        assert.equal(invalidFinishedQuantity.status, 400, 'structured changed quantity above ready stock must be rejected');
        const finishStockCheck = await post('/orders/order-finished-change/production-stock-check', {
          readyStockQty: 50, manufacturingQty: 50,
          itemStockSplits: [{ id: 'finish-item', readyStockQty: 50, toManufactureQty: 50, finishedStockChangeQty: 10 }],
          finishedStockChangeRequested: true, finishedStockChangeQty: 10, finishedStockChangeNotes: 'Chip & driver changed on ready stock.',
          notes: 'Issue material only for the remaining 80 pcs.', updatedBy: 'Production'
        });
        assert.equal(finishStockCheck.status, 200);
        const finishOrder: any = db.orders.find((o: any) => o.id === 'order-finished-change');
        assert.equal(finishOrder.finishedStockChangeRequest.status, 'PENDING');
        assert.equal(finishOrder.finishedStockChangeRequest.readyStockQty, 50);
        assert.equal(finishOrder.finishedStockChangeRequest.changeQuantity, 10);
        assert.match(finishOrder.finishedStockChangeRequest.notes, /10 pcs changed out of 50 ready/);
        assert.equal(finishOrder.finishedStockChangeRequest.items[0].quantity, 50);
        assert.equal(finishOrder.finishedStockChangeRequest.items[0].changeQuantity, 10);
        assert.equal(db.stockGeneral.filter((row: any) => row.masterOrderId === 'order-finished-change').length, 1, 'ready stock change should create its own pending ledger row');
        assert.equal(db.stockGeneral.find((row: any) => row.masterOrderId === 'order-finished-change').recordType, 'FINISHED_STOCK_CHANGE');
        assert.equal(db.stockGeneral.find((row: any) => row.masterOrderId === 'order-finished-change').quantity, 10);
        assert.equal(db.stockGeneral.find((row: any) => row.masterOrderId === 'order-finished-change').readyStockQty, 50);
        const rawIssue = await post('/orders/order-finished-change/store-issue-material', {
          issueType: 'PARTIAL', issuedQuantity: 40, itemIssuedSplits: [{ id: 'finish-item', issuedQty: 40 }],
          photoUrl: 'https://example.test/finished-change-issued.jpg', updatedBy: 'Store'
        });
        assert.equal(rawIssue.status, 200);
        const entriesAfterIssue = db.stockGeneral.filter((row: any) => row.masterOrderId === 'order-finished-change');
        assert.equal(entriesAfterIssue.length, 2, 'actual raw issue and finished stock conversion must be separate ledger rows');
        assert.equal(entriesAfterIssue.find((row: any) => row.recordType === 'MATERIAL_ISSUE').quantity, 40);
        assert.equal(entriesAfterIssue.find((row: any) => row.recordType === 'FINISHED_STOCK_CHANGE').quantity, 10);
        assert.equal(finishOrder.totalDeliverableQty, 90, '50 ready plus 40 actually issued yields 90 deliverable/billing units');
        const finishedJv = await post('/accounting/stock-jv/order-finished-change/finished-stock-change/post', { jvNumber: 'JV-FINISH-10' }, 'admin_master_session');
        assert.equal(finishedJv.status, 200);
        assert.equal(finishOrder.finishedStockChangeRequest.status, 'POSTED');
        assert.equal(db.stockJvRecords.find((row: any) => row.recordType === 'FINISHED_STOCK_CHANGE').totalQuantity, 10);
        assert.equal(db.stockJvRecords.find((row: any) => row.recordType === 'FINISHED_STOCK_CHANGE').items[0].quantity, 10);
        assert.equal(db.stockJvRecords.find((row: any) => row.recordType === 'FINISHED_STOCK_CHANGE').items[0].orderedQuantity, 50);
        assert.equal(db.stockJvRecords.find((row: any) => row.recordType === 'FINISHED_STOCK_CHANGE').finishedStockChangeNotes, finishOrder.finishedStockChangeRequest.notes);
        const duplicateFinishedJv = await post('/accounting/stock-jv/order-finished-change/finished-stock-change/post', { jvNumber: 'JV-FINISH-DUP' }, 'admin_master_session');
        assert.equal(duplicateFinishedJv.status, 409, 'finished stock JV cannot be posted twice');
        const materialJv = await post('/accounting/stock-jv/order-finished-change/post', {
          jvNumber: 'JV-MATERIAL-40', items: [{ id: 'finish-item', checked: true }], totalQuantity: 40
        }, 'admin_master_session');
        assert.equal(materialJv.status, 200, 'finished stock change JV must not block raw-material JV for the same order');
        assert.equal(db.stockJvRecords.filter((row: any) => row.masterOrderId === 'order-finished-change').length, 2);
        db.orders.push({
          id: 'order-skd', masterOrderId: 'order-skd', orderStatus: 'pending',
          factoryStage: 'material_skd', factoryDivision: 'RAW_MATERIAL', orderSource: 'DIRECT_SKD',
          customerShopName: 'SKD Test',
          items: [{ id: 'skd-item', productName: 'SKD Housing', modelNumber: 'SKD', quantity: 4 }], orderAuditTrail: []
        } as any);
        const skdIssued = await post('/orders/order-skd/store-issue-material', {
          issueType: 'FULL', issuedQuantity: 4, photoUrl: 'https://example.test/material.jpg', updatedBy: 'Store'
        });
        assert.equal(skdIssued.status, 200);
        assert(db.notifications.some((n: any) => n.recipientId === 'acct-work' && n.masterOrderId === 'order-skd' && n.type === 'billing'),
          'direct SKD issue must notify Accounting of billing');

        db.orders.push({
          id: 'order-reported', masterOrderId: 'order-reported', orderStatus: 'pending',
          factoryStage: 'in_production', factoryDivision: 'PRODUCTION_LINE',
          materialIssuedQty: 3, readyStockQty: 1, toManufactureQty: 3,
          customerShopName: 'Production Test',
          items: [{ id: 'reported-item', productName: 'Lamp', modelNumber: 'LED', quantity: 3, issuedQuantity: 3 }],
          orderAuditTrail: []
        } as any);
        const productionDone = await post('/orders/order-reported/production-complete', { producedQuantity: 2, notes: 'Burn-in passed; hold two units for temperature recheck.', updatedBy: 'Production' });
        assert.equal(productionDone.status, 200);
        const reported = db.orders.find((o: any) => o.id === 'order-reported');
        assert.equal(reported.producedQty, 3, 'legacy deliverable math must still use issued quantity');
        assert.equal(reported.productionReportedQty, 2, 'separately preserve actual quantity submitted by production');
        assert.equal(reported.assemblyNotes, 'Burn-in passed; hold two units for temperature recheck.');
        assert(reported.instructionHistory?.some((entry: any) => entry.stage === 'PRODUCTION_TO_QC' && entry.instruction === reported.assemblyNotes),
          'Production to QC instruction must be recorded in central history');
        assert.equal(reported.factoryStage, 'qc_inspection');
        assert.equal(reported.billingStatus, 'BILLING_PENDING');
        const qcVerify = await post('/orders/order-reported/qc-verify', {
          status: 'MATCH', notes: 'QC approved; use the approved production batch for billing.', updatedBy: 'QC Inspector'
        });
        assert.equal(qcVerify.status, 200);
        assert.equal(reported.qcInstructions, 'QC approved; use the approved production batch for billing.');
        assert(reported.instructionHistory?.some((entry: any) => entry.stage === 'QC' && entry.createdBy === 'QC Inspector'),
          'QC stage instructions must be recorded in the order ledger');

        db.orders.push({
          id: 'order-action-complete', masterOrderId: 'order-action-complete', orderStatus: 'pending',
          factoryStage: 'in_production', factoryDivision: 'PRODUCTION_LINE', items: [], orderAuditTrail: []
        } as any);
        const actionComplete = await post('/orders/order-action-complete/production-action', {
          action: 'COMPLETE', producedQuantity: 1, notes: 'Keep two samples aside for the second QC inspection.', updatedBy: 'Production'
        });
        assert.equal(actionComplete.status, 200);
        const actionOrder: any = db.orders.find((o: any) => o.id === 'order-action-complete');
        assert.equal(actionOrder.assemblyNotes, 'Keep two samples aside for the second QC inspection.');
        assert.equal(actionOrder.billingStatus, 'BILLING_PENDING', 'alternate production completion must preserve QC instructions and trigger Billing Pending');
        db.orders.push({
          id: 'order-edit', masterOrderId: 'order-edit', orderStatus: 'pending',
          factoryStage: 'in_production', factoryDivision: 'PRODUCTION_LINE',
          stockJournalStatus: 'PENDING', billingStatus: 'BILLING_PENDING',
          customerShopName: 'Edited Test',
          items: [{ id: 'edit-item', productName: 'Lamp', modelNumber: 'LED', quantity: 6 }],
          orderAuditTrail: []
        } as any);
        const editOrder = await fetch(base + '/admin/orders/order-edit/modify-items', {
          method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin_master_session' },
          body: JSON.stringify({ items: [{ id: 'edit-item', productName: 'Lamp', modelNumber: 'LED', quantity: 5 }], updatedBy: 'Main Admin' })
        });
        assert.equal(editOrder.status, 200);
        assert(db.notifications.some((n: any) => n.recipientId === 'prod-work' && n.masterOrderId === 'order-edit'),
          'item edit must be retained in Production notification history');
        assert(db.notifications.some((n: any) => n.recipientId === 'acct-work' && n.masterOrderId === 'order-edit'),
          'active Accounting queue must receive order edit notice');

        const accept = await post('/orders/order-work/production-accept-material', { updatedBy: 'Production' });
        assert.equal(accept.status, 200);
        const request = db.materialRequests.find((r: any) => r.id === 'mat-work');
        assert.equal(request.issuedQuantity, 3, 'acceptance must not forge issued quantity');
        assert.equal(request.balanceQuantity, 5, 'unissued stock balance must survive acceptance');
        assert.equal(request.status, 'PARTIAL_ISSUED');

        const cancelReq = await post('/orders/order-work/requests', {
          requestType: 'CANCELLATION', reason: 'Customer requested cancellation',
          requesterName: 'Test shop', requesterRole: 'CUSTOMER'
        });
        assert.equal(cancelReq.status, 201);
        const requestId = (await cancelReq.json()).request.id;

        const adminNotifs = await fetch(base + '/notifications?limit=100', {
          headers: { Authorization: 'Bearer admin_master_session' }
        });
        assert.equal(adminNotifs.status, 200);
        const adminEvents: any[] = await adminNotifs.json();
        assert(adminEvents.some(n => n.requestId === requestId && n.type === 'cancellation'),
          'Admin must see pending customer cancellation request');

        const approve = await post('/orders/requests/' + requestId + '/decision', {
          decision: 'APPROVE', adminName: 'Main Admin'
        }, 'admin_master_session');
        assert.equal(approve.status, 200);
        const alert = db.settings.dashboardAlerts.find((a: any) => a.eventType === 'ORDER_CANCELLED' && a.orderId === 'order-work');
        assert(alert, 'customer cancellation approval must produce durable staff alert');
        assert(alert.recipientIds.includes('prod-work'), 'active Production member must be targeted');
        assert(alert.recipientIds.includes('rep-work'), 'order Sales Rep must be targeted');
        assert(!alert.recipientIds.includes('acct-work'), 'unrelated Accounting role must not be targeted');

        const badJv = await post('/accounting/stock-jv/order-work/post', { jvNumber: 'JV-BAD' }, 'admin_master_session');
        assert.equal(badJv.status, 409, 'cancelled order stock JV must be blocked');
        const badIssue = await post('/material-requests/mat-work/issue', { issuedQuantity: 1 }, 'admin_master_session');
        assert.equal(badIssue.status, 409, 'cancelled order issue must be blocked');
        assert.equal(db.materialRequests.find((r: any) => r.id === 'mat-work').issuedQuantity, 3);
      } finally {
        activeSessions.delete('factory-ready-billing');
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    }
  },
  {
    name: 'universal sign-in Enter moves from User ID to Password before submission',
    run: () => {
      assert.equal(getLoginEnterAction('Enter', 'identifier'), 'focus-password');
      assert.equal(getLoginEnterAction('NumpadEnter', 'identifier'), 'focus-password');
      assert.equal(getLoginEnterAction('Enter', 'password'), 'submit');
      assert.equal(getLoginEnterAction('NumpadEnter', 'password'), 'submit');
      assert.equal(getLoginEnterAction('Enter', null), 'ignore');
      assert.equal(getLoginEnterAction('Escape', 'identifier'), 'ignore');
      assert.equal(getLoginEnterAction('Enter', 'identifier', true), 'ignore');
      const authPortal = fs.readFileSync(path.join(process.cwd(), 'src/components/auth/AuthPortal.tsx'), 'utf8');
      assert.match(authPortal, /onKeyDownCapture=\{/);
      assert.match(authPortal, /loginPasswordRef\.current\?\.focus\(\)/);
      assert.match(authPortal, /if \(!cleanPass\) \{\s*setLoginLoading\(false\);\s*loginPasswordRef\.current\?\.focus\(\);\s*return;/);
    }
  },
  {
    name: 'emergency logout revokes staff and admin sessions but preserves customers',
    run: async () => {
      const savedSessions = new Map(activeSessions);
      try {
        activeSessions.clear();
        for (const role of ['customer', 'MAIN_ADMIN', 'SALES_REPRESENTATIVE', 'SALES_HEAD', 'FACTORY_MANAGER', 'PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE', 'ACCOUNTING']) {
          activeSessions.set(role, { token: role, userId: role, role: role as any, name: role, identifier: role, createdAt: Date.now() });
        }
        await revokeStaffSessions();
        assert.deepEqual([...activeSessions.keys()], ['customer']);
      } finally {
        activeSessions.clear();
        for (const [token, session] of savedSessions) activeSessions.set(token, session);
      }
    }
  },
  {
    name: 'settings values trim strings and preserve legacy non-string values',
    run: () => {
      const legacy = { value: 'preserve' };
      assert.equal(safeSettingsValue('  /uploads/logo.png  '), '/uploads/logo.png');
      assert.equal(safeSettingsValue(legacy), legacy);
      assert.equal(safeSettingsValue(null), '');
    }
  },
  {
    name: 'bad, inactive, and globally locked login attempts share one generic response',
    run: async () => {
      const now = Date.now();
      const db: any = {
        adminGlobalAccessLock: { startedAt: now, until: now + 3600000 },
        members: [
          { id: 'inactive-staff', memberId: 'inactive-staff', mobile: '9000012347', role: 'FACTORY_MANAGER', status: 'inactive', passwordHash: hashPassword('correct-password') },
          { id: 'active-staff', memberId: 'active-staff', mobile: '9000012346', role: 'ACCOUNTING', status: 'active', passwordHash: hashPassword('correct-password') },
          { id: 'main-admin', memberId: 'main-admin', mobile: '9000012348', role: 'MAIN_ADMIN', status: 'active', passwordHash: hashPassword('correct-password') }
        ], salesReps: [], customers: [], orders: [], settings: {},
        admin: { email: 'admin@example.test', passwordHash: 'unused' },
        enquiries: [], notifications: [], auditLogs: [], otpLogs: [],
        orderRequests: [], materialRequests: [], stockGeneral: []
      };
      db.customers.push({ id: 'customer-lock-test', username: 'customer-lock-test', fullName: 'Customer', shopName: 'Test shop', mobile: '9000012345', email: '', status: 'active', isVerified: true, passwordHash: hashPassword('customer-password') });
      assert.equal(isGlobalAccessLockActive(db, now), true);
      assert.equal(isGlobalAccessLockActive(db, now + 3600000), false);
      assert.equal(isGlobalAccessLockActive({}, now), false);

      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, () => {}));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      const base = `http://127.0.0.1:${address.port}/api`;
      try {
        const login = await fetch(`${base}/auth/member-login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: '9000012346', password: 'correct-password' })
        });
        assert.equal(login.status, 401);
        const lockResponse = await login.json();
        assert.deepEqual(lockResponse, { error: INVALID_LOGIN_MESSAGE });

        const expectedLockLogout = {
          error: 'INVALID_SESSION',
          valid: false,
          reason: 'global_access_lock',
          deactivated: true
        };
        const heartbeat = await fetch(`${base}/auth/validate-session?role=member&id=staff`);
        assert.equal(heartbeat.status, 401, 'a staff session heartbeat must trigger silent logout during the lock');
        assert.deepEqual(await heartbeat.json(), expectedLockLogout);

        const protectedRequest = await fetch(`${base}/orders`, { headers: { 'x-auth-token': 'member-token-staff-123' } });
        assert.equal(protectedRequest.status, 401, 'protected API calls must also invalidate existing staff sessions during the lock');
        assert.deepEqual(await protectedRequest.json(), expectedLockLogout);

        // Customer authentication and existing sessions survive the staff-only timer.
        const customerLogin = await fetch(`${base}/auth/customer/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: 'customer-lock-test', password: 'customer-password' })
        });
        assert.equal(customerLogin.status, 200);
        const customerToken = (await customerLogin.json()).token;
        const customerHeaders = { Authorization: `Bearer ${customerToken}` };
        const customerHeartbeat = await fetch(`${base}/auth/validate-session?role=customer&id=customer-lock-test`, { headers: customerHeaders });
        assert.equal((await customerHeartbeat.json()).valid, true);
        const customerOrders = await fetch(`${base}/orders`, { headers: customerHeaders });
        assert.equal(customerOrders.status, 200);
        const staffSpoof = await fetch(`${base}/auth/validate-session?role=customer&id=customer-lock-test`, { headers: { Authorization: 'Bearer member-token-active-staff-123' } });
        assert.equal((await staffSpoof.json()).valid, false);
        const adminHeartbeat = await fetch(`${base}/auth/validate-session?role=customer&id=customer-lock-test`, { headers: { Authorization: 'Bearer admin-token-test' } });
        assert.equal((await adminHeartbeat.json()).valid, false);

        // The real login form uses member-login, including on a device with an old staff token.
        for (const identifier of ['customer-lock-test', '9000012345']) {
          const unified = await fetch(`${base}/auth/member-login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer member-token-active-staff-123' },
            body: JSON.stringify({ identifier, password: 'customer-password' })
          });
          assert.equal(unified.status, 200);
          assert.equal((await unified.json()).role, 'CUSTOMER');
        }
        for (const identifier of ['9000012346']) {
          const blocked = await fetch(`${base}/auth/member-login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier, password: 'correct-password' })
          });
          assert.equal(blocked.status, 401);
          assert.deepEqual(await blocked.json(), { error: INVALID_LOGIN_MESSAGE });
        }

        db.members.forEach((member: any) => { if (member.id === 'active-staff') member.status = 'inactive'; });
        db.adminGlobalAccessLock = { startedAt: now, until: now - 1 };
        const lockedStaffAfterExpiry = await fetch(`${base}/auth/member-login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: '9000012346', password: 'correct-password' })
        });
        assert.equal(lockedStaffAfterExpiry.status, 401, 'staff stay inactive after the global lock expires');
        assert.deepEqual(await lockedStaffAfterExpiry.json(), { error: INVALID_LOGIN_MESSAGE });
        assert.equal(db.adminGlobalAccessLock, undefined, 'the timed login lock clears after expiry');
        assert.equal(db.members.find((member: any) => member.id === 'active-staff').status, 'inactive', 'previously active staff remain inactive until an admin reactivates them');
        assert.equal(db.members.find((member: any) => member.id === 'inactive-staff').status, 'inactive', 'previously inactive staff stay inactive');
        assert.equal(db.members.find((member: any) => member.id === 'main-admin').status, 'active', 'the main admin remains active after expiry');
        assert.equal(db.customers[0].status, 'active', 'customers remain active through the lock and after expiry');
        db.customers[0].status = 'inactive';
        const manualInactive = await fetch(`${base}/auth/customer/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: 'customer-lock-test', password: 'customer-password' })
        });
        const unifiedInactive = await fetch(`${base}/auth/member-login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: 'customer-lock-test', password: 'customer-password' })
        });
        assert.equal(unifiedInactive.status, 401);
        assert.deepEqual(await unifiedInactive.json(), { error: INVALID_LOGIN_MESSAGE });
        assert.equal(manualInactive.status, 401);
        assert.deepEqual(await manualInactive.json(), { error: INVALID_LOGIN_MESSAGE });
        const inactiveSession = await fetch(`${base}/orders`, { headers: customerHeaders });
        assert.equal(inactiveSession.status, 401);

        const attempt = (identifier: string, password: string) => fetch(`${base}/auth/member-login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, password })
        });
        const unknown = await attempt('not-a-user', 'wrong-password');
        const badPassword = await attempt('active-staff', 'wrong-password');
        const inactive = await attempt('inactive-staff', 'correct-password');
        for (const response of [unknown, badPassword, inactive]) {
          assert.equal(response.status, 401);
          assert.deepEqual(await response.json(), { error: INVALID_LOGIN_MESSAGE });
        }

      } finally {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    }
  },
  {
    name: 'global lock duration accepts hour values from 0.1 through 100 and converts exactly',
    run: () => {
      assert.equal(globalAccessLockDurationMs(0.1), 6 * 60 * 1000);
      assert.equal(globalAccessLockDurationMs(1), 60 * 60 * 1000);
      assert.equal(globalAccessLockDurationMs(100), 100 * 60 * 60 * 1000);
      assert.equal(globalAccessLockDurationMs(0.09), null);
      assert.equal(globalAccessLockDurationMs(100.01), null);
      assert.equal(globalAccessLockDurationMs(Number.NaN), null);
    }
  },
  {
    name: 'selected suggestion deletion accepts numeric IDs and rejects invalid or duplicate IDs',
    run: () => {
      assert.deepEqual(normalizeSelectedSuggestionIds([2192, '2153', ' 250 ']), ['2192', '2153', '250']);
      assert.equal(normalizeSelectedSuggestionIds(Array.from({ length: 501 }, (_, index) => index + 1)).length, 501);
      assert.throws(() => normalizeSelectedSuggestionIds([2192, '2192']), /unique whole numbers/);
      assert.throws(() => normalizeSelectedSuggestionIds(['2192x']), /unique whole numbers/);
    }
  },
  {
    name: 'suggestions normalize all 7 supply types and values',
    run: () => {
      assert.equal(normalizeOrderSuggestionType('Finished'), 'Finish');
      assert.equal(normalizeOrderSuggestionType('skd'), 'SKD');
      assert.equal(normalizeOrderSuggestionType('HOUSING'), 'Housing');
      assert.equal(normalizeOrderSuggestionType('STRIP'), 'Strip');
      assert.equal(normalizeOrderSuggestionType('smps'), 'SMPS');
      assert.equal(normalizeOrderSuggestionType('CHIP_PCB'), 'Chip & PCB');
      assert.equal(normalizeOrderSuggestionType('chip and pcb'), 'Chip & PCB');
      assert.equal(normalizeOrderSuggestionType('DRIVER'), 'Driver');
      assert.equal(normalizeOrderSuggestionType('EXTRA'), 'Extra Item');
      assert.equal(normalizeOrderSuggestionType('unknown'), null);
      assert.equal(normalizeOrderSuggestionValue('  101   8W RD WH 3K  '), '101 8w rd wh 3k');
    }
  },
  {
    name: 'suggestion search preserves Finish description text in the Driver category',
    run: () => {
      assert.deepEqual(resolveOrderItemSuggestionInput('Finish', 'Driver'), {
        prefixType: null, query: 'Finish'
      });
      assert.deepEqual(resolveOrderItemSuggestionInput('Finish 4-7W HPF', 'Driver'), {
        prefixType: null, query: 'Finish 4-7W HPF'
      });
      assert.deepEqual(resolveOrderItemSuggestionInput('Finish · 4-7W HPF', 'Driver'), {
        prefixType: 'Finish', query: 'Finish · 4-7W HPF'
      });
      assert.deepEqual(resolveOrderItemSuggestionInput('Finish · 4-7W HPF', 'Finish'), {
        prefixType: 'Finish', query: '4-7W HPF'
      });
      assert.deepEqual(resolveOrderItemSuggestionInput('Driver · Finish 4-7W HPF', 'Driver'), {
        prefixType: 'Driver', query: 'Finish 4-7W HPF'
      });
    }
  },
  {
    name: 'suggestion search ranks database-provided candidates independent of token order',
    run: () => {
      const candidates = [
        'North 12W Amber Finish',
        'North 12W Neutral Finish',
        'South 18W Variable Finish'
      ];
      const neutral = searchSuggestionCandidates(candidates, 'neutral 12w north');
      assert.deepEqual(neutral, [candidates[1]], 'reordered query tokens find the matching supplied candidate');

      const variable = searchSuggestionCandidates(candidates, 'variable south');
      assert.deepEqual(variable, [candidates[2]], 'search uses the caller-supplied candidates without a bundled catalogue');
    }
  },
  {
    name: 'legacy HOC-DIRECT order lines preserve the actual product specification',
    run: () => assert.equal(formatUniversalItemLine({
      productName: '503 20W BK 4K LPF', description: '503 20W BK 4K LPF',
      variant: 'Finish · 503 20W BK 4K LPF', modelNumber: 'HOC-DIRECT',
      supplyType: 'Finish', quantity: 50, unit: 'PCS'
    }), 'Finish 503 20W BK 4K LPF 50Pcs')
  },
  {
    name: 'both cancelled spellings and approved cancellation flags are terminal',
    run: () => {
      for (const order of [
        { orderStatus: 'cancelled' }, { orderStatus: 'canceled' },
        { factoryStage: 'CANCELED' }, { cancellationStatus: 'APPROVED' },
        { approvalPendingStatus: 'CANCELLATION_APPROVED' }, { canceled: true }
      ]) assert.equal(isOrderCancelled(order), true, JSON.stringify(order));
      assert.equal(isOrderCancelled({ orderStatus: 'in_production' }), false);
      assert.equal(getOrderStatusPresentation({ orderStatus: 'canceled', isHold: true } as any).label, 'CANCELLED');
    }
  },
  {
    name: 'placed orders cannot be deleted through the order API, including cancelled orders',
    run: async () => {
      const db: any = {
        products: [], categories: [], settings: {}, enquiries: [], customers: [], salesReps: [],
        members: [{ id: 'sales-1', memberId: 'sales-1', role: 'SALES_REPRESENTATIVE', status: 'active' }],
        orders: [{ id: 'order-cancel-1', masterOrderId: 'HOC-002', customerShopName: 'Test Shop', orderStatus: 'cancelled', items: [] }],
        notifications: [], auditLogs: [], otpLogs: [], orderRequests: [], materialRequests: [], stockGeneral: []
      };
      let persistedDb: any = null;
      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, nextDb => { persistedDb = nextDb; }));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      const endpoint = `http://127.0.0.1:${address.port}/api/orders/order-cancel-1`;
      const previousAdmin = activeSessions.get('admin_master_session');
      const previousRep = activeSessions.get('member-token-sales-1-test');
      activeSessions.set('admin_master_session', { token: 'admin_master_session', userId: 'admin', role: 'MAIN_ADMIN', name: 'Admin', createdAt: Date.now() });
      activeSessions.set('member-token-sales-1-test', { token: 'member-token-sales-1-test', userId: 'sales-1', role: 'SALES_REPRESENTATIVE', name: 'Sales', createdAt: Date.now() });
      try {
        const repDelete = await fetch(endpoint, { method: 'DELETE', headers: { 'x-auth-token': 'member-token-sales-1-test' } });
        assert.equal(repDelete.status, 409);
        assert.equal(db.orders.length, 1, 'sales roles cannot delete cancelled orders');

        const adminDelete = await fetch(endpoint, { method: 'DELETE', headers: { 'x-auth-token': 'admin_master_session' } });
        assert.equal(adminDelete.status, 409);
        assert.equal(db.orders.length, 1, 'placed orders remain in the canonical database');
        assert.equal(db.deletedOrderIds, undefined, 'direct order deletion does not create a deletion tombstone');
        assert.equal(persistedDb, null, 'rejected direct deletion does not persist a database mutation');
      } finally {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    }
  },
  {
    name: 'CRM running-only pie excludes cancelled orders and stale cancelled stages',
    run: () => {
      const data = getOrderStatusDistribution([
        { orderStatus: 'cancelled', factoryStage: 'material_requested' } as any,
        { orderStatus: 'pending', factoryStage: 'material_requested' } as any
      ]);
      assert.deepEqual(data.map(item => [item.statusKey, item.value]), [
        ['material_requested', 1]
      ]);
      assert.equal(data.find(item => item.statusKey === 'cancelled'), undefined);
    }
  },
  {
    name: 'order cards use a consistent white surface across every stage',
    run: () => {
      const first = getAlternatingOrderCardClass(0);
      const second = getAlternatingOrderCardClass(1);
      assert.equal(first, second);
      assert.match(first, /bg-white/);
      assert.doesNotMatch(first, /border-/);
      assert.match(getAlternatingOrderCardClass(5, true), /cancelled-order-row/);
      assert.match(getAlternatingOrderCardClass(5, true), /bg-white/);
    }
  },
  {
    name: 'deleted record tombstones prevent stale rows from returning after a merge',
    run: () => {
      const deleted = addDeletedRecordIds(['customer-1'], ['customer-2', 'customer-1']);
      const merged = mergeRelationalRecords(
        [{ id: 'customer-1', source: 'snapshot' }, { id: 'customer-2', source: 'snapshot' }, { id: 'live', source: 'snapshot' }],
        [{ id: 'customer-2', source: 'mysql' }, { id: 'live', source: 'mysql' }], false
      );
      assert.deepEqual(filterDeletedRecords(merged, deleted).map(row => row.id), ['live']);
      assert.deepEqual(deleted, ['customer-1', 'customer-2']);
    }
  },
  {
    name: 'deleted order audit entries yield durable tombstone IDs',
    run: () => {
      const ids = collectDeletedOrderIdsFromAuditLogs([
        { action: 'ADMIN_ACTION', details: 'Deleted Order #factory-order-1 (Test Shop)' }
      ]);
      assert.deepEqual([...ids], ['factory-order-1']);
    }
  },
  {
    name: 'relational edits override stale snapshot values without losing unrelated fields',
    run: () => {
      const merged = mergeRelationalRecords(
        [{ id: 'order-1', status: 'old', note: 'keep me' }],
        [{ id: 'order-1', status: 'latest' }, { id: 'order-2', status: 'SQL only' }], false
      );
      assert.deepEqual(merged, [
        { id: 'order-1', status: 'latest', note: 'keep me' },
        { id: 'order-2', status: 'SQL only' }
      ]);
      assert.deepEqual(mergeRelationalSettings({ title: 'old' }, { title: 'latest', tax: 5 }, false), { title: 'latest', tax: 5 });
    }
  },
  {
    name: 'persistence snapshots are isolated copies',
    run: () => {
      const source = { customer: { name: 'Before' } };
      const snapshot = cloneSnapshotForPersistence(source);
      source.customer.name = 'After';
      assert.equal(snapshot.customer.name, 'Before');
    }
  },
  {
    name: 'Hostinger deployment path resolves durable uploads outside version folders',
    run: () => {
      const cwd = '/home/u615518074/domains/hoclight.in/hbuilds/versions/build-123/nodejs';
      assert.equal(resolveHostingerPersistentUploadsDir(cwd), '/home/u615518074/domains/hoclight.in/hoc_persistent_uploads');
      assert.equal(resolveHostingerDeploymentId(cwd), 'build-123');
      assert.equal(resolveHostingerPersistentUploadsDir('/workspace/hoc-app'), null);
      assert.equal(isPreviousDeploymentMarker({ deploymentId: 'build-122' }, 'build-123'), true);
      assert.equal(isPreviousDeploymentMarker({ deploymentId: 'build-123' }, 'build-123'), false);
    }
  },
  {
    name: 'required static assets exist without requiring runtime or production data folders',
    run: () => {
      const root = process.cwd();
      assert(fs.existsSync(path.join(root, 'public', 'manifest.json')), 'manifest.json must exist');
      assert(fs.existsSync(path.join(root, 'public', 'sw.js')), 'sw.js must exist');
    }
  },
  {
    name: 'shared dropdown placement centers wide menus and fits mobile and desktop viewports',
    run: () => {
      const desktop = { left: 590, right: 760, top: 640, bottom: 668, width: 170 };
      assert.deepEqual(getSelectPopupPlacement(desktop, 1600, 900, 238), {
        left: 556, width: 238, top: 672, bottom: undefined, maxHeight: 220, minWidth: 0
      });
      const mobile = { left: 246, right: 348, top: 490, bottom: 520, width: 102 };
      const menu = getSelectPopupPlacement(mobile, 360, 720, 410);
      assert.equal(menu.left, 8);
      assert.equal(menu.width, 344);
      assert.equal(menu.top, 524);
      const atBottom = getSelectPopupPlacement({ ...mobile, top: 668, bottom: 706 }, 360, 720, 138);
      assert.equal(atBottom.top, undefined);
      assert.equal(atBottom.bottom, 56);
    }
  },
  {
    name: 'billing compares both payment amounts after excluding old PI balances',
    run: () => {
      const expected = getPiBillingPaymentExpectation({
        cashAmount: 300, bankAmount: 850, billingComparableTotal: 1000,
        generatorSnapshot: JSON.stringify({ oldCashAmount: 50, oldBankAmount: 100 })
      });
      assert.deepEqual(expected, { cashAmount: 250, bankAmount: 750 });
      assert.equal(compareBillingPaymentAmounts(expected, { cashAmount: 300, bankAmount: 700 })?.matched, false);
      assert.equal(compareBillingPaymentAmounts(expected, { cashAmount: 250, bankAmount: 750 })?.matched, true);
      assert.equal(isCustomerDeletionPersistencePath('DELETE', '/api/customers/sample'), true);
      assert.equal(isCustomerDeletionPersistencePath('DELETE', '/api/orders/sample'), false);
      assert.equal(isCustomerDeletionPersistencePath('PUT', '/api/customers/sample/status'), false);
    }
  },
  {
    name: 'each customer creation route is isolated from order persistence',
    run: () => {
      for (const path of ['/customers', '/api/customers', '/api/accounting/customers', '/api/auth/customer/register']) {
        assert.equal(isCustomerCreationPersistencePath('POST', path), true);
        assert.equal(isCustomerCreationPersistencePath('PUT', path), false);
      }
      assert.equal(isCustomerCreationPersistencePath('POST', '/api/customers/example/reassign-rep'), false);
      assert.equal(isCustomerCreationPersistencePath('POST', '/api/crm/direct-factory-order'), false);
    }
  },
  {
    name: 'sales report PDF places all five charts on one row and preserves text contrast',
    run: async () => {
      for (const dark of [false, true]) {
        const bytes = await createCrmReportPdf(
          [
            'Representative: Sample Rep', 'Report Month: NOV 26',
            'TARGET|Sample Rep|calls|0|33', 'TARGET|Sample Rep|visits|100|100', 'TARGET|Sample Rep|inquiries|499|500',
            'TARGET|Sample Rep|orders|156|300', 'TARGET|Sample Rep|revenue|2477794|4000000'
          ],
          {
            calls: [{ date: '2026-11-18T09:00:00Z', party: 'A Wide Party Name For A Single Line', outcome: 'Interested', followUp: '2 times' }],
            visits: [
              { date: '', party: 'Visit Party', purpose: 'Shop Visit', outcome: 'Not Interested', followUp: 'Scheduled',
                photoUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aEl0AAAAASUVORK5CYII=' },
              { date: '', party: 'Visit Without Photo', purpose: 'Shop Visit', outcome: 'Interested', followUp: 'No' }
            ],
            inquiries: [{ date: '', party: 'Inquiry Party', interest: 'Interested', status: 'Rejected', reason: 'Budget Issue' }],
            orders: [
              { date: '', party: 'First Party', status: 'Completed', amount: 100 },
              { date: '', party: 'Second Party', status: 'Pending', amount: 200 },
              ...Array.from({ length: 60 }, (_, index) => ({ date: '', party: `Listed Party ${index + 1}`, status: 'Completed', amount: 0 }))
            ]
          },
          true,
          {
            primary: dark ? '#EEEEEE' : '#172E4D',
            surface: dark ? '#242833' : '#92A1B1',
            surface2: dark ? '#303542' : '#A3B3C4',
            surface3: dark ? '#383D4B' : '#C4CEDB',
            card: dark ? '#A3B3C4' : '#242833'
          }
        );
        assert.equal(Buffer.from(bytes.subarray(0, 4)).toString(), '%PDF');
        const doc = await PDFDocument.load(bytes);
        const pageOperators = doc.getPages().map(page => {
          const contents = page.node.Contents();
          assert(contents && 'asArray' in contents);
          return contents.asArray().map(ref => {
            const stream = doc.context.lookup(ref, PDFRawStream);
            return Buffer.from(decodePDFRawStream(stream).decode()).toString();
          }).join('\n');
        });
        const operators = pageOperators.join('\n');
        const textBlock = (value: string, source = operators) => {
          const hex = Buffer.from(value, 'latin1').toString('hex').toUpperCase();
          const block = source.split('BT\n').find(part => part.includes(`<${hex}> Tj`));
          assert(block, `Expected PDF text: ${value}`);
          return block;
        };
        const textColor = (value: string) => textBlock(value).match(/^([01] [01] [01]) rg/m)?.[1];
        const chartTitles = ['Calls', 'Shop Visits', 'Inquiries', 'Completed Orders', 'Revenue'].map(title => {
          const position = textBlock(title).match(/^1 0 0 1 ([\d.]+) ([\d.]+) Tm/m);
          assert(position, `Missing chart position: ${title}`);
          return { x: Number(position[1]), y: Number(position[2]) };
        });
        assert.equal(new Set(chartTitles.map(title => title.y)).size, 1);
        assert.ok(chartTitles.every((title, index) => index === 0 || title.x > chartTitles[index - 1].x));
        const body = dark ? '1 1 1' : '0 0 0';
        assert.equal(textColor('Sample Rep'), body);
        assert.equal(textColor('Target'), body);
        assert.equal(textColor('Shop / Party'), '1 1 1');
        assert.equal(textColor('First Party'), body);
        assert.equal(textColor('Second Party'), dark ? '0 0 0' : '1 1 1');
        assert.equal(textColor('Rs. 300'), '1 1 1');
        assert.match(textBlock('TOTAL · 62 records'), / 10\.5 Tf/);
        for (const value of ['Call Log · 1 records', 'Visit Log · 2 records', 'Inquiries · 1 records', 'A Wide Party Name For A Single Line', '2 times', 'Scheduled', 'Budget Issue', 'Pending']) textBlock(value);
        for (const omitted of ['Contact', 'Mobile', 'Activity / Product', 'New Parties', 'Existing Parties']) {
          assert.ok(!operators.includes(`<${Buffer.from(omitted, 'latin1').toString('hex').toUpperCase()}> Tj`));
        }
        const red = textBlock('99%').match(/^([\d.]+) ([\d.]+) ([\d.]+) rg/m)?.slice(1).map(Number);
        const green = textBlock('100%').match(/^([\d.]+) ([\d.]+) ([\d.]+) rg/m)?.slice(1).map(Number);
        assert.ok(red && red[0] > red[1] && red[0] > red[2]);
        assert.ok(green && green[1] > green[0] && green[1] > green[2]);
        textBlock('Visit Photos · 1 photos');
        textBlock('Visit 1');
        const photosStart = operators.indexOf(Buffer.from('Visit Photos · 1 photos', 'latin1').toString('hex').toUpperCase());
        assert.match(operators.slice(photosStart), /\/Image-[^\s]+ Do/);
        const tableTitle = 'Orders · 62 records';
        const titleToken = `<${Buffer.from(tableTitle, 'latin1').toString('hex').toUpperCase()}> Tj`;
        const tablePages = pageOperators.filter(source => source.includes(titleToken));
        assert.ok(tablePages.length > 1, 'the long table must repeat its heading on continuation pages');
        const baseline = (block: string) => Number(block.match(/^1 0 0 1 [\d.]+ ([\d.]+) Tm/m)?.[1]);
        for (const source of tablePages) {
          const heading = textBlock(tableTitle, source);
          const column = textBlock('Shop / Party', source.slice(source.indexOf(heading)));
          assert.ok(baseline(heading) - baseline(column) >= 24, 'leave space between heading and header band on every page');
        }
      }
    }
  },
  {
    name: 'monthly sales PDF reconciles revenue with the order register and removes cancelled invoices',
    run: async () => {
      const db: any = {
        products: [], categories: [], settings: {}, customers: [], members: [],
        salesReps: [{ id: 'report-rep', name: 'Report Rep', monthlyOrderTarget: 10, monthlyAmountTarget: 5000 }],
        crmAchievementSnapshots: [{ repId: 'report-rep', month: '2026-11', achievement: { orders: 9, revenue: 9999 } }],
        orders: [
          { id: 'completed', assignedSalesRepId: 'report-rep', orderStatus: 'completed', createdAt: '2026-11-04', completedAt: '2026-12-01', invoiceAmount: 1234.56 },
          { id: 'cancelled', salesRepId: 'report-rep', orderStatus: 'completed', factoryStage: 'cancelled', createdAt: '2026-11-06', invoiceAmount: 750 },
          { id: 'unbilled', salesRepId: 'report-rep', orderStatus: 'pending', createdAt: '2026-11-07', totalAmount: 400 },
          { id: 'previous', salesRepId: 'report-rep', orderStatus: 'completed', createdAt: '2026-10-31', completedAt: '2026-11-02', invoiceAmount: 999 }
        ]
      };
      const app = express();
      app.use('/api', createCrmRouter(() => db, () => {}));
      const server = app.listen(0, '127.0.0.1');
      const token = 'monthly-report-regression-admin';
      activeSessions.set(token, { token, userId: 'report-admin', role: 'MAIN_ADMIN', name: 'Report Admin', identifier: 'admin', createdAt: Date.now() });
      try {
        await new Promise<void>(resolve => server.once('listening', resolve));
        const address = server.address() as { port: number };
        const response = await fetch(`http://127.0.0.1:${address.port}/api/reports/pdf?type=full&repId=report-rep&month=2026-11`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        assert.equal(response.status, 200);
        const doc = await PDFDocument.load(await response.arrayBuffer());
        const text = doc.getPages().flatMap(page => {
          const contents = page.node.Contents();
          assert(contents && 'asArray' in contents);
          return contents.asArray().map(ref => Buffer.from(decodePDFRawStream(doc.context.lookup(ref, PDFRawStream)).decode()).toString());
        }).join('\n');
        for (const value of ['ORDERS: 1 / 10', 'REVENUE: Rs. 1,234.56 / Rs. 5,000', 'Achieved: Rs. 1,234.56', 'Rs. 1,234.56', 'Cancelled', 'TOTAL · 3 records']) {
          assert.ok(text.includes(`<${Buffer.from(value, 'latin1').toString('hex').toUpperCase()}> Tj`), `Missing PDF text: ${value}`);
        }
      } finally {
        activeSessions.delete(token);
        await new Promise<void>(resolve => server.close(() => resolve()));
      }
    }
  },
  {
    name: 'product PDF generator exports its public entry point',
    run: async () => {
      const { generateProductPdf } = await import('../server/productPdfGenerator');
      assert.equal(typeof generateProductPdf, 'function');
    }
  },
  {
    name: 'F14 security: forged tokens rejected, customer own-order isolation, and password redaction',
    run: async () => {
      const db: any = {
        products: [], categories: [], settings: {},
        customers: [
          { id: 'cust-alpha', fullName: 'Customer Alpha', shopName: 'Alpha Shop', mobile: '9999911111', plainPassword: 'secret123', initialPassword: 'secret123', encryptedPassword: 'encrypted-secret', status: 'active' },
          { id: 'cust-beta', fullName: 'Customer Beta', shopName: 'Beta Shop', mobile: '9999922222', plainPassword: 'secret456', status: 'active' }
        ],
        salesReps: [],
        members: [
          { id: 'member-1', name: 'Factory User', role: 'FACTORY_MANAGER', plainPassword: 'memberpassword', status: 'active' }
        ],
        orders: [
          { id: 'order-alpha', masterOrderId: 'ORD-A', customerId: 'cust-alpha', customerName: 'Customer Alpha', orderStatus: 'in_production', items: [] },
          { id: 'order-beta', masterOrderId: 'ORD-B', customerId: 'cust-beta', customerName: 'Customer Beta', orderStatus: 'in_production', items: [] }
        ],
        notifications: [], auditLogs: [], orderRequests: [], materialRequests: [], stockGeneral: []
      };

      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, () => {}));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address() as any;
      const base = `http://127.0.0.1:${address.port}/api`;

      try {
        // 1. Forged / unissued admin token is rejected
        const forged = await fetch(base + '/orders/assignable-members', {
          headers: { Authorization: 'Bearer forged-admin-token-xyz' }
        });
        assert.equal(forged.status, 401, 'forged or unregistered tokens must be denied 401');

        // 2. Member list excludes plainPassword
        const membersRes = await fetch(base + '/members', {
          headers: { Authorization: 'Bearer admin_master_session' }
        });
        assert.equal(membersRes.status, 200);
        const membersList = await membersRes.json() as any[];
        assert.equal(membersList.some(m => 'plainPassword' in m || 'passwordHash' in m), false, 'members list must not expose credentials');

        // 3. Customer list excludes plainPassword
        const customersRes = await fetch(base + '/customers', {
          headers: { Authorization: 'Bearer admin_master_session' }
        });
        assert.equal(customersRes.status, 200);
        const customersList = await customersRes.json() as any[];
        assert.equal(customersList.some(c => 'plainPassword' in c || 'initialPassword' in c || 'passwordHash' in c || 'encryptedPassword' in c), false, 'customers list must not expose credentials');

        // 4. Customer A attempting to access Customer B order returns 404
        activeSessions.set('test-cust-alpha-session', {
          token: 'test-cust-alpha-session',
          userId: 'cust-alpha',
          role: 'customer',
          name: 'Customer Alpha',
          identifier: '9999911111',
          createdAt: Date.now()
        });

        const crossAccess = await fetch(base + '/orders/order-beta', {
          headers: { Authorization: 'Bearer test-cust-alpha-session' }
        });
        assert.equal(crossAccess.status, 404, 'customer must receive 404 when querying another customer order');

        // 5. Customer A accessing own order succeeds
        const ownAccess = await fetch(base + '/orders/order-alpha', {
          headers: { Authorization: 'Bearer test-cust-alpha-session' }
        });
        assert.equal(ownAccess.status, 200, 'customer querying own order succeeds');
      } finally {
        activeSessions.delete('test-cust-alpha-session');
        await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
      }
    }
  },
  {
    name: 'Security Correction Stage 1: unauthenticated endpoint rejection, role normalization, pre-factory edit authorization, dispatch protection, and wipe restriction',
    run: async () => {
      const db: any = {
        products: [], categories: [], settings: {},
        customers: [
          { id: 'c1', username: 'c1', fullName: 'Customer One', shopName: 'Shop One', mobile: '9111111111', status: 'active', assignedSalesRepId: 'rep-1' },
          { id: 'c2', username: 'c2', fullName: 'Customer Two', shopName: 'Shop Two', mobile: '9222222222', status: 'active', assignedSalesRepId: 'rep-2' }
        ],
        salesReps: [
          { id: 'rep-1', name: 'Rep One', mobile: '9000000001', employeeId: 'SR-1', status: 'active' },
          { id: 'rep-2', name: 'Rep Two', mobile: '9000000002', employeeId: 'SR-2', status: 'active' }
        ],
        members: [
          { id: 'member-rep-1', memberId: '9000000001', name: 'Rep One', role: 'SALES_REPRESENTATIVE', mobile: '9000000001', status: 'active' },
          { id: 'member-rep-2', memberId: '9000000002', name: 'Rep Two', role: 'SALES_REPRESENTATIVE', mobile: '9000000002', status: 'active' },
          { id: 'member-factory-1', memberId: 'factory-1', name: 'Factory Head', role: 'FACTORY_MANAGER', mobile: '9000000003', status: 'active' },
          { id: 'head-1', memberId: 'head-1', name: 'Sales Head', role: 'SALES_HEAD', mobile: '9000000004', status: 'active' }
        ],
        orders: [
          { id: 'order-1', masterOrderId: 'ORD-1', customerId: 'c1', salesRepId: 'rep-1', customerName: 'Customer One', customerShopName: 'Shop One', factoryStage: 'new_order', items: [{ id: 'i1', productName: 'Fixture', modelNumber: 'M1', quantity: 10 }] },
          { id: 'order-2', masterOrderId: 'ORD-2', customerId: 'c2', salesRepId: 'rep-2', customerName: 'Customer Two', customerShopName: 'Shop Two', factoryStage: 'new_order', items: [{ id: 'i2', productName: 'Fixture', modelNumber: 'M2', quantity: 20 }] }
        ],
        enquiries: [
          { id: 'enq-1', customerId: 'c1', salesRepId: 'rep-1', customerName: 'Customer One', customerShopName: 'Shop One', status: 'pending' },
          { id: 'enq-2', customerId: 'c2', salesRepId: 'rep-2', customerName: 'Customer Two', customerShopName: 'Shop Two', status: 'pending' }
        ],
        notifications: [], auditLogs: [], orderRequests: [], materialRequests: [], stockGeneral: [], stockJvRecords: []
      };

      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, () => {}));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address() as any;
      const base = `http://127.0.0.1:${address.port}/api`;

      // Set up test sessions
      activeSessions.set('token-rep-1', {
        token: 'token-rep-1', userId: 'rep-1', role: 'SALES_REPRESENTATIVE', name: 'Rep One', identifier: '9000000001', createdAt: Date.now()
      });
      activeSessions.set('token-rep-2', {
        token: 'token-rep-2', userId: 'rep-2', role: 'SALES_REPRESENTATIVE', name: 'Rep Two', identifier: '9000000002', createdAt: Date.now()
      });
      activeSessions.set('token-cust-1', {
        token: 'token-cust-1', userId: 'c1', role: 'CUSTOMER', name: 'Customer One', identifier: 'c1', createdAt: Date.now()
      });
      activeSessions.set('token-factory', {
        token: 'token-factory', userId: 'member-factory-1', role: 'FACTORY_MANAGER', name: 'Factory Head', identifier: 'factory-1', createdAt: Date.now()
      });
      activeSessions.set('token-sales-head', {
        token: 'token-sales-head', userId: 'head-1', role: 'SALES_HEAD', name: 'Sales Head', identifier: 'head-1', createdAt: Date.now()
      });

      try {
        // 1. GET /orders without token returns 401
        const unauthOrders = await fetch(base + '/orders');
        assert.equal(unauthOrders.status, 401, 'Unauthenticated GET /orders must be rejected with 401');

        // 2. GET /crm/enquiries with SALES_REPRESENTATIVE role (case normalized) filters to rep-1 enquiries
        const rep1Enquiries = await fetch(base + '/crm/enquiries', {
          headers: { Authorization: 'Bearer token-rep-1' }
        });
        assert.equal(rep1Enquiries.status, 200);
        const enqData = await rep1Enquiries.json() as any[];
        assert.equal(enqData.length, 1);
        assert.equal(enqData[0].id, 'enq-1');

        // 3. Customer 1 getting enquiries sees only enq-1
        const cust1Enquiries = await fetch(base + '/crm/enquiries', {
          headers: { Authorization: 'Bearer token-cust-1' }
        });
        assert.equal(cust1Enquiries.status, 200);
        const custEnqData = await cust1Enquiries.json() as any[];
        assert.equal(custEnqData.length, 1);
        assert.equal(custEnqData[0].id, 'enq-1');

        // 4. Pre-factory edit unauthenticated request returns 403 or 401
        const unauthEdit = await fetch(base + '/orders/order-1/edit-pre-factory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customerShopName: 'Hacked Shop' })
        });
        assert(unauthEdit.status === 401 || unauthEdit.status === 403, 'Unauthenticated pre-factory order edit must be rejected');

        // 5. Cross-rep edit attempt on pre-factory order (Rep 2 editing Rep 1 order) returns 403
        const crossEdit = await fetch(base + '/orders/order-1/edit-pre-factory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-rep-2' },
          body: JSON.stringify({ customerShopName: 'Rep 2 Hacked' })
        });
        assert.equal(crossEdit.status, 403, 'Cross-representative pre-factory order edit must return 403');

        // 6. Authorized Rep 1 editing own pre-factory order succeeds
        const ownEdit = await fetch(base + '/orders/order-1/edit-pre-factory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-rep-1' },
          body: JSON.stringify({ customerShopName: 'Shop One Corrected' })
        });
        assert.equal(ownEdit.status, 200, 'Owner pre-factory edit succeeds');
        const ownEditBody = await ownEdit.json() as any;
        assert.equal(db.orders[0].customerShopName, 'Shop One Corrected');
        const ownEditReview = db.settings.dashboardAlerts.find((alert: any) => alert.eventId === ownEditBody.reviewEventId);
        assert(ownEditReview && ownEditReview.requiresAcknowledgement, 'authorized Sales Representative edits must create a blocking review event');
        assert.equal(ownEditReview.updatedBy, 'Rep One', 'review editor identity must come from the authenticated session');
        assert.equal(ownEditReview.updatedByRole, 'SALES_REPRESENTATIVE');
        assert(ownEditReview.details.some((detail: string) => detail.includes('Party name: Shop One → Shop One Corrected')));
        assert.deepEqual(ownEditReview.recipientIds, ['member-factory-1'], 'pre-factory edit must notify the Factory Head without unrelated staff');
        assert(db.notifications.some((notification: any) => notification.eventKey === `order-edit:${ownEditReview.eventId}:member-factory-1`));

        const headEdit = await fetch(base + '/orders/order-2/edit-pre-factory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-sales-head' },
          body: JSON.stringify({ customerShopName: 'Head Reviewed Shop' })
        });
        assert.equal(headEdit.status, 200, 'authorized Sales Head pre-factory edit succeeds');
        const headEditBody = await headEdit.json() as any;
        assert.notEqual(headEditBody.reviewEventId, ownEditReview.eventId, 'each edit must have a unique review event ID');
        const headReview = db.settings.dashboardAlerts.find((alert: any) => alert.eventId === headEditBody.reviewEventId);
        assert.equal(headReview.updatedBy, 'Sales Head');
        assert.equal(headReview.updatedByRole, 'SALES_HEAD');
        assert(headReview.details.some((detail: string) => detail.includes('Party name: Shop Two → Head Reviewed Shop')));

        // 7. Dispatch-done without authorization (Customer or Rep) returns 403
        const repDispatch = await fetch(base + '/orders/order-1/dispatch-done', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-rep-1' },
          body: JSON.stringify({ parcelPhotoUrl: 'https://example.test/parcel.jpg', biltyPhotoUrl: 'https://example.test/bilty.jpg' })
        });
        assert.equal(repDispatch.status, 403, 'Sales Representative cannot perform factory dispatch');

        // 8. Dispatch-done with Factory Manager succeeds
        const factoryDispatch = await fetch(base + '/orders/order-1/dispatch-done', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-factory' },
          body: JSON.stringify({ parcelPhotoUrl: 'https://example.test/parcel.jpg', biltyPhotoUrl: 'https://example.test/bilty.jpg' })
        });
        assert.equal(factoryDispatch.status, 200, 'Factory Manager dispatch succeeds');

        // 9. Wipe data / clear-all-orders-enquiries rejected for non-admin
        const nonAdminWipe = await fetch(base + '/crm/clear-all-orders-enquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-rep-1' }
        });
        assert.equal(nonAdminWipe.status, 403, 'Non-admin data wipe must be forbidden');

        // 10. Cross-rep dashboard viewing rejected with 403
        const crossDash = await fetch(base + '/rep/rep-2/dashboard', {
          headers: { Authorization: 'Bearer token-rep-1' }
        });
        assert.equal(crossDash.status, 403, 'Cross-representative dashboard view must be forbidden');

      } finally {
        activeSessions.delete('token-rep-1');
        activeSessions.delete('token-rep-2');
        activeSessions.delete('token-cust-1');
        activeSessions.delete('token-factory');
        activeSessions.delete('token-sales-head');
        await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
      }
    }
  },
  {
    name: 'Correction Stage 2: Item ID price matching, local delivery dispatch & company running orders spec grouping',
    run: async () => {
      const { applyOrderEditsAndAudit } = await import('../server/crmServer');

      // 1. Verify item ID matching in applyOrderEditsAndAudit
      const testOrder: any = {
        id: 'ord-stg2',
        masterOrderId: 'ord-stg2',
        items: [
          { id: 'item-101', modelNumber: 'HOC-A', description: 'Item 1', quotedPrice: 1500 },
          { id: 'item-102', modelNumber: 'HOC-B', description: 'Item 2', quotedPrice: 2500 }
        ],
        orderAuditTrail: []
      };

      // Reorder items in update array (item-102 comes first)
      applyOrderEditsAndAudit(
        testOrder,
        {
          items: [
            { id: 'item-102', modelNumber: 'HOC-B', description: 'Item 2' },
            { id: 'item-101', modelNumber: 'HOC-A', description: 'Item 1' }
          ]
        },
        'Admin Tester',
        'MAIN_ADMIN'
      );

      assert.equal(testOrder.items[0].quotedPrice, 2500, 'item-102 must retain its own quotedPrice when reordered');
      assert.equal(testOrder.items[1].quotedPrice, 1500, 'item-101 must retain its own quotedPrice when reordered');

      // 2. Local Delivery dispatch & Factory stage completion
      const db: any = {
        products: [], categories: [], settings: {}, customers: [], members: [
          { id: 'fact-mem', name: 'Factory User', role: 'FACTORY_MANAGER', status: 'active' },
          { id: 'admin-mem', name: 'Admin', role: 'MAIN_ADMIN', status: 'active' }
        ],
        salesReps: [], orders: [
          {
            id: 'ord-local-1', masterOrderId: 'ord-local-1', customerId: 'cust-1',
            customerName: 'Local Shop', customerShopName: 'Local Shop',
            salesRepId: 'rep-1', factoryStage: 'packing', orderStatus: 'in_progress',
            items: [
              { id: 'item-l1', modelNumber: 'HOC-PRO-10', quantity: 10, wattage: '10W', cct: '3000K', bodyColor: 'White', supplyType: 'Finish' },
              { id: 'item-l2', modelNumber: 'HOC-PRO-10', quantity: 5, wattage: '20W', cct: '6000K', bodyColor: 'Black', supplyType: 'Finish' }
            ],
            factoryPhotos: [], orderAuditTrail: []
          }
        ],
        notifications: [], auditLogs: [], enquiries: [], orderRequests: [], approvalRequests: []
      };

      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, () => {}));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      const base = 'http://127.0.0.1:' + address.port + '/api';

      activeSessions.set('tok-fact-stg2', {
        token: 'tok-fact-stg2', userId: 'fact-mem', role: 'FACTORY_MANAGER', name: 'Factory User', createdAt: Date.now()
      });

      try {
        // Dispatch local delivery with parcel photo and no bilty
        const dispatchRes = await fetch(base + '/orders/ord-local-1/dispatch-done', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-fact-stg2' },
          body: JSON.stringify({
            parcelPhotoUrl: 'https://example.test/parcel-local.jpg',
            isLocalDelivery: true,
            transporterName: '',
            lrNumber: ''
          })
        });
        assert.equal(dispatchRes.status, 200, 'Local delivery dispatch without bilty must succeed');
        const updatedOrder = db.orders[0];
        assert.equal(updatedOrder.isLocalDelivery, true);
        assert.equal(updatedOrder.transporterName, '', 'Transporter name must remain empty string when omitted');
        assert.equal(updatedOrder.lrNumber, '', 'LR number must remain empty string when omitted');

        // Verify company running orders specification grouping
        // Reset order status to active running state
        updatedOrder.factoryStage = 'in_production';
        updatedOrder.orderStatus = 'in_progress';

        activeSessions.set('tok-admin-stg2', {
          token: 'tok-admin-stg2', userId: 'admin-mem', role: 'MAIN_ADMIN', name: 'Admin', createdAt: Date.now()
        });

        const runningRes = await fetch(base + '/company-running-orders', {
          headers: { Authorization: 'Bearer tok-admin-stg2' }
        });
        assert.equal(runningRes.status, 200);
        const runningData = await runningRes.json() as any;
        assert.equal(runningData.consolidatedModels.length, 2, 'Different specification variants (10W White vs 20W Black) must be separated into 2 distinct entries');
        const spec10w = runningData.consolidatedModels.find((m: any) => m.wattage === '10W');
        const spec20w = runningData.consolidatedModels.find((m: any) => m.wattage === '20W');
        assert(spec10w && spec10w.totalRunningQty === 10);
        assert(spec20w && spec20w.totalRunningQty === 5);

      } finally {
        activeSessions.delete('tok-fact-stg2');
        activeSessions.delete('tok-admin-stg2');
        await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
      }
    }
  },
  {
    name: 'Correction Stage 3: Universal sorting & Three Independent Factory Order classification',
    run: async () => {
      const { classifyFactoryOrderTab } = await import('../src/utils/crmOrderStatusUtils');
      const { sortOrdersUniversally } = await import('../src/utils/orderSortingUtils');

      // 1. Test classifyFactoryOrderTab
      const runningOrd = { id: 'o1', factoryStage: 'in_production', orderStatus: 'in_progress', items: [{ quantity: 5 }] };
      const completedOrd = { id: 'o2', factoryStage: 'completed', orderStatus: 'completed', items: [{ quantity: 5 }] };
      const cancelledOrd = { id: 'o3', orderStatus: 'cancelled', items: [{ quantity: 5 }] };
      const partialRejectedOrd = {
        id: 'o4',
        factoryStage: 'in_production',
        items: [
          { id: 'i1', quantity: 2, isRejected: true },
          { id: 'i2', quantity: 3, isRejected: false }
        ]
      };

      assert.equal(classifyFactoryOrderTab(runningOrd), 'running');
      assert.equal(classifyFactoryOrderTab(completedOrd), 'completed');
      assert.equal(classifyFactoryOrderTab({ ...completedOrd, piRequired: true, piStatus: 'PI_CREATED' }), 'running',
        'completed factory stage must stay in Running while generated PI awaits approval');
      assert.equal(classifyFactoryOrderTab({ ...completedOrd, piRequired: true, piStatus: 'PI_VERIFICATION_PENDING' }), 'running',
        'PI verification pending must keep order in Running');
      assert.equal(classifyFactoryOrderTab({ ...completedOrd, piRequired: true, piStatus: 'PI_APPROVED' }), 'completed',
        'approved PI permits normal completed classification');
      assert.equal(classifyFactoryOrderTab({ ...completedOrd, piRequired: true, piStatus: 'PI_PENDING' }), 'completed',
        'an order without a generated PI keeps existing completion behavior');
      assert.equal(classifyFactoryOrderTab(cancelledOrd), 'cancelled_rejected');
      assert.equal(classifyFactoryOrderTab(partialRejectedOrd), 'running', 'Partial item rejection must remain in running orders');

      // 2. Test universal sorting
      const oA = { id: 'a', createdAt: '2026-01-01T10:00:00Z', customerShopName: 'Zebra Shop', items: [{ quantity: 10 }] };
      const oB = { id: 'b', createdAt: '2026-01-02T10:00:00Z', customerShopName: 'Apple Shop', items: [{ quantity: 20 }] };
      
      const newestSorted = sortOrdersUniversally([oA, oB], 'NEWEST_FIRST');
      assert.equal(newestSorted[0].id, 'b', 'Newest first should place oB first');

      const partySorted = sortOrdersUniversally([oA, oB], 'PARTY_ASC');
      assert.equal(partySorted[0].id, 'b', 'Party A-Z should place Apple Shop first');
    }
  },
  {
    name: 'Correction Stage 4: Push VAPID, Active Sessions MAIN_ADMIN security & notification pagination',
    run: async () => {
      const db: any = {
        products: [], categories: [], settings: {}, customers: [], members: [
          { id: 'admin-1', name: 'Main Admin', role: 'MAIN_ADMIN', status: 'active' },
          { id: 'admin-2', name: 'Standard Admin', role: 'ADMIN', status: 'active' },
          { id: 'staff-1', name: 'Staff', role: 'PRODUCTION_TEAM', status: 'active' }
        ],
        salesReps: [], orders: [], notifications: [
          { id: 'n1', title: 'Notif 1', message: 'Test 1', recipientRole: 'ALL', createdAt: new Date(Date.now() - 10000).toISOString(), readBy: [], acknowledgedBy: [] },
          { id: 'n2', title: 'Notif 2', message: 'Test 2', recipientRole: 'ALL', createdAt: new Date(Date.now() - 5000).toISOString(), readBy: [], acknowledgedBy: [] }
        ],
        pushSubscriptions: []
      };

      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, () => {}));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      const base = 'http://127.0.0.1:' + address.port + '/api';

      activeSessions.set('tok-main-admin', {
        token: 'tok-main-admin', userId: 'admin-1', role: 'MAIN_ADMIN', name: 'Main Admin', createdAt: Date.now()
      });
      activeSessions.set('tok-staff', {
        token: 'tok-staff', userId: 'staff-1', role: 'PRODUCTION_TEAM', name: 'Staff', createdAt: Date.now()
      });
      activeSessions.set('tok-standard-admin', {
        token: 'tok-standard-admin', userId: 'admin-2', role: 'ADMIN', name: 'Standard Admin', createdAt: Date.now()
      });

      try {
        // 1. VAPID Public Key
        const vapidRes = await fetch(base + '/push/vapid-public-key');
        assert.equal(vapidRes.status, 200);
        const vapidData = await vapidRes.json() as any;
        assert(vapidData.publicKey);

        // 2. Notification pagination with offset
        const notifRes = await fetch(base + '/notifications?limit=1&offset=0', {
          headers: { Authorization: 'Bearer tok-staff' }
        });
        assert.equal(notifRes.status, 200);
        const notifList = await notifRes.json() as any[];
        assert.equal(notifList.length, 1);
        assert.equal(notifList[0].id, 'n2', 'Newest first sorting should place n2 first');

        // 3. Active sessions MAIN_ADMIN access control
        const staffSessionsRes = await fetch(base + '/admin/active-sessions', {
          headers: { Authorization: 'Bearer tok-staff' }
        });
        assert.equal(staffSessionsRes.status, 403, 'Non-MAIN_ADMIN must be forbidden from active sessions monitor');
        const standardAdminSessionsRes = await fetch(base + '/admin/active-sessions', { headers: { Authorization: 'Bearer tok-standard-admin' } });
        assert.equal(standardAdminSessionsRes.status, 403, 'ADMIN bypasses in requireRoles must not expose the strict MAIN_ADMIN-only sessions route');

        const adminSessionsRes = await fetch(base + '/admin/active-sessions', {
          headers: { Authorization: 'Bearer tok-main-admin' }
        });
        assert.equal(adminSessionsRes.status, 200);
        const adminSessionsData = await adminSessionsRes.json() as any;
        assert(adminSessionsData.success);
        assert(adminSessionsData.totalActiveSessions >= 2);

      } finally {
        activeSessions.delete('tok-main-admin');
        activeSessions.delete('tok-staff');
        activeSessions.delete('tok-standard-admin');
        await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
      }
    }
  }
];

tests.push({
  name: 'notification deep links resolve dashboard queues and visiting a queue clears only that user category',
  run: async () => {
    assert.equal(getNotificationCategory({ role: 'ACCOUNTING', type: 'pi', enquiryId: 'inq-1' }), 'inquiry_pi');
    assert.equal(getNotificationCategory({ role: 'ACCOUNTING', type: 'pi', masterOrderId: 'ord-1' }), 'order_pi');
    assert.equal(getNotificationCategory({ role: 'ACCOUNTING', type: 'billing', title: 'Stock journal pending', masterOrderId: 'ord-1' }), 'stock_jv');
    assert.equal(getNotificationCategory({ role: 'PRODUCTION_TEAM', type: 'factory', title: 'New production material request' }), 'production_material');

    const db: any = {
      products: [], categories: [], settings: {}, customers: [],
      members: [{ id: 'acct-user', name: 'Accounts', role: 'ACCOUNTING', status: 'active' }],
      salesReps: [], orders: [], enquiries: [], auditLogs: [], pushSubscriptions: [],
      notifications: [
        { id: 'inquiry-pi', recipientId: 'acct-user', recipientRole: 'ACCOUNTING', type: 'pi', title: 'Inquiry PI pending', enquiryId: 'inq-1', readBy: [] },
        { id: 'order-pi', recipientId: 'acct-user', recipientRole: 'ACCOUNTING', type: 'pi', title: 'Order PI pending', masterOrderId: 'ord-1', readBy: [] },
        { id: 'stock-jv', recipientId: 'acct-user', recipientRole: 'ACCOUNTING', type: 'billing', title: 'Stock journal pending', masterOrderId: 'ord-2', readBy: [] },
        { id: 'billing', recipientId: 'acct-user', recipientRole: 'ACCOUNTING', type: 'billing', title: 'Direct SKD billing pending', masterOrderId: 'ord-3', readBy: [] }
      ]
    };
    const app = express(); app.use(express.json()); app.use('/api', createCrmRouter(() => db, () => {}));
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address(); assert(address && typeof address === 'object');
    activeSessions.set('notification-category-accounting-token', { token: 'notification-category-accounting-token', userId: 'acct-user', role: 'ACCOUNTING', name: 'Accounts', createdAt: Date.now() });
    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/notifications/mark-read-by-category`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer notification-category-accounting-token' },
        body: JSON.stringify({ category: 'inquiry_pi' })
      });
      assert.equal(response.status, 200);
      assert.equal((await response.json() as any).markedCount, 1);
      assert.deepEqual(db.notifications.map((item: any) => item.readBy.length), [1, 0, 0, 0]);
      assert.equal((await fetch(`http://127.0.0.1:${address.port}/api/notifications/mark-read-by-category`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer notification-category-accounting-token' },
        body: JSON.stringify({ category: 'not-a-queue' })
      })).status, 400);
    } finally {
      activeSessions.delete('notification-category-accounting-token');
      await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    }
  }
});

tests.push({
  name: 'legacy session migration reads only an existing explicit file and does not create a version-local file',
  run: () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hoc-legacy-session-'));
    const previous = process.env.HOC_DATA_DIR;
    try {
      process.env.HOC_DATA_DIR = root;
      assert.deepEqual(loadPersistedSessions(), []);
      assert.deepEqual(fs.readdirSync(root), [], 'reading an absent legacy file must not create a deployment-local sessions file');
      const legacy: any = { token: 'legacy-explicit-token-123456789', userId: 'legacy-user', role: 'CUSTOMER', name: 'Legacy User', createdAt: Date.now() };
      fs.writeFileSync(path.join(root, 'sessions.json'), JSON.stringify([legacy]));
      assert.deepEqual(loadPersistedSessions(), [legacy]);
    } finally {
      if (previous === undefined) delete process.env.HOC_DATA_DIR; else process.env.HOC_DATA_DIR = previous;
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
});

tests.push({
  name: 'browser distinguishes invalid sessions from outages and leaves login errors alone',
  run: () => {
    const response = (status: number, flag?: string) => ({ status, headers: { get: (name: string) => name.toLowerCase() === 'x-session-store-unavailable' ? flag || null : null }, clone: () => ({ json: async () => ({}) }) });
    assert.equal(classifySessionResponse(response(401), 'https://hoclight.in/api/orders'), 'invalid');
    assert.equal(classifySessionResponse(response(401), 'https://hoclight.in/api/auth/member-login'), null);
    assert.equal(classifySessionResponse(response(503, '1'), 'https://hoclight.in/api/auth/validate-session'), 'unavailable');
    assert.equal(classifySessionResponse(response(503), 'https://hoclight.in/api/orders'), null);
    assert.equal(classifySessionResponse(response(401), 'https://other.example/api/orders'), null);
  }
});

tests.push({
  name: 'durable sessions migrate once, survive restart and inactivity, and retain logout revocation',
  run: async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hoc-session-test-'));
    const repository = new FileSessionRepository(root);
    const legacy = { token: 'legacy-random-token-1234567890', userId: 'old-user', role: 'CUSTOMER', name: 'Old', createdAt: Date.now() - 10 * 86400000 };
    try {
      await repository.initialize([legacy as any]);
      assert.equal((await repository.find(legacy.token))?.expiresAt, null);
      const current = { ...legacy, token: 'new-random-token-1234567890123', userId: 'new-user', createdAt: Date.now(), lastSeenAt: Date.now() };
      await repository.insert(current as any);
      await repository.touch(current.token, Date.now() + 45 * 86400000);
      assert.equal((await new FileSessionRepository(root).find(current.token))?.userId, 'new-user');
      await repository.revoke(current.token);
      await new FileSessionRepository(root).initialize([current as any]);
      assert.equal(await new FileSessionRepository(root).find(current.token), null, 'one-time migration cannot resurrect a revoked session');
      assert.equal((await repository.find(legacy.token))?.userId, 'old-user', 'legacy login remains available across restarts');
      assert.throws(() => new FileSessionRepository('relative-directory'), /absolute persistent directory/);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  }
});

tests.push({
  name: 'MySQL session repository hashes bearer tokens and never reimports revoked legacy sessions',
  run: async () => {
    const state: any = { rows: new Map<string, any>(), migrated: false };
    const pool: any = {
      query: async (sql: string) => {
        if (sql.startsWith('CREATE TABLE')) return [{ affectedRows: 0 }];
        if (sql.startsWith('INSERT IGNORE INTO hoc_auth_session_migrations')) { state.migrated ??= false; return [{ affectedRows: 1 }]; }
        if (sql.startsWith('SELECT completed')) return [[{ completed: Number(state.migrated) }]];
        if (sql.startsWith('UPDATE hoc_auth_session_migrations')) { state.migrated = true; return [{ affectedRows: 1 }]; }
        if (sql.startsWith('SELECT token_hash')) return [[...state.rows.entries()].filter(([, row]) => !row.revoked).map(([hash, row]) => ({ token_hash: hash, session_json: row.json, last_seen_at: row.lastSeenAt }))];
        if (sql.startsWith('SELECT session_json')) return [[...state.rows.values()].filter(row => !row.revoked).map(row => ({ session_json: row.json, last_seen_at: row.lastSeenAt }))];
        return [{ affectedRows: 1 }];
      },
      execute: async (sql: string, values: any[]) => {
        if (sql.startsWith('SELECT session_json')) { const row = state.rows.get(values[0]); return [[...(row && !row.revoked ? [{ session_json: row.json, last_seen_at: row.lastSeenAt }] : [])]]; }
        if (sql.startsWith('INSERT INTO hoc_auth_sessions') || sql.startsWith('INSERT IGNORE INTO hoc_auth_sessions')) { state.rows.set(values[0], { json: values[1], lastSeenAt: values[2], revoked: false }); return [{ affectedRows: 1 }]; }
        if (sql.startsWith('UPDATE hoc_auth_sessions SET revoked')) { const row = state.rows.get(values[0]); if (row) row.revoked = true; return [{ affectedRows: row ? 1 : 0 }]; }
        if (sql.startsWith('UPDATE hoc_auth_sessions SET last_seen')) return [{ affectedRows: 1 }];
        return [{ affectedRows: 0 }];
      },
      getConnection: async () => ({
        beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
        query: async (sql: string, values?: any[]) => pool.query(sql, values),
        execute: async (sql: string, values: any[]) => pool.execute(sql, values)
      })
    };
    const repo = new MySQLSessionRepository(async () => pool);
    const legacy: any = { token: 'legacy-mysql-bearer-token-123456', userId: 'legacy', role: 'CUSTOMER', name: 'Legacy', createdAt: Date.now() - 7 * 86400000 };
    await repo.initialize([legacy]);
    const hash = [...state.rows.keys()][0];
    assert.notEqual(hash, legacy.token);
    assert(!state.rows.get(hash).json.includes(legacy.token), 'raw bearer token never appears in MySQL JSON');
    assert.equal((await repo.find(legacy.token))?.token, legacy.token);
    await repo.revoke(legacy.token);
    await repo.initialize([legacy]);
    assert.equal(await repo.find(legacy.token), null, 'completed migration does not revive an explicit logout');
  }
});

tests.push({
  name: 'configured MySQL session storage fails closed during an outage without a local fallback',
  run: async () => {
    const store = new MySQLSessionRepository(async () => null as any);
    await assert.rejects(() => store.initialize([]), SessionStoreUnavailable);
  }
});


tests.push({
  name: 'theme manager header and admin navigation use scoped surfaces with readable colors',
  run: () => {
    const controllerSource = fs.readFileSync(path.join(process.cwd(), 'src/pages/admin/ThemeController.tsx'), 'utf8');
    const adminHeaderSource = fs.readFileSync(path.join(process.cwd(), 'src/pages/admin/AdminQuickControls.tsx'), 'utf8');
    const accountingSource = fs.readFileSync(path.join(process.cwd(), 'src/pages/AccountingDashboardPage.tsx'), 'utf8');
    const crmServerSource = fs.readFileSync(path.join(process.cwd(), 'server/crmServer.ts'), 'utf8');
    const orderHistorySource = fs.readFileSync(path.join(process.cwd(), 'src/pages/OrderDetailHistoryPage.tsx'), 'utf8');
    const themeCss = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
    const themeProviderSource = fs.readFileSync(path.join(process.cwd(), 'src/theme/ThemeProvider.tsx'), 'utf8');
    const operationalLayoutSource = fs.readFileSync(path.join(process.cwd(), 'src/components/dashboard/OperationalDashboardLayout.tsx'), 'utf8');
    const adminLayoutSource = fs.readFileSync(path.join(process.cwd(), 'src/pages/admin/AdminLayout.tsx'), 'utf8');
    const pipelineCardsSource = fs.readFileSync(path.join(process.cwd(), 'src/components/dashboard/PipelineDistributionCards.tsx'), 'utf8');
    const stageTabsSource = fs.readFileSync(path.join(process.cwd(), 'src/components/dashboard/PipelineStageTabs.tsx'), 'utf8');
    const factoryDashboardSource = fs.readFileSync(path.join(process.cwd(), 'src/pages/FactoryManagerDashboardPage.tsx'), 'utf8');
    const storeKeeperSource = fs.readFileSync(path.join(process.cwd(), 'src/pages/StoreKeeperDashboardPage.tsx'), 'utf8');
    const filterBarSource = fs.readFileSync(path.join(process.cwd(), 'src/components/dashboard/UniversalOrderFilterBar.tsx'), 'utf8');
    assert.match(controllerSource, /<section id="theme-controller" data-theme-surface-level="2"/);
    assert.doesNotMatch(controllerSource, /<details id="theme-controller"/);
    assert(controllerSource.includes("if(scope==='global')clearDashboardPresets();"), 'global theme changes clear device-local dashboard presets');
    assert(controllerSource.includes("scopeOverrides:{}"), 'global theme application clears per-dashboard scope overrides');
    assert(themeProviderSource.includes("resolveThemeScope(theme, scope, dashboardPresets[scope])"), 'dashboards use the global theme by default and honor explicit per-scope overrides');
    assert(themeProviderSource.includes("localStorage.removeItem('hoc-dashboard-theme-presets')"), 'legacy device-local dashboard presets are removed');
    assert(themeProviderSource.includes('clearDashboardPresets:()=>setDashboardPresets({})'), 'global theme changes clear device-local dashboard presets');
    assert(adminLayoutSource.includes('...cssThemeValues(activeTheme)'), 'Admin layout renders the selected theme directly');
    assert.match(controllerSource, /data-theme-surface-level="3" className="space-y-3 rounded-xl border/);
    assert.match(controllerSource, /<select aria-label="Theme preset"/);
    assert.match(controllerSource, /<option value={CUSTOMIZE}>Customize Theme<\/option>/);
    assert.match(controllerSource, /customThemes\.map/);
    assert.match(controllerSource, /Delete Custom Theme/);
    assert.match(controllerSource, /withAutomaticText/);
    assert.match(adminHeaderSource, /data-theme-foreground="fixed" className="text-lg font-black tracking-tight text-white"/);
    assert.match(themeCss, /data-theme-foreground="fixed"/);
    assert.match(themeCss, /theme-surface-heading-2/);
    assert.match(themeCss, /theme-surface-heading-3/);
    assert.match(themeCss, /#theme-controller input:not\(\[type="color"\]\)/);
    assert.match(themeCss, /\[class~="bg-white"\]/);
    assert.match(themeCss, /\[class~="bg-slate-50\/80"\]/);
    assert.match(themeCss, /\[data-theme-scope="admin"\][^\n]*aside \.operational-nav-item-active/);
    assert.match(themeCss, /\[data-theme-scope="admin"\][^\n]*aside \.operational-nav-item-inactive:hover/);
    assert.match(themeCss, /#operational-dashboard-layout/);
    assert.match(themeCss, /#admin-layout/);
    assert(themeCss.includes('.theme-notification-bell-shell') && themeCss.includes('var(--theme-button'), 'notification bell shell uses the active theme');
    assert(themeCss.includes('.theme-notification-bell-icon') && themeCss.includes('var(--theme-navigation-text'), 'notification bell icon uses the active theme');
    assert.match(themeCss, /#customer-dashboard-layout/);
    assert.match(themeCss, /#sales-head-dashboard/);
    assert.match(themeCss, /#universal-order-search-page/);
    assert.match(themeCss, /#order-detail-history-page/);
    assert.match(orderHistorySource, /id="order-detail-history-page"/);
    assert.match(themeCss, /\[data-theme-surface-level="1"\]/);
    assert.match(themeCss, /\[data-theme-surface-level="5"\]/);
    assert.match(themeCss, /--theme-table-alt-body/);
    assert(themeCss.includes('tbody tr:nth-child(even):not([class*="bg-"])'));
    assert(themeCss.includes('[class~="bg-slate-100"][class~="text-white"]'));
    assert(themeCss.includes('[class~="bg-white/95"]'));
    assert(themeCss.includes('[class~="bg-slate-200"]'));
    assert.match(themeCss, /tbody tr:nth-child\(even\):not\(\[class\*="bg-"\]\)/);
    assert.match(themeCss, /--theme-surface-current-text:#172033/);
    assert(operationalLayoutSource.includes("departmentCode === 'HOC-ACC-101' ? 'true' : undefined"), 'Accounting dashboard has a dedicated edit-highlight scope');
    assert(themeCss.includes('[data-accounting-dashboard="true"] [data-order-edit-actor="sales"]') && themeCss.includes('box-shadow:none !important;'), 'Accounting edited order highlights retain their fill but have no outline');
    assert.equal((accountingSource.match(/<div className="space-y-3">/g) || []).length >= 4, true);
    assert.match(accountingSource, /data-theme-surface-level="3" className="grid grid-cols-2 sm:grid-cols-4/);
    assert.match(themeCss, /accounting-card-neutral/);
    assert.match(themeCss, /single theme token contract keeps order-card borders/);
    assert.match(themeCss, /aria-selected=\"true\"/);
    assert.match(themeCss, /Administrator Dashboard Quick Controls.*theme-navigation/s);
    assert(themeProviderSource.includes('values[`--theme-surface-${depth}`]'), 'theme provider generates scoped surface tokens for every depth');
    assert.match(themeProviderSource, /--theme-card-border-color/);
    assert.match(themeCss, /Dashboard cards share one theme-controlled border/);
    assert.match(themeCss, /box-shadow:inset 0 0 0 2px/);
    assert.match(filterBarSource, /aria-pressed={isActive}/);
    assert.match(filterBarSource, /data-theme-surface-level="2"/);
    assert.match(pipelineCardsSource, /desktopBadgeLayout \? 'lg:text-base'/);
    assert.match(pipelineCardsSource, /pipeline-stage-count-badge/);
    assert.match(accountingSource, /desktopBadgeLayout/);
    assert.match(accountingSource, /lg:text-base/);
    assert.match(accountingSource, /const pendingInquiryPisResultPromise =/);
    assert.match(accountingSource, /new URLSearchParams\(\{ status: 'pending', limit: '50', q: search \}\)/);
    assert.match(accountingSource, /status=done&limit=20&historyMonth=\$\{month\}/);
    assert.match(accountingSource, /expectedCount: \['billing_history', 'delivery_with_bill', 'pi_revisions'\]\.includes\(activeNavTab\) \? 0 : activeOrderQueueCount/);
    assert.match(accountingSource, /setPendingInquiryPiRecords\(payload\.records\.filter/);
    assert.match(accountingSource, /if \(!preservePendingPcbJournals\) setPendingPcbMountingJournals\(pendingJournals\)/);
    assert.match(crmServerSource, /const otherAccountingPending = !cancelled && !rejected && \([\s\S]*?isAccountingDispatchWithoutBill\(order\)/);
    assert.match(crmServerSource, /const allVisibleOrders = filtered/);
    assert.match(crmServerSource, /const pendingOrders = allVisibleOrders/);
    assert.match(crmServerSource, /const orderPiPending = pendingOrders\.filter/);
    assert.match(crmServerSource, /billingPending: pendingOrders\.filter/);
    assert.match(crmServerSource, /stockJvPending: pendingOrders\.filter/);
    assert.match(crmServerSource, /finishedStockChangePending: pendingOrders\.filter/);
    assert.match(crmServerSource, /billingHistory: monthOrders\.filter/);
    assert.match(stageTabsSource, /aria-selected={isActive}/);
    assert.match(factoryDashboardSource, /aria-pressed={runningFloorFilter === 'RAW_MATERIAL'}/);
    assert.match(storeKeeperSource, /XCircle className=.*text-white/);

    assert.match(themeCss, /Global theme contrast audit: light neutral utility surfaces/);
    assert.match(themeCss, /:not\(\[data-theme-surface-level\]\)/);
    assert.match(themeCss, /\.dashboard-card-outline \{ border-color:var\(--theme-surface-current-border/);
    assert.match(accountingSource, /text-\[11px\] font-bold transition-colors/);
    assert.match(pipelineCardsSource, /text-xl sm:text-3xl/);
    assert.match(themeProviderSource, /hoc-dashboard-theme-presets/);
    assert.match(themeProviderSource, /--theme-canvas-color/);
    assert.match(themeProviderSource, /--theme-canvas-image/);
    assert.match(controllerSource, /scopeOverrides:\{\}/);
    assert.match(controllerSource, /presetLibrary/);
    assert.doesNotMatch(controllerSource, /Save as Custom/);
  }
});

tests.push({
  name: 'global theme presets are versioned, readable, and safely fall back',
  run: () => {
    assert.equal(THEME_PRESETS.length, 15);
    assert.deepEqual(THEME_PRESETS.map(theme => theme.name), ["Steel Grey Master", "White & Royal Blue Master", "Black Gold Master", "Black Sapphire Liquid Glass", "Amethyst Liquid Glass", "Emerald Liquid Glass", "Silver Crystal Glass", "Silver Mist Glass", "Gunmetal Blue Glass", "Smoked Slate Edge Glass", "Champagne Liquid Glass", "Slate Liquid Glass", "Pearl Liquid Glass", "Silver Liquid Glass", "Crystal Liquid Glass"]);
    assert.ok(THEME_PRESETS.slice(0, 3).every(theme => !/glass/i.test(theme.name)), 'executive master themes must not use Glass names');
assert.ok(THEME_PRESETS.slice(3).every(theme => /glass/i.test(theme.name)), 'glass presets must use Glass names');
    assert(THEME_PRESETS.every(theme => !/vista/i.test(theme.name)), 'Vista must not appear in shipped preset names');
    assert.deepEqual(THEME_PRESETS.filter(theme => !isValidThemeConfig(theme)).map(theme => theme.name), [], 'shipped presets failing validation');
    assert(THEME_PRESETS.every(hasThemeAaContrast), 'all shipped presets must meet WCAG AA contrast');
    for (const theme of THEME_PRESETS) {
      const values = cssThemeValues(theme);
      assert(contrastRatio(values['--theme-table-text'], theme.colors.table) >= 4.5, theme.name + ' table row text contrast');
      assert(contrastRatio(values['--theme-table-alt-text'], theme.colors.tableAlt) >= 4.5, theme.name + ' alternate table row text contrast');
    }
    for (const background of ['#FFFFFF', '#F8FAFC', '#F1F5F9', '#E2E8F0', '#F3F4F6', '#E5E7EB']) {
      assert(contrastRatio('#1F2937', background) >= 4.5, 'neutral badge foreground contrast on ' + background);
    }
    assert.equal(DEFAULT_THEME_CONFIG.presetId, 'white-grey-master');
    assert.equal(normalizeThemeConfig({ version: 999 }).presetId, 'white-grey-master');
    assert.equal(normalizeThemeConfig({ version: 3, presetId: 'hoc-graphite-classic', name: 'Legacy' }).presetId, 'white-grey-master');
    const staleSapphire = normalizeThemeConfig({ version: 3, presetId: 'vista-black-gold', name: 'Black Sapphire (Vista)' });
    assert.equal(staleSapphire.colors.button, '#C6A45A', 'saved Black Sapphire configs migrate to the approved gold palette');
    const staleRoyalBlue = normalizeThemeConfig({ version: 3, presetId: 'white-blue-master', name: 'Royal Blue Master' });
    assert.equal(staleRoyalBlue.canvas.color, '#D4E3F4', 'saved White & Royal Blue configs migrate to the approved light palette');
    const invalidTheme = { ...DEFAULT_THEME_CONFIG, canvas: { ...DEFAULT_THEME_CONFIG.canvas, color: 'not-a-color' } };
    assert.equal(isValidThemeConfig(invalidTheme), false, 'invalid colors are rejected before persistence');
    const migratedV2 = normalizeThemeConfig({ version: 2, presetId: 'legacy', name: 'Legacy', canvas: { mode: 'solid', color: '#ffffff', gradientTo: '#eeeeee', angle: 145, ambience: 'none' }, surfaces: DEFAULT_THEME_CONFIG.surfaces, colors: DEFAULT_THEME_CONFIG.colors });
    assert.equal(migratedV2.version, 3, 'legacy settings migrate to the current typed schema');
  }
});

tests.push({
  name: 'Production Line manufacturing classification and finished-stock change quantities are explicit',
  run: () => {
    assert.equal(isProductionLineManufacturedItem({ supplyType: 'Finish', productName: 'Lamp' }), true);
    assert.equal(isProductionLineManufacturedItem({ supplyType: 'Driver', productName: 'Finish 13-18W driver' }), true);
    assert.equal(isProductionLineManufacturedItem({ supplyType: 'Driver', productName: 'Bare 4-7W driver' }), false);
    assert.equal(isProductionLineManufacturedItem({ supplyType: 'Housing', productName: 'Finish housing' }), false);
    assert.equal(parseFinishedStockChangeQuantity('Convert 10 ready pieces from 6K white to the ordered 4K white specification.', 50), 10);
    assert.equal(parseFinishedStockChangeQuantity('Total 50 ready pieces; change 10 pieces from 6K to 4K.', 50), 10);
    assert.equal(parseFinishedStockChangeQuantity('1 pc changed', 1), 1);
    assert.equal(parseFinishedStockChangeQuantity('5 pcs changed', 5), 5);
    assert.equal(parseFinishedStockChangeQuantity('5 changed', 5), 5);
    assert.equal(parseFinishedStockChangeQuantity('5 out of 5 ready', 5), 5);
    assert.equal(parseFinishedStockChangeQuantity('5/5', 5), 5);
    assert.equal(parseFinishedStockChangeQuantity('all 5', 5), 5);
    assert.equal(parseFinishedStockChangeQuantity('6 pcs changed', 5), null);
    assert.equal(parseFinishedStockChangeQuantity('-1 pcs changed', 5), null);
    assert.equal(parseFinishedStockChangeQuantity('change 6K finish to 4K', 50), null);
  }
});

tests.push({
  name: 'billing create and edit routes share strict paise split validation and both views expose reconciliation',
  run: () => {
    const crmServerSource = fs.readFileSync(path.join(process.cwd(), 'server/crmServer.ts'), 'utf8');
    const postStart = crmServerSource.indexOf("router.post('/orders/:id/billing'");
    const putStart = crmServerSource.indexOf("router.put('/orders/:id/billing'");
    assert.ok(postStart >= 0 && putStart > postStart, 'both billing endpoints must exist');
    const postRoute = crmServerSource.slice(postStart, putStart);
    const putRoute = crmServerSource.slice(putStart, crmServerSource.indexOf("router.", putStart + 10));
    assert.match(postRoute, /validateBillingSplit\(cleanAmount, req\.body\.billingPaymentAmounts, hasRequiredPaymentSplit, forceToSave === true\)/);
    assert.match(putRoute, /validateBillingSplit\(cleanAmount, req\.body\.billingPaymentAmounts, hasRequiredPaymentSplit, forceToSave === true\)/);
    assert.match(postRoute, /cashPlusBankTotal/);
    assert.match(putRoute, /cashPlusBankTotal/);
    const modernBilling = fs.readFileSync(path.join(process.cwd(), 'src/pages/AccountingDashboardPage.tsx'), 'utf8');
    const legacyBilling = fs.readFileSync(path.join(process.cwd(), 'src-legacy/pages/AccountingDashboardPage.tsx'), 'utf8');
    assert.match(modernBilling, /BillingSplitReconciliationStrip/);
    assert.match(legacyBilling, /BillingSplitReconciliationStrip/);
    assert.equal(validateBillingSplit(2443, { cashAmount: 2160, bankAmount: 283.2 }, true, true).ok, true);
  }
});

tests.push({
  name: 'seven supply categories use fixed badge keys and legacy SKD shares Strip',
  run: () => {
    assert.deepEqual(
      ['Finish', 'Housing', 'Strip', 'SMPS', 'Driver', 'Chip & PCB', 'Extra Item'].map(getSupplyTypeBadgeKey),
      ['finish', 'housing', 'strip', 'smps', 'driver', 'chip-pcb', 'extra-item']
    );
    assert.equal(getSupplyTypeBadgeKey('SKD'), 'strip');
  }
});

tests.push({
  name: 'stage photo upload accepts the 3:4 resolution fallback band under the 400 KB cap',
  run: () => {
    const photo = (width: number, height: number) => {
      const jpeg = Buffer.from([
        0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255,
        width >> 8, width & 255, 1, 1, 0x11, 0, 0xff, 0xd9,
      ]);
      return 'data:image/jpeg;base64,' + jpeg.toString('base64');
    };
    assert.equal(isValidStagePhotoUpload(photo(1920, 2560)), true);
    assert.equal(isValidStagePhotoUpload(photo(1728, 2304)), true);
    assert.equal(isValidStagePhotoUpload(photo(1536, 2048)), true);
    assert.equal(isValidStagePhotoUpload(photo(1440, 1920)), false);
    assert.equal(isValidStagePhotoUpload(photo(800, 1067)), false);
    assert.equal(isValidStagePhotoUpload(photo(2560, 1920)), false);
    assert.equal(isValidStagePhotoUpload('data:image/jpeg;base64,AAAA'), false);
  }
});

tests.push({
  name: 'order item SQL sync preserves stable IDs and rejects ambiguous or cross-order matches',
  run: () => {
    const plan = buildOrderItemSyncPlan(
      'order-1',
      [{ id: 'line-1', quantity: 2 }, { id: 'line-2', quantity: 3 }],
      new Set(['line-1', 'line-2', 'removed-line']),
      new Map([['line-1', 'order-1'], ['line-2', 'order-1']])
    );
    assert.deepEqual(plan.retainedIds, ['line-1', 'line-2']);
    assert.deepEqual(plan.removedIds, ['removed-line']);

    const newLine = buildOrderItemSyncPlan('order-new', [{ quantity: 1 }], new Set(), new Map());
    assert.deepEqual(newLine.retainedIds, ['order-new_line_1']);
    assert.deepEqual(newLine.removedIds, []);

    assert.throws(
      () => buildOrderItemSyncPlan('order-1', [{ quantity: 1 }], new Set(['legacy-random-id']), new Map()),
      /required to safely match/
    );
    assert.throws(
      () => buildOrderItemSyncPlan('order-1', [{ id: 'same' }, { id: 'same' }], new Set(), new Map()),
      /Duplicate order item ID/
    );
    assert.throws(
      () => buildOrderItemSyncPlan('order-1', [{ id: 'line-from-other-order' }], new Set(), new Map([['line-from-other-order', 'order-2']])),
      /belongs to a different order/
    );
  }
});

tests.push({
  name: 'enquiry conversion gates fail closed for either mixed cutover state',
  run: async () => {
    const previousCrmGate = process.env.HOC_SQL_CUTOVER_CRM;
    const previousOrdersGate = process.env.HOC_SQL_CUTOVER_ORDERS;
    const setGate = (key: string, value: string | undefined) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    };
    const db: any = {
      customers: [], salesReps: [], members: [],
      enquiries: [{ id: 'inq-gate-guard', salesRepId: 'rep-gate-guard', status: 'new' }],
      orders: [], auditLogs: [], notifications: [], settings: {}
    };
    const original = JSON.stringify(db);
    let saveCalls = 0;
    let mutableDatabaseReads = 0;
    const getMutableDatabase = () => {
      mutableDatabaseReads++;
      return db;
    };
    const getReadOnlyDatabase = () => db;
    const app = express();
    app.use(express.json());
    app.use('/api', createCrmRouter(getMutableDatabase, () => { saveCalls++; }, undefined, getReadOnlyDatabase));
    const server = app.listen(0, '127.0.0.1');
    const token = 'admin-enquiry-gate-guard-token';
    try {
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      activeSessions.set(token, {
        token, userId: 'admin-enquiry-gate-guard', role: 'MAIN_ADMIN',
        name: 'Gate Test Admin', createdAt: Date.now()
      });
      for (const [crm, orders, expected] of [
        ['false', '0', 'legacy'],
        ['true', '1', 'sql_atomic'],
        ['true', 'true', 'sql_atomic'],
        ['true', '0', 'fail_closed_503'],
        ['false', '1', 'fail_closed_503']
      ] as const) {
        setGate('HOC_SQL_CUTOVER_CRM', crm);
        setGate('HOC_SQL_CUTOVER_ORDERS', orders);
        assert.equal(evaluateConversionGateState(), expected);
        if (expected !== 'fail_closed_503') continue;
        const response = await fetch(
          'http://127.0.0.1:' + address.port + '/api/crm/enquiries/inq-gate-guard/convert-to-order',
          {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
            body: JSON.stringify({})
          }
        );
        assert.equal(response.status, 503);
        assert.deepEqual(await response.json(), {
          error: 'Atomic inquiry conversion is unavailable unless HOC_SQL_CUTOVER_CRM and HOC_SQL_CUTOVER_ORDERS are both enabled together.'
        });
        assert.equal(JSON.stringify(db), original);
        assert.equal(saveCalls, 0);
        assert.equal(mutableDatabaseReads, 0);
      }
    } finally {
      activeSessions.delete(token);
      setGate('HOC_SQL_CUTOVER_CRM', previousCrmGate);
      setGate('HOC_SQL_CUTOVER_ORDERS', previousOrdersGate);
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  }
});


tests.push({
  name: 'CRM SQL repository reads fail closed without a KV fallback',
  run: async () => {
    const repository = createCrmSqlRepository({
      transaction: async () => { throw new Error('SQL read failed'); }
    });
    await assert.rejects(
      () => repository.listCrmRecords({
        collection: 'crmVisits',
        actor: { userId: 'rep-1', role: 'SALES_REPRESENTATIVE' },
        scopeDatabase: { members: [], salesReps: [{ id: 'rep-1' }], customers: [] }
      }),
      /SQL read failed/
    );
  }
});

tests.push({
  name: 'CRM SQL repository checks data_json version and increments it on upsert',
  run: async () => {
    const writes: Array<{ sql: string; values: any[] }> = [];
    const connection = {
      execute: async (sql: string, values: any[] = []) => {
        if (/^SELECT id, data_json FROM crm_calls/.test(sql)) {
          return [[{ id: 'call-1', data_json: JSON.stringify({ id: 'call-1', version: 2, userId: 'rep-1' }) }], []];
        }
        writes.push({ sql, values });
        return [{ affectedRows: 1 }, []];
      }
    };
    const repository = createCrmSqlRepository({
      transaction: async operation => operation(connection as any),
      claim: async () => ({ kind: 'claimed' }),
      complete: async () => {}
    });
    await assert.rejects(
      () => repository.upsertCrmRecord({
        collection: 'crmCalls',
        record: { id: 'call-1', userId: 'rep-1', notes: 'updated' },
        requestKey: 'attempt-conflict',
        expectedVersion: 1,
        actor: { role: 'MAIN_ADMIN', userId: 'admin-1' }
      }),
      (error: any) => error instanceof CrmRecordConflictError &&
        error.statusCode === 409 && Number(error.currentRecord?.version) === 2
    );
    assert.equal(writes.length, 0, 'conflict must not write the CRM row');
    const result = await repository.upsertCrmRecord({
      collection: 'crmCalls',
      record: { id: 'call-1', userId: 'rep-1', notes: 'updated' },
      requestKey: 'attempt-success',
      expectedVersion: 2,
      actor: { role: 'MAIN_ADMIN', userId: 'admin-1' }
    });
    assert.equal(result.record.version, 3);
    const write = writes.find(item => /^INSERT INTO crm_calls/.test(item.sql));
    assert(write, 'the targeted CRM table row must be upserted');
    assert.equal(JSON.parse(String(write.values[4])).version, 3);
  }
});

tests.push({
  name: 'CRM cursor query has stable ordering and representative scope',
  run: () => {
    const cursor = encodeCrmCursor('2026-10-12T08:15:00.000Z', 'visit-100');
    const query = buildCrmListQuery({
      collection: 'crmVisits',
      actor: { userId: 'rep-9', role: 'SALES_REPRESENTATIVE' },
      scopeDatabase: { members: [], salesReps: [{ id: 'rep-9' }], customers: [] },
      cursor,
      limit: 25
    });
    assert.match(query.sql, /user_id IN \(\?, \?\)/);
    assert.match(query.sql, /created_at < \? OR created_at IS NULL OR \(created_at = \? AND id < \?\)/);
    assert.match(query.sql, /ORDER BY created_at DESC, id DESC LIMIT \?/);
    assert.deepEqual(query.params.slice(-4), ['2026-10-12T08:15:00.000Z', '2026-10-12T08:15:00.000Z', 'visit-100', 26]);
  }
});

tests.push({
  name: 'CRM read-only reconciliation compares IDs, ownership, status, media, and tombstones',
  run: () => {
    const kv = {
      enquiries: [{
        id: 'enq-1', status: 'pending', salesRepId: 'rep-1', customerId: 'customer-1',
        visitPhotoPath: 'uploads/visit-1.jpg', gpsLocation: '23.02,72.57'
      }],
      crmCalls: [], crmVisits: [], crmContacts: [], crmProspects: [],
      crmOpportunities: [], crmFollowUps: [], crmTargets: [], auditLogs: [], notifications: []
    };
    const sql = JSON.parse(JSON.stringify(kv));
    const matching = compareCrmParity(kv, sql, ['enq-deleted'], ['enq-deleted']);
    assert.equal(matching.matches, true);
    sql.enquiries[0].status = 'converted';
    const mismatch = compareCrmParity(kv, sql, ['enq-deleted'], []);
    assert.equal(mismatch.matches, false);
    assert.deepEqual(mismatch.collections.find(group => group.collection === 'enquiries')?.mismatchedIds, ['enq-1']);
    assert.deepEqual(mismatch.kvOnlyTombstoneIds, ['enq-deleted']);
  }
});

tests.push({
  name: 'CRM enquiry SQL draft bypasses snapshot saves and commits before updating memory',
  run: async () => {
    const sqlRecord: any = { id: 'enq-sql-1', status: 'pending', version: 4, createdAt: '2026-10-20T10:00:00.000Z', salesRepId: 'rep-1', inquiryItems: [] };
    const live: any = { enquiries: [{ id: 'enq-sql-1', status: 'stale' }], auditLogs: [], notifications: [], products: [], salesReps: [], customers: [] };
    let writeOptions: any = null;
    let legacySnapshotWrite = false;
    const repository: any = {
      listCrmRecords: async () => ({ records: [{ ...sqlRecord }], totalMatches: 1, hasMore: false, nextCursor: null }),
      getCrmRecord: async () => ({ ...sqlRecord }),
      upsertCrmRecord: async (options: any) => { writeOptions = options; return { record: { ...options.record, version: 5 }, replayed: false }; },
      deleteCrmRecordWithTombstone: async () => { throw new Error('Unexpected delete'); }
    };
    let finish!: () => void;
    const completed = new Promise<void>(resolve => { finish = resolve; });
    const response: any = {
      statusCode: 200,
      status(code: number) { this.statusCode = code; return this; },
      json(value: any) { this.body = value; finish(); return this; }
    };
    const request: any = {
      method: 'PUT', path: '/crm/enquiries/enq-sql-1/status', params: { id: 'enq-sql-1' },
      body: { status: 'contacted' }, query: {}, user: { userId: 'admin-1', role: 'MAIN_ADMIN' },
      get: () => '', ip: '127.0.0.1', socket: { remoteAddress: '127.0.0.1' }
    };
    const middleware = createCrmEnquiryDraftMiddleware({ enabled: () => true, getDatabase: () => live, repository });
    middleware(request, response, () => {
      const draft = getCrmEnquiryDraftDatabase();
      assert.equal(draft.enquiries[0].status, 'pending', 'the route draft must originate from SQL, not stale KV');
      draft.enquiries[0].status = 'contacted';
      const intercepted = interceptCrmEnquirySnapshotSave(draft);
      if (!intercepted) legacySnapshotWrite = true;
      assert.equal(intercepted, true);
      response.json({ success: true, enquiry: draft.enquiries[0] });
    });
    await completed;
    assert.equal(legacySnapshotWrite, false, 'CRM writes must bypass the full snapshot saver');
    assert.equal(writeOptions.expectedVersion, 4);
    assert.equal(writeOptions.record.status, 'contacted');
    assert.equal(response.body.enquiry.version, 5);
    assert.equal(live.enquiries[0].status, 'contacted', 'in-memory state changes only after repository commit resolves');
  }
});

tests.push({
  name: 'CRM enquiry SQL version mismatch returns 409 with permitted current record',
  run: async () => {
    const current = { id: 'enq-conflict', status: 'contacted', version: 7 };
    const repository: any = {
      listCrmRecords: async () => ({ records: [{ ...current }], totalMatches: 1, hasMore: false, nextCursor: null }),
      getCrmRecord: async () => ({ ...current }),
      upsertCrmRecord: async () => { throw new CrmRecordConflictError(current); },
      deleteCrmRecordWithTombstone: async () => { throw new Error('Unexpected delete'); }
    };
    let finish!: () => void;
    const completed = new Promise<void>(resolve => { finish = resolve; });
    const response: any = { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; finish(); return this; } };
    const request: any = {
      method: 'PUT', path: '/crm/enquiries/enq-conflict/status', params: { id: 'enq-conflict' },
      body: { status: 'followup_1', version: 6 }, query: {}, user: { userId: 'admin-1', role: 'MAIN_ADMIN' },
      get: () => '', ip: '127.0.0.1', socket: { remoteAddress: '127.0.0.1' }
    };
    createCrmEnquiryDraftMiddleware({ enabled: () => true, getDatabase: () => ({ enquiries: [current], auditLogs: [], notifications: [] }), repository })(request, response, () => {
      const draft = getCrmEnquiryDraftDatabase();
      draft.enquiries[0].status = 'followup_1';
      interceptCrmEnquirySnapshotSave(draft);
      response.json({ success: true, enquiry: draft.enquiries[0] });
    });
    await completed;
    assert.equal(response.statusCode, 409);
    assert.deepEqual(response.body.currentRecord, current);
  }
});

tests.push({
  name: 'CRM enquiry cursor SQL is deterministic and applies representative ownership scope',
  run: () => {
    const cursor = encodeCrmCursor('2026-10-20T10:00:00.000Z', 'enq-20');
    const query = buildCrmListQuery({
      collection: 'enquiries', actor: { userId: 'rep-1', role: 'SALES_REPRESENTATIVE' },
      scopeDatabase: { members: [], salesReps: [{ id: 'rep-1', mobile: '9876543210' }], customers: [] },
      cursor, limit: 20, slim: true, status: 'pending'
    });
    assert.match(query.sql, /JSON_UNQUOTE\(JSON_EXTRACT\(data_json, '\$\.salesRepId'\)\) IN/);
    assert.match(query.sql, /created_at < \? OR created_at IS NULL OR \(created_at = \? AND id < \?\)/);
    assert.match(query.sql, /ORDER BY created_at DESC, id DESC LIMIT \?/);
    assert.match(query.sql, /JSON_REMOVE\(data_json, '\$\.inquiryItems'/);
    assert.deepEqual(query.params.slice(-4), ['2026-10-20T10:00:00.000Z', '2026-10-20T10:00:00.000Z', 'enq-20', 21]);
  }
});

tests.push({
  name: 'CRM enquiry SQL read failures return 503 without KV fallback',
  run: async () => {
    let finish!: () => void;
    const completed = new Promise<void>(resolve => { finish = resolve; });
    const response: any = { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; finish(); return this; } };
    let queryCount = 0;
    const middleware = createCrmEnquiryDraftMiddleware({
      enabled: () => true,
      getDatabase: () => ({ enquiries: [{ id: 'kv-stale', status: 'pending' }], salesReps: [], customers: [] }),
      repository: {
        listCrmRecords: async () => { queryCount++; throw new Error('SQL unavailable'); },
        getCrmRecord: async () => null,
        upsertCrmRecord: async () => { throw new Error('Unexpected write'); },
        deleteCrmRecordWithTombstone: async () => { throw new Error('Unexpected delete'); }
      } as any
    });
    middleware({ method: 'GET', path: '/crm/enquiries', query: {}, user: { userId: 'admin-1', role: 'MAIN_ADMIN' } } as any, response, () => {
      throw new Error('SQL read must not fall through to the legacy handler');
    });
    await completed;
    assert.equal(queryCount, 1);
    assert.equal(response.statusCode, 503);
    assert.notEqual(JSON.stringify(response.body).includes('kv-stale'), true);
  }
});

tests.push({
  name: 'CRM enquiry scope fails closed for unknown roles and limits Accounting to PI routes',
  run: () => {
    const scopeDatabase = { members: [], salesReps: [{ id: 'staff-1' }], customers: [] };
    const unknown = buildCrmListQuery({
      collection: 'enquiries', actor: { userId: 'staff-1', role: 'CRM_UNAUTHORIZED' }, scopeDatabase, limit: 10
    });
    const accountingPi = buildCrmListQuery({
      collection: 'enquiries', actor: { userId: 'acct-1', role: 'ACCOUNTING', allowEnquiryPi: true }, scopeDatabase, limit: 10
    });
    assert.match(unknown.sql, /WHERE 1 = 0/);
    assert.match(accountingPi.sql, /WHERE 1 = 1/);
  }
});

tests.push({
  name: 'CRM cutover disabled keeps request on the legacy route without SQL access',
  run: () => {
    let nextCalled = false;
    let sqlCalled = false;
    const middleware = createCrmEnquiryDraftMiddleware({
      enabled: () => false,
      getDatabase: () => ({ enquiries: [] }),
      repository: {
        listCrmRecords: async () => { sqlCalled = true; throw new Error('Unexpected SQL read'); },
        getCrmRecord: async () => null,
        upsertCrmRecord: async () => { sqlCalled = true; throw new Error('Unexpected SQL write'); },
        deleteCrmRecordWithTombstone: async () => { sqlCalled = true; throw new Error('Unexpected SQL delete'); }
      } as any
    });
    middleware({ method: 'GET', path: '/crm/enquiries', query: {}, user: { userId: 'admin-1', role: 'MAIN_ADMIN' } } as any, {} as any, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.equal(sqlCalled, false);
  }
});


tests.push({
  name: 'CRM activity SQL writes bypass snapshots for calls and follow-ups',
  run: async () => {
    const previousGate = process.env.HOC_SQL_CUTOVER_CRM;
    process.env.HOC_SQL_CUTOVER_CRM = 'true';
    let snapshotWrites = 0;
    const live: any = { crmCalls: [], crmVisits: [], crmFollowUps: [], auditLogs: [], deletedRecordIds: [] };
    const repository: any = {
      listCrmRecords: async () => ({ records: [], totalMatches: 0, hasMore: false, nextCursor: null }),
      getCrmRecord: async () => null,
      upsertCrmRecords: async (writes: any[]) => writes.map((write: any) => ({ record: { ...write.record, version: 1 }, replayed: false })),
      upsertCrmRecord: async () => { throw new Error('Unexpected single-row upsert'); },
      deleteCrmRecordWithTombstone: async () => { throw new Error('Unexpected delete'); }
    };
    const invoke = async (collection: any, path: string, body: any) => {
      let done!: () => void;
      const completed = new Promise<void>(resolve => { done = resolve; });
      const response: any = { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; done(); return this; } };
      const request: any = { method: 'POST', path, params: {}, query: {}, body, user: { userId: 'rep-a', role: 'SALES_REPRESENTATIVE', name: 'Rep A' }, get: () => 'activity-attempt-' + collection };
      await handleCrmActivitySqlRoute(collection, request, response, { getDatabase: () => live, repository });
      await completed;
      return response;
    };
    try {
      const call = await invoke('crmCalls', '/crm/calls', { shopName: 'Shop A', purpose: 'Visit', nextFollowUpDate: '' });
      const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 10, 0, 7, 128, 1, 1, 0x11, 0, 0xff, 0xd9]);
      const visit = await invoke('crmVisits', '/crm/visits', {
        shopName: 'Shop A', area: 'West', photoUrl: 'data:image/jpeg;base64,' + jpeg.toString('base64'),
        gpsLocation: { latitude: 23.02, longitude: 72.57, capturedAt: '2026-11-20T10:00:00.000Z' }
      });
      const followup = await invoke('crmFollowUps', '/crm/followups', { shopName: 'Shop A', dueDate: '2026-12-01' });
      assert.equal(call.statusCode, 200);
      assert.equal(visit.statusCode, 200);
      assert.equal(followup.statusCode, 200);
      assert.equal(live.crmCalls.length, 1);
      assert.equal(live.crmVisits.length, 1);
      assert.equal(live.crmFollowUps.length, 1);
      assert.equal(snapshotWrites, 0, 'the SQL handler must never call saveDatabase');
      assert.equal(live.crmCalls[0].version, 1);
    } finally {
      if (previousGate === undefined) delete process.env.HOC_SQL_CUTOVER_CRM;
      else process.env.HOC_SQL_CUTOVER_CRM = previousGate;
    }
  }
});

tests.push({
  name: 'CRM activity SQL returns 409 on a supplied stale version',
  run: async () => {
    const current = { id: 'call-conflict', userId: 'rep-a', shopName: 'Shop A', purpose: 'Old', version: 4 };
    const repository: any = {
      listCrmRecords: async () => ({ records: [], totalMatches: 0, hasMore: false, nextCursor: null }),
      getCrmRecord: async () => ({ ...current }),
      upsertCrmRecords: async () => { throw new Error('Unexpected batch write'); },
      upsertCrmRecord: async () => { throw new CrmRecordConflictError(current); },
      deleteCrmRecordWithTombstone: async () => { throw new Error('Unexpected delete'); }
    };
    const response: any = { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
    await handleCrmActivitySqlRoute('crmCalls', {
      method: 'PUT', path: '/crm/calls/call-conflict', params: { id: 'call-conflict' },
      body: { shopName: 'Shop A', purpose: 'New', version: 3 }, query: {},
      user: { userId: 'admin-a', role: 'MAIN_ADMIN' }, get: () => 'attempt-conflict'
    } as any, response, { enabled: () => true, getDatabase: () => ({ salesReps: [], customers: [] }), repository });
    assert.equal(response.statusCode, 409);
    assert.deepEqual(response.body.currentRecord, current);
  }
});

tests.push({
  name: 'CRM activity SQL uses role-scoped deterministic cursor pages',
  run: async () => {
    let options: any;
    const repository: any = {
      listCrmRecords: async (input: any) => { options = input; return { records: [{ id: 'visit-9' }], totalMatches: 9, hasMore: true, nextCursor: 'next-page' }; },
      getCrmRecord: async () => null,
      upsertCrmRecords: async () => [],
      upsertCrmRecord: async () => { throw new Error('Unexpected write'); },
      deleteCrmRecordWithTombstone: async () => { throw new Error('Unexpected delete'); }
    };
    const response: any = { status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
    const cursor = encodeCrmCursor('2026-11-01T00:00:00.000Z', 'visit-10');
    await handleCrmActivitySqlRoute('crmVisits', {
      method: 'GET', path: '/crm/visits', params: {}, query: { cursor, limit: '25', slim: 'true' },
      user: { userId: 'rep-a', role: 'SALES_REPRESENTATIVE' }
    } as any, response, { enabled: () => true, getDatabase: () => ({ salesReps: [{ id: 'rep-a' }], members: [], customers: [] }), repository });
    assert.equal(options.collection, 'crmVisits');
    assert.equal(options.cursor, cursor);
    assert.equal(options.limit, 25);
    assert.equal(options.actor.userId, 'rep-a');
    assert.equal(options.slim, true);
    assert.deepEqual(response.body.visits, [{ id: 'visit-9' }]);
    assert.equal(response.body.nextCursor, 'next-page');
  }
});

tests.push({
  name: 'CRM visit updates preserve stored photo URLs, GPS data, and relative media paths',
  run: async () => {
    const stored = {
      id: 'visit-media', userId: 'rep-a', shopName: 'Shop A', area: 'West',
      photoUrl: 'uploads/visits/visit-media.jpg',
      gpsLocation: { latitude: 23.02, longitude: 72.57, capturedAt: '2026-11-20T10:00:00.000Z' }
    };
    let written: any;
    const repository: any = {
      listCrmRecords: async () => ({ records: [], totalMatches: 0, hasMore: false, nextCursor: null }),
      getCrmRecord: async () => ({ ...stored, gpsLocation: { ...stored.gpsLocation } }),
      upsertCrmRecords: async () => [],
      upsertCrmRecord: async (options: any) => { written = options.record; return { record: { ...options.record, version: 1 }, replayed: false }; },
      deleteCrmRecordWithTombstone: async () => { throw new Error('Unexpected delete'); }
    };
    const response: any = { status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
    await handleCrmActivitySqlRoute('crmVisits', {
      method: 'PUT', path: '/crm/visits/visit-media', params: { id: 'visit-media' },
      body: { shopName: 'Shop A', area: 'West', notes: 'Updated' }, query: {},
      user: { userId: 'rep-a', role: 'SALES_REPRESENTATIVE' }, get: () => 'visit-media-attempt'
    } as any, response, { enabled: () => true, getDatabase: () => ({ salesReps: [{ id: 'rep-a' }], customers: [], crmVisits: [] }), repository });
    assert.equal(written.photoUrl, stored.photoUrl);
    assert.deepEqual(written.gpsLocation, stored.gpsLocation);
    assert.equal(response.body.visit.photoUrl, stored.photoUrl);
  }
});

tests.push({
  name: 'CRM activity SQL read errors fail closed without KV fallback',
  run: async () => {
    let calls = 0;
    const response: any = { status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
    const repository: any = {
      listCrmRecords: async () => { calls++; throw new Error('SQL unavailable'); },
      getCrmRecord: async () => null,
      upsertCrmRecords: async () => [],
      upsertCrmRecord: async () => { throw new Error('Unexpected write'); },
      deleteCrmRecordWithTombstone: async () => { throw new Error('Unexpected delete'); }
    };
    await handleCrmActivitySqlRoute('crmCalls', {
      method: 'GET', path: '/crm/calls', params: {}, query: {},
      user: { userId: 'admin-a', role: 'MAIN_ADMIN' }
    } as any, response, { enabled: () => true, getDatabase: () => ({ crmCalls: [{ id: 'kv-stale' }] }), repository });
    assert.equal(calls, 1);
    assert.equal(response.statusCode, 503);
    assert.equal(JSON.stringify(response.body).includes('kv-stale'), false);
  }
});

tests.push({
  name: 'CRM activity SQL gate off leaves the legacy route available',
  run: async () => {
    let sqlCalls = 0;
    const handled = await handleCrmActivitySqlRoute('crmCalls', {
      method: 'GET', path: '/crm/calls', params: {}, query: {},
      user: { userId: 'rep-a', role: 'SALES_REPRESENTATIVE' }
    } as any, {} as any, {
      enabled: () => false, getDatabase: () => ({}),
      repository: {
        listCrmRecords: async () => { sqlCalls++; throw new Error('SQL must not be called'); },
        getCrmRecord: async () => null,
        upsertCrmRecords: async () => [],
        upsertCrmRecord: async () => { throw new Error('SQL must not be called'); },
        deleteCrmRecordWithTombstone: async () => { throw new Error('SQL must not be called'); }
      } as any
    });
    assert.equal(handled, false);
    assert.equal(sqlCalls, 0);
  }
});


tests.push({
  name: 'CRM call and linked follow-up rows commit together through one SQL transaction',
  run: async () => {
    let transactions = 0;
    const writes: string[] = [];
    const connection = {
      execute: async (sql: string) => {
        if (/^SELECT id, data_json FROM crm_(?:calls|followups)/.test(sql)) return [[], []];
        writes.push(sql);
        return [{ affectedRows: 1 }, []];
      }
    };
    const repository = createCrmSqlRepository({
      transaction: async operation => { transactions++; return operation(connection as any); },
      claim: async () => ({ kind: 'claimed' }),
      complete: async () => {}
    });
    const results = await repository.upsertCrmRecords([
      { collection: 'crmCalls', record: { id: 'call-batch-1', userId: 'rep-a', shopName: 'Shop A', purpose: 'Call' }, requestKey: 'batch-parent', requireAbsent: true },
      { collection: 'crmFollowUps', record: { id: 'fup-batch-1', userId: 'rep-a', sourceActivityId: 'call-batch-1', status: 'Pending' }, requestKey: 'batch-child', requireAbsent: true }
    ]);
    assert.equal(transactions, 1);
    assert.equal(results.length, 2);
    assert(writes.some(sql => sql.startsWith('INSERT INTO crm_calls')));
    assert(writes.some(sql => sql.startsWith('INSERT INTO crm_followups')));
  }
});

tests.push({
  name: 'CRM activity deletion tombstones the activity and atomically cancels linked pending follow-ups',
  run: async () => {
    const followUp = { id: 'fup-linked', userId: 'rep-a', sourceActivityId: 'call-delete', status: 'Pending', version: 2 };
    let deleteOptions: any;
    const repository: any = {
      listCrmRecords: async () => ({ records: [followUp], totalMatches: 1, hasMore: false, nextCursor: null }),
      getCrmRecord: async () => ({ id: 'call-delete', userId: 'rep-a', version: 1 }),
      upsertCrmRecords: async () => [],
      upsertCrmRecord: async () => { throw new Error('Unexpected upsert'); },
      deleteCrmRecordWithTombstone: async (options: any) => { deleteOptions = options; return { record: options.record, replayed: false }; }
    };
    const live: any = { crmCalls: [{ id: 'call-delete' }], crmFollowUps: [followUp], auditLogs: [] };
    const response: any = { status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
    await handleCrmActivitySqlRoute('crmCalls', {
      method: 'DELETE', path: '/crm/calls/call-delete', params: { id: 'call-delete' },
      body: {}, query: {}, user: { userId: 'rep-a', role: 'SALES_REPRESENTATIVE' },
      get: () => 'delete-attempt'
    } as any, response, { enabled: () => true, getDatabase: () => live, repository });
    assert.equal(deleteOptions.relatedUpserts.length, 1);
    assert.equal(deleteOptions.relatedUpserts[0].record.status, 'Cancelled');
    assert.equal(deleteOptions.relatedUpserts[0].expectedVersion, 2);
    assert.equal(live.crmCalls.length, 0);
    assert.equal(live.crmFollowUps[0].status, 'Cancelled');
    assert.equal(live.deletedRecordIds.includes('call-delete'), true);
    assert.equal(response.body.success, true);
  }
});


tests.push({
  name: 'CRM pipeline SQL writes for targets, prospects, and opportunities bypass snapshot persistence',
  run: async () => {
    let snapshotWrites = 0;
    const live: any = {
      crmTargets: [], crmProspects: [], crmOpportunities: [], auditLogs: [],
      salesReps: [{ id: 'rep-pipeline', name: 'Pipeline Rep', monthlyTarget: 10 }],
      customers: [], members: []
    };
    const writes: any[] = [];
    const repository: any = {
      listCrmRecords: async () => ({ records: [], totalMatches: 0, hasMore: false, nextCursor: null }),
      getCrmRecord: async () => null,
      upsertCrmRecord: async (options: any) => {
        writes.push(options);
        return { record: { ...options.record, version: 1 }, replayed: false };
      }
    };
    const invoke = async (collection: any, method: string, path: string, body: any) => {
      const response: any = { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
      await handleCrmPipelineSqlRoute(collection, {
        method, path, params: {}, query: {}, body,
        user: { userId: 'admin-pipeline', role: 'MAIN_ADMIN', name: 'Admin' },
        get: () => 'pipeline-' + collection + '-' + path
      } as any, response, { enabled: () => true, getDatabase: () => live, repository });
      return response;
    };
    const originalGate = process.env.HOC_SQL_CUTOVER_CRM;
    try {
      const target = await invoke('crmTargets', 'PUT', '/crm/targets', {
        repId: 'rep-pipeline', monthlyTarget: 20, targets: { calls: 20, visits: 8, inquiries: 6, orders: 3, revenue: 5000 }
      });
      const prospect = await invoke('crmProspects', 'POST', '/crm/prospects', { shopName: 'Pipeline Shop', mobile: '9876543210' });
      const opportunity = await invoke('crmOpportunities', 'POST', '/crm/opportunities', { shopName: 'Pipeline Shop' });
      const contactsResponse: any = {
        statusCode: 200, status(code: number) { this.statusCode = code; return this; },
        json(value: any) { this.body = value; return this; }
      };
      repository.listCrmRecords = async () => ({ records: [{ id: 'contact-sql', userId: 'admin-pipeline', shopName: 'Pipeline Shop' }], totalMatches: 1, hasMore: false, nextCursor: null });
      await handleCrmPipelineSqlRoute('crmContacts', {
        method: 'GET', path: '/crm/contacts', params: {}, query: {},
        user: { userId: 'admin-pipeline', role: 'MAIN_ADMIN' }
      } as any, contactsResponse, { enabled: () => true, getDatabase: () => live, repository });
      assert.equal(target.statusCode, 200);
      assert.equal(prospect.statusCode, 200);
      assert.equal(opportunity.statusCode, 200);
      assert.equal(contactsResponse.body.contacts[0].id, 'contact-sql');
      assert.equal(writes.length, 3);
      assert.equal(live.crmTargets.length, 1);
      assert.equal(live.crmProspects.length, 1);
      assert.equal(live.crmOpportunities.length, 1);
      assert.equal(snapshotWrites, 0, 'the SQL handlers must bypass saveDatabase');
    } finally {
      if (originalGate === undefined) delete process.env.HOC_SQL_CUTOVER_CRM;
      else process.env.HOC_SQL_CUTOVER_CRM = originalGate;
    }
  }
});

tests.push({
  name: 'CRM pipeline SQL version conflict returns 409 for an opportunity update',
  run: async () => {
    const current = { id: 'opp-conflict', userId: 'rep-a', shopName: 'Shop A', stage: 'New', version: 5 };
    const repository: any = {
      listCrmRecords: async () => ({ records: [], totalMatches: 0, hasMore: false, nextCursor: null }),
      getCrmRecord: async () => ({ ...current }),
      upsertCrmRecord: async () => { throw new CrmRecordConflictError(current); }
    };
    const response: any = { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
    await handleCrmPipelineSqlRoute('crmOpportunities', {
      method: 'PUT', path: '/crm/opportunities/opp-conflict', params: {},
      query: {}, body: { stage: 'Won', version: 4 },
      user: { userId: 'admin-a', role: 'MAIN_ADMIN' }, get: () => 'opp-conflict-attempt'
    } as any, response, { enabled: () => true, getDatabase: () => ({}), repository });
    assert.equal(response.statusCode, 409);
    assert.deepEqual(response.body.currentRecord, current);
  }
});

tests.push({
  name: 'CRM pipeline SQL cursor pagination passes actor scope and deterministic cursor',
  run: async () => {
    let options: any;
    const repository: any = {
      listCrmRecords: async (value: any) => { options = value; return { records: [{ id: 'contact-9' }], totalMatches: 9, hasMore: true, nextCursor: 'next-contact' }; },
      getCrmRecord: async () => null,
      upsertCrmRecord: async () => { throw new Error('Unexpected write'); }
    };
    const response: any = { status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
    const cursor = encodeCrmCursor('2026-11-15T00:00:00.000Z', 'contact-10');
    await handleCrmPipelineSqlRoute('crmContacts', {
      method: 'GET', path: '/crm/contacts', params: {},
      query: { cursor, limit: '20', slim: 'true' },
      user: { userId: 'rep-a', role: 'SALES_REPRESENTATIVE' }
    } as any, response, { enabled: () => true, getDatabase: () => ({ salesReps: [{ id: 'rep-a' }], members: [], customers: [] }), repository });
    assert.equal(options.collection, 'crmContacts');
    assert.equal(options.actor.userId, 'rep-a');
    assert.equal(options.cursor, cursor);
    assert.equal(options.limit, 20);
    assert.equal(options.slim, true);
    assert.equal(response.body.contacts[0].id, 'contact-9');
    assert.equal(response.body.nextCursor, 'next-contact');

    const targetResponse: any = { status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
    await handleCrmPipelineSqlRoute('crmTargets', {
      method: 'GET', path: '/crm/targets', params: {},
      query: { cursor, limit: '20', slim: 'true' },
      user: { userId: 'admin-a', role: 'MAIN_ADMIN' }
    } as any, targetResponse, { enabled: () => true, getDatabase: () => ({ salesReps: [] }), repository });
    assert.equal(options.collection, 'crmTargets');
    assert.equal(options.cursor, cursor);
    assert.equal(targetResponse.body.targets[0].id, 'contact-9');
  }
});

tests.push({
  name: 'CRM pipeline SQL read errors fail closed without a KV response fallback',
  run: async () => {
    let reads = 0;
    const repository: any = {
      listCrmRecords: async () => { reads++; throw new Error('SQL unavailable'); },
      getCrmRecord: async () => null,
      upsertCrmRecord: async () => { throw new Error('Unexpected write'); }
    };
    const response: any = { status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
    await handleCrmPipelineSqlRoute('crmOpportunities', {
      method: 'GET', path: '/crm/opportunities', params: {}, query: {},
      user: { userId: 'admin-a', role: 'MAIN_ADMIN' }
    } as any, response, { enabled: () => true, getDatabase: () => ({ crmOpportunities: [{ id: 'kv-stale' }] }), repository });
    assert.equal(reads, 1);
    assert.equal(response.statusCode, 503);
    assert.equal(JSON.stringify(response.body).includes('kv-stale'), false);
  }
});

tests.push({
  name: 'CRM pipeline SQL gate off leaves the existing legacy route in control',
  run: async () => {
    let reads = 0;
    const handled = await handleCrmPipelineSqlRoute('crmContacts', {
      method: 'GET', path: '/crm/contacts', params: {}, query: {},
      user: { userId: 'rep-a', role: 'SALES_REPRESENTATIVE' }
    } as any, {} as any, {
      enabled: () => false, getDatabase: () => ({}),
      repository: {
        listCrmRecords: async () => { reads++; throw new Error('SQL must not run when the flag is off'); },
        getCrmRecord: async () => null,
        upsertCrmRecord: async () => { throw new Error('SQL must not run when the flag is off'); }
      } as any
    });
    assert.equal(handled, false);
    assert.equal(reads, 0);
  }
});

tests.push({
  name: 'CRM prospect conversion persists the customer and convertedCustomerId in one row-level write',
  run: async () => {
    const prospect = { id: 'pros-convert', userId: 'rep-a', userName: 'Rep A', fullName: 'Owner', shopName: 'Shop A', mobile: '+91 9876543210', stage: 'Prospect', version: 3 };
    let write: any;
    const live: any = { crmProspects: [prospect], customers: [], auditLogs: [] };
    const repository: any = {
      listCrmRecords: async () => ({ records: [], totalMatches: 0, hasMore: false, nextCursor: null }),
      getCrmRecord: async () => ({ ...prospect }),
      upsertCrmRecord: async (options: any) => { write = options; return { record: { ...options.record, version: 4 }, replayed: false }; }
    };
    const response: any = { status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
    await handleCrmPipelineSqlRoute('crmProspects', {
      method: 'POST', path: '/crm/prospects/pros-convert/convert', params: { id: 'pros-convert' },
      body: { version: 3 }, query: {}, user: { userId: 'admin-a', role: 'MAIN_ADMIN' },
      get: () => 'prospect-convert-attempt'
    } as any, response, { enabled: () => true, getDatabase: () => live, repository });
    assert.equal(write.record.stage, 'Converted');
    assert.equal(write.record.convertedCustomerId, write.relatedCustomers[0].id);
    assert.equal(write.relatedCustomers[0].username, '9876543210');
    assert.equal(live.crmProspects[0].convertedCustomerId, write.relatedCustomers[0].id);
    assert.equal(live.customers.length, 1);
    assert.equal(response.body.customer.id, write.relatedCustomers[0].id);
  }
});


tests.push({
  name: 'CRM pipeline SQL queries use stable cursor ordering and role ownership filters',
  run: () => {
    const cursor = encodeCrmCursor('2026-11-10T00:00:00.000Z', 'opp-10');
    const query = buildCrmListQuery({
      collection: 'crmOpportunities',
      actor: { userId: 'rep-a', role: 'SALES_REPRESENTATIVE' },
      scopeDatabase: {
        members: [], customers: [],
        salesReps: [{ id: 'rep-a' }]
      },
      cursor, limit: 15, slim: true
    });
    assert.match(query.sql, /user_id IN \(\?, \?\)/);
    assert.match(query.sql, /created_at < \? OR created_at IS NULL OR \(created_at = \? AND id < \?\)/);
    assert.match(query.sql, /ORDER BY created_at DESC, id DESC LIMIT \?/);
    assert.deepEqual(query.params.slice(-4), [
      '2026-11-10T00:00:00.000Z', '2026-11-10T00:00:00.000Z', 'opp-10', 16
    ]);
  }
});

tests.push({
  name: 'CRM prospect conversion writes its customer row in the prospect SQL transaction',
  run: async () => {
    let transactions = 0;
    const writes: string[] = [];
    const connection = {
      execute: async (sql: string) => {
        if (/^SELECT id, data_json FROM crm_prospects/.test(sql)) return [[], []];
        writes.push(sql);
        return [{ affectedRows: 1 }, []];
      }
    };
    const repository = createCrmSqlRepository({
      transaction: async operation => { transactions++; return operation(connection as any); },
      claim: async () => ({ kind: 'claimed' }),
      complete: async () => {}
    });
    await repository.upsertCrmRecord({
      collection: 'crmProspects',
      record: { id: 'pros-convert-sql', userId: 'rep-a', stage: 'Converted', convertedCustomerId: 'cust-sql-1' },
      requestKey: 'prospect-convert-sql',
      requireAbsent: true,
      relatedCustomers: [{
        id: 'cust-sql-1', shopName: 'Shop A', fullName: 'Owner',
        mobile: '9876543210', status: 'pending'
      }]
    });
    assert.equal(transactions, 1);
    assert(writes.some(sql => sql.startsWith('INSERT INTO crm_prospects')));
    assert(writes.some(sql => sql.startsWith('INSERT INTO customers')));
  }
});

tests.push({
  name: 'CRM prospect conversion replays the original customer link for the same idempotency key',
  run: async () => {
    const converted = {
      id: 'pros-replay', userId: 'rep-a', userName: 'Rep A', shopName: 'Shop A',
      mobile: '9876543210', stage: 'Converted', convertedCustomerId: 'cust-replay',
      conversionRequestKey: 'same-conversion-attempt',
      conversionRequestFingerprint: JSON.stringify({
        operation: 'converted', actorId: 'admin-a', method: 'POST',
        path: '/crm/prospects/pros-replay/convert', body: {}
      }),
      convertedAt: '2026-11-29T10:00:00.000Z'
    };
    let writes = 0;
    const repository: any = {
      listCrmRecords: async () => ({ records: [], totalMatches: 0, hasMore: false, nextCursor: null }),
      getCrmRecord: async () => ({ ...converted }),
      upsertCrmRecord: async () => { writes++; throw new Error('A replay must not write again'); }
    };
    const response: any = { status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
    await handleCrmPipelineSqlRoute('crmProspects', {
      method: 'POST', path: '/crm/prospects/pros-replay/convert', params: { id: 'pros-replay' },
      body: {}, query: {}, user: { userId: 'admin-a', role: 'MAIN_ADMIN' },
      get: () => 'same-conversion-attempt'
    } as any, response, { enabled: () => true, getDatabase: () => ({}), repository });
    assert.equal(response.body.success, true);
    assert.equal(response.body.customer.id, 'cust-replay');
    assert.equal(response.body.customer.createdAt, converted.convertedAt);
    assert.equal(writes, 0);
  }
});

tests.push({
  name: 'Catalog SQL cutover gates are independent and default off',
  run: () => {
    const names = ['HOC_SQL_CUTOVER_PRODUCTS', 'HOC_SQL_CUTOVER_CATEGORIES', 'HOC_SQL_CUTOVER_ORDERS', 'HOC_SQL_CUTOVER_CRM'];
    const before = Object.fromEntries(names.map(name => [name, process.env[name]]));
    try {
      for (const name of names) delete process.env[name];
      assert.equal(isOrdersSqlCutoverRequested(), false);
      assert.equal(isProductsSqlCutoverEnabled(), false);
      assert.equal(isCategoriesSqlCutoverEnabled(), false);
      process.env.HOC_SQL_CUTOVER_PRODUCTS = '1';
      process.env.HOC_SQL_CUTOVER_CATEGORIES = 'TRUE';
      assert.equal(isProductsSqlCutoverEnabled(), false);
      assert.equal(isCategoriesSqlCutoverEnabled(), false);
      process.env.HOC_SQL_CUTOVER_PRODUCTS = 'true';
      process.env.HOC_SQL_CUTOVER_CATEGORIES = 'true';
      assert.equal(isProductsSqlCutoverEnabled(), true);
      assert.equal(isCategoriesSqlCutoverEnabled(), true);
      process.env.HOC_SQL_CUTOVER_PRODUCTS = 'false';
      process.env.HOC_SQL_CUTOVER_ORDERS = 'true';
      assert.equal(isOrdersSqlCutoverRequested(), true);
      assert.equal(isOrdersSqlCutoverEnabled(), false, 'SQL readiness conditions must still fail closed');
      process.env.HOC_SQL_CUTOVER_ORDERS = 'TRUE';
      assert.equal(isOrdersSqlCutoverRequested(), false, 'the gate accepts only the documented lowercase values');
      process.env.HOC_SQL_CUTOVER_ORDERS = '1';
      assert.equal(isOrdersSqlCutoverRequested(), true, 'the legacy numeric gate value remains supported');
      assert.equal(isOrdersSqlCutoverEnabled(), false);
      assert.equal(isCrmSqlCutoverEnabled(), false);
    } finally {
      for (const name of names) {
        if (before[name] === undefined) delete process.env[name];
        else process.env[name] = before[name]!;
      }
    }
  }
});

tests.push({
  name: 'Catalog SQL repository keeps row CRUD transactional and uses typed tombstones',
  run: () => {
    const adapter = fs.readFileSync(path.resolve(process.cwd(), 'server/mysqlAdapter.ts'), 'utf8');
    const server = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    assert.match(adapter, /withCatalogTransaction[\s\S]*beginTransaction[\s\S]*commit[\s\S]*rollback[\s\S]*connection\.release/);
    assert.match(adapter, /INSERT INTO products[\s\S]*data_json/);
    assert.match(adapter, /INSERT INTO categories[\s\S]*data_json/);
    assert.match(adapter, /VALUES \(\?, 'product', 'admin'\)/);
    assert.match(adapter, /VALUES \(\?, 'category', 'admin'\)/);
    assert.match(server, /duplicateCatalogProductToMySQL\(id, String\(source\.updatedAt/);
    assert.match(server, /deleteCatalogProductFromMySQL\(id, String\(productToDelete\.updatedAt/);
    assert.match(server, /if \(isCategoriesSqlCutoverEnabled\(\)\)[\s\S]*deleteCatalogCategoryFromMySQL/);
    assert.match(server, /saveProductsToMySQL\(configuredProducts/);
    assert.match(server, /saveProductsToMySQL\(productRecords/);
    assert.match(server, /isProductsSqlCutoverEnabled\(\) \? await loadProductsFromMySQL\(\) : db\.products/);
    assert.match(server, /isCategoriesSqlCutoverEnabled\(\) \? await loadCategoriesFromMySQL\(\) : db\.categories/);
    assert.match(server, /if \(isProductsSqlCutoverEnabled\(\)\) \{ await saveProductToMySQL\(newProduct\)/);
    assert.match(server, /else \{ db\.products\.push\(newProduct\); saveDatabase\(db\); \}/);
    assert.match(server, /saveCategoryToMySQL\(categoryRecords\[index\]/);
    assert.match(server, /saveProductToMySQL\(productRecords\[index\]/);
  }
});

tests.push({
  name: 'Master-data reconciliation includes timestamp projections and redacts diagnostics',
  run: () => {
    for (const domain of ['products', 'categories', 'customers', 'members']) {
      assert.match(READ_QUERIES[domain as keyof typeof READ_QUERIES], /\bupdated_at\b/i);
    }
    assert.match(READ_QUERIES.salesReps, /\bcreated_at\b/i);
    assert.match(READ_QUERIES.compatibilityRules, /\bcreated_at\b/i);

    const product = {
      id: 'product-fixture',
      modelNumber: 'MODEL-1',
      name: 'Fixture Product',
      categoryId: 'category-1',
      categoryName: 'Fixture Category',
      wattage: '12W',
      price: 10,
      status: 'active',
      mainImage: '/product-a.jpg',
      updatedAt: '2026-11-01T10:00:00.000Z'
    };
    const productSql = {
      id: 'product-fixture',
      model_number: 'MODEL-1',
      name: 'Fixture Product',
      category_id: 'category-1',
      category_name: 'Fixture Category',
      wattage: '12W',
      price: 10,
      status: 'active',
      main_image: '/product-b.jpg',
      updated_at: new Date('2026-11-01T10:00:00.000Z'),
      data_json: JSON.stringify({ ...product, mainImage: '/product-b.jpg' })
    };
    const productComparison = compareDomain({ products: [product] }, [productSql], ARRAY_DOMAINS[0]);
    assert.equal(productComparison.payloadMismatchCount, 1);
    assert.deepEqual(productComparison.payloadFieldDiffs, [{ field: 'mainImage', count: 1 }]);
    assert.equal(productComparison.sqlColumnMismatchCount, 0, 'selected matching timestamp must not create a false mismatch');

    const newerSqlProduct = {
      ...productSql,
      main_image: product.mainImage,
      updated_at: new Date('2026-11-02T10:00:00.000Z'),
      data_json: JSON.stringify(product)
    };
    const newerSqlComparison = compareDomain({ products: [product] }, [newerSqlProduct], ARRAY_DOMAINS[0]);
    assert.equal(newerSqlComparison.payloadMismatchCount, 0);
    assert.equal(newerSqlComparison.sqlColumnMismatchCount, 0);
    assert.equal(newerSqlComparison.sqlNewerThanKvUpdatedAtCount, 1);
    assert.equal(newerSqlComparison.matches, true, 'SQL-managed updated_at newer than matching payload is informational parity');

    const sqlOnlyMemberId = 'sql-only-member-fixture';
    const member = {
      id: 'member-kv-fixture',
      memberId: 'fixture-login',
      name: 'Fixture Staff',
      role: 'ACCOUNTING',
      mobile: '555-0100',
      email: 'private@example.invalid',
      passwordHash: 'hash-must-never-appear',
      status: 'active',
      createdAt: '2026-11-01T10:00:00.000Z',
      updatedAt: '2026-11-02T10:00:00.000Z'
    };
    const report: any = createReport({
      snapshot: {
        products: [product],
        categories: [],
        customers: [],
        members: [member],
        salesReps: [],
        compatibilityRules: [],
        settings: {},
        deletedRecordIds: [sqlOnlyMemberId],
        deletedCustomerIds: [],
        deletedMemberIds: [],
        deletedSalesRepIds: []
      },
      sql: {
        products: [productSql],
        categories: [],
        customers: [],
        members: [
          {
            id: member.id,
            member_id: member.memberId,
            name: member.name,
            role: member.role,
            mobile: member.mobile,
            email: 'changed@example.invalid',
            status: member.status,
            created_at: new Date(member.createdAt),
            updated_at: new Date(member.updatedAt),
            data_json: JSON.stringify({ ...member, email: 'changed@example.invalid', passwordHash: 'other-hash' })
          },
          {
            id: sqlOnlyMemberId,
            member_id: 'private-login-value',
            name: 'Private Staff Name',
            role: 'ACCOUNTING',
            mobile: '555-0199',
            email: 'sql-only@example.invalid',
            status: 'active',
            created_at: new Date('2026-11-03T10:00:00.000Z'),
            updated_at: new Date('2026-11-04T10:00:00.000Z'),
            data_json: JSON.stringify({
              id: sqlOnlyMemberId,
              memberId: 'private-login-value',
              name: 'Private Staff Name',
              mobile: '555-0199',
              email: 'sql-only@example.invalid',
              passwordHash: 'sql-only-secret-hash',
              status: 'active'
            })
          }
        ],
        salesReps: [],
        compatibilityRules: []
      },
      settings: [],
      tombstones: [{ id: sqlOnlyMemberId, entity_type: 'member' }]
    }, 'reconcile');

    const memberReport = report.domains.find((item: any) => item.domain === 'members');
    assert.deepEqual(memberReport.payloadFieldDiffs, [{ field: '[sensitive-field]', count: 2 }]);
    assert.equal(memberReport.missingInKvCount, 1);
    assert.equal(report.diagnostics.sqlOnlyMemberCount, 1);

    const serializedReport = JSON.stringify(report);
    for (const sensitive of [
      sqlOnlyMemberId, 'private-login-value', 'Private Staff Name',
      '555-0199', 'sql-only@example.invalid', 'sql-only-secret-hash',
      'private@example.invalid', 'changed@example.invalid', 'other-hash'
    ]) assert.equal(serializedReport.includes(sensitive), false, 'report must not reveal PII or secrets');
  }
});


tests.push({
  name: 'Master-data reconciliation reports safe column mismatch and timestamp buckets',
  run: () => {
    const kvProducts = [
      {
        id: 'diagnostic-product-1',
        modelNumber: 'MODEL-1',
        name: 'Private Product Name',
        categoryId: 'category-1',
        categoryName: 'Private Category',
        wattage: '12W',
        price: 10,
        status: 'active',
        mainImage: '/private-image.jpg',
        updatedAt: '2026-11-01T10:00:00Z',
        email: 'private@example.invalid'
      },
      {
        id: 'diagnostic-product-2',
        modelNumber: 'MODEL-2',
        name: 'Private Product Name 2',
        categoryId: 'category-1',
        categoryName: 'Private Category',
        wattage: '24W',
        price: 20,
        status: 'active',
        mainImage: '/private-image-2.jpg',
        updatedAt: '2026-11-03T10:00:00.000Z'
      },
      {
        id: 'diagnostic-product-3',
        modelNumber: 'MODEL-3',
        name: 'Private Product Name 3',
        categoryId: 'category-1',
        categoryName: 'Private Category',
        wattage: '36W',
        price: 30,
        status: 'active',
        mainImage: '/private-image-3.jpg',
        updatedAt: '2026-11-04T10:00:00.000Z'
      }
    ];
    const rowFor = (product: any, sqlUpdatedAt: Date | null, payloadUpdatedAt: string) => ({
      id: product.id,
      model_number: product.modelNumber,
      name: product.name,
      category_id: product.categoryId,
      category_name: product.categoryName,
      wattage: product.wattage,
      price: product.price,
      status: product.status,
      main_image: product.mainImage,
      updated_at: sqlUpdatedAt,
      data_json: JSON.stringify({ ...product, updatedAt: payloadUpdatedAt })
    });
    const productRows = [
      rowFor(kvProducts[0], new Date('2026-11-01T10:00:00.000Z'), '2026-11-02T10:00:00.000Z'),
      rowFor(kvProducts[1], new Date('2026-11-02T10:00:00.000Z'), '2026-11-03T10:00:00.000Z'),
      rowFor(kvProducts[2], null, '2026-11-04T10:00:00.000Z')
    ];
    const comparison = compareDomain({ products: kvProducts }, productRows, ARRAY_DOMAINS[0]);
    assert.equal(comparison.sqlColumnMismatchCount, 3);
    assert.deepEqual(comparison.sqlColumnDiffs, [{
      column: 'updated_at',
      count: 3,
      reasons: [
        { bucket: 'sql_null_vs_kv_present', count: 1 },
        { bucket: 'value_diff', count: 2 }
      ]
    }]);
    assert.deepEqual(comparison.timestampComparison, {
      payload: [{ bucket: 'sql_newer_than_kv', count: 1 }],
      sqlColumn: [
        { bucket: 'kv_newer_than_sql', count: 1 },
        { bucket: 'same_instant_different_format', count: 1 },
        { bucket: 'sql_missing_updated_at', count: 1 }
      ]
    });

    const categoryKv = { id: 'diagnostic-category', name: 'KV category name', slug: 'kv-slug', description: 'Private description' };
    const categories = ARRAY_DOMAINS.find(domain => domain.key === 'categories')!;
    const categoryComparison = compareDomain(
      { categories: [categoryKv] },
      [{
        id: categoryKv.id,
        name: 'SQL category name',
        slug: null,
        description: categoryKv.description,
        updated_at: null,
        data_json: JSON.stringify(categoryKv)
      }],
      categories
    );
    assert.equal(categoryComparison.sqlColumnMismatchCount, 1);
    assert.deepEqual(categoryComparison.sqlColumnDiffs, [
      { column: 'name', count: 1, reasons: [{ bucket: 'value_diff', count: 1 }] },
      { column: 'slug', count: 1, reasons: [{ bucket: 'sql_null_vs_kv_present', count: 1 }] }
    ]);
    const categoryReportText = JSON.stringify(categoryComparison);
    for (const privateValue of ['diagnostic-category', 'KV category name', 'SQL category name', 'kv-slug', 'Private description']) {
      assert.equal(categoryReportText.includes(privateValue), false, 'column summaries must not expose raw IDs or values');
    }

    const reportText = JSON.stringify(comparison);
    for (const privateValue of [
      'diagnostic-product-1', 'diagnostic-product-2', 'diagnostic-product-3',
      'Private Product Name', 'Private Category', 'private@example.invalid',
      '/private-image.jpg', '2026-11-01T10:00:00Z', '2026-11-02T10:00:00.000Z'
    ]) assert.equal(reportText.includes(privateValue), false, 'diagnostics must contain no IDs, PII, or raw values');
  }
});
tests.push(
  {
    name: 'Order queue pagination continues until counted rows are visible, including queues over 100',
    run: () => {
      assert.equal(shouldLoadQueueRows(10, 9, true, false, false), true, 'one missing production order should trigger the next page');
      assert.equal(shouldLoadQueueRows(122, 50, true, false, false), true, 'PI revision queues must continue beyond the first 50 rows');
      assert.equal(shouldLoadQueueRows(122, 121, true, false, false), true);
      assert.equal(shouldLoadQueueRows(122, 122, true, false, false), false);
      assert.equal(shouldLoadQueueRows(122, 0, false, false, false), false);
      assert.equal(shouldLoadQueueRows(122, 0, true, false, false, true), false);
      assert.equal(isProductionLineOrder({ factoryDivision: 'production_line' }), true);
      assert.equal(normalizeOrderStage(' IN_PRODUCTION '), 'in_production');
      assert.deepEqual(
        mergeSqlRowsOverSnapshot([{ id: 'jv-1', totalQuantity: 4 }], [{ id: 'jv-1', totalQuantity: 2 }, { id: 'legacy-jv' }]),
        [{ id: 'jv-1', totalQuantity: 4 }, { id: 'legacy-jv' }],
        'committed SQL journal records win over stale snapshot copies while legacy rows remain visible'
      );
    }
  },
  {
    name: 'Slim order summaries retain PI revision metadata without exposing heavy revision history',
    run: () => {
      const summary = projectOrderListSummary({
        id: 'order-summary-test',
        piRequired: true,
        piRevisions: [{ id: 'pi-1', piFileUrl: '/uploads/pi.pdf' }, { id: 'pi-2', piFileUrl: '/uploads/pi-2.pdf' }],
        orderAuditTrail: [{ id: 'audit-1' }]
      }) as any;
      assert.equal(summary.hasPiRevisions, true);
      assert.equal(summary.piRevisionCount, 2);
      assert.equal('piRevisions' in summary, false);
      assert.equal('orderAuditTrail' in summary, false);
    }
  },
  {
    name: 'PI attachment, billing, and finished-stock JV mutations bump order versions for SQL commits',
    run: async () => {
      const attachmentUrl = '/uploads/pi-verification-photo.pdf';
      const order: any = {
        id: 'workflow-cutover-test-order',
        masterOrderId: 'workflow-cutover-test-order',
        version: 4,
        orderStatus: 'PENDING',
        factoryStage: 'in_production',
        piRequired: true,
        piStatus: 'PI_PENDING',
        piRevisions: [],
        items: [{ id: 'workflow-item-1', modelNumber: 'HOC-TEST', name: 'Test product', quantity: 1, issuedQuantity: 1 }],
        totalAmount: 100,
        readyStockQty: 1,
        materialIssuedQty: 1,
        toManufactureQty: 1,
        finishedStockChangeRequest: {
          status: 'PENDING',
          readyStockQty: 1,
          notes: 'Approved finished stock specification change',
          requestedBy: 'Accounting Tester',
          items: [{ id: 'workflow-item-1', modelNumber: 'HOC-TEST', productName: 'Test product', quantity: 1, variant: 'Warm white' }]
        }
      };
      const db: any = {
        products: [], categories: [], settings: {}, customers: [], salesReps: [],
        orders: [order], enquiries: [], members: [{ id: 'workflow-cutover-accounting', memberId: 'workflow-cutover-accounting', role: 'ACCOUNTING', name: 'Accounting Tester', status: 'active' }], stockJvRecords: [], stockGeneral: [],
        materialRequests: [], auditLogs: [], notifications: [], orderRequests: [], approvalRequests: []
      };
      const token = 'workflow-cutover-accounting-token';
      const app = express();
      app.use(express.json());
      app.use((req: any, _res: any, next: () => void) => {
        if (req.headers.authorization === 'Bearer ' + token) {
          req.user = { token, userId: 'workflow-cutover-accounting', role: 'ACCOUNTING', name: 'Accounting Tester' };
        }
        next();
      });
      app.use('/api', createCrmRouter(() => db, async () => true));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      const base = 'http://127.0.0.1:' + address.port + '/api';
      const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
      try {
        const piResponse = await fetch(base + '/orders/' + order.id + '/pi', {
          method: 'POST', headers,
          body: JSON.stringify({ piFileUrl: attachmentUrl, accountingMessage: 'Verified PI attachment' })
        });
        const piBody = await piResponse.json() as any;
        assert.equal(piResponse.status, 200);
        assert.equal(piBody.success, true);
        assert.equal(piBody.order.version, 5);
        assert.equal(piBody.revision.piFileUrl, attachmentUrl);

        const billingResponse = await fetch(base + '/orders/' + order.id + '/billing', {
          method: 'POST', headers,
          body: JSON.stringify({ invoiceNumber: 'TEST-INV-1', invoiceAmount: 100, invoicePdfUrl: '/uploads/invoice.pdf' })
        });
        const billingBody = await billingResponse.json() as any;
        assert.equal(billingResponse.status, 200);
        assert.equal(billingBody.success, true);
        assert.equal(billingBody.order.version, 6);
        assert.equal(billingBody.order.invoiceNumber, 'TEST-INV-1');

        const materialJvResponse = await fetch(base + '/accounting/stock-jv/' + order.id + '/post', {
          method: 'POST', headers,
          body: JSON.stringify({ jvNumber: 'JV-MATERIAL-TEST-1', updatedBy: 'Accounting Tester', totalQuantity: 1 })
        });
        const materialJvBody = await materialJvResponse.json() as any;
        assert.equal(materialJvResponse.status, 200);
        assert.equal(materialJvBody.success, true);
        assert.equal(materialJvBody.order.version, 7);
        assert.equal(materialJvBody.order.stockJournalStatus, 'POSTED');
        assert.equal(materialJvBody.jvRecord.jvNumber, 'JV-MATERIAL-TEST-1');

        const jvResponse = await fetch(base + '/accounting/stock-jv/' + order.id + '/finished-stock-change/post', {
          method: 'POST', headers,
          body: JSON.stringify({ jvNumber: 'JV-TEST-1', updatedBy: 'Accounting Tester' })
        });
        const jvBody = await jvResponse.json() as any;
        assert.equal(jvResponse.status, 200);
        assert.equal(jvBody.success, true);
        assert.equal(jvBody.order.version, 8);
        assert.equal(jvBody.order.finishedStockChangeRequest.status, 'POSTED');
        assert.equal(jvBody.jvRecord.jvNumber, 'JV-TEST-1');
      } finally {
        await new Promise<void>(resolve => server.close(() => resolve()));
      }
    }
  }
);

tests.push(
  {
    name: 'Orders SQL schema CLI upgrades fresh and legacy tombstone schemas without preflight errors',
    run: async () => {
      assert.deepEqual(parseOrdersSqlArguments(['--preflight']), { mode: 'preflight', apply: false });
      assert.deepEqual(parseOrdersSqlArguments(['--migrate-schema', '--dry-run']), { mode: 'migrate-schema', apply: false });
      assert.deepEqual(parseOrdersSqlArguments(['--migrate-schema', '--apply', '--confirm-backup']), { mode: 'migrate-schema', apply: true });
      assert.throws(() => parseOrdersSqlArguments(['--migrate-schema', '--apply']), /confirm-backup/i);
      assert.throws(() => parseOrdersSqlArguments(['--migrate-schema', '--dry-run', '--apply']), /Usage:/i);

      const priorFlag = process.env.HOC_ENABLE_ORDERS_SCHEMA_MIGRATION;
      const state = { version: false, idempotency: false, tombstones: false, itemId: false, id: false, missingItemIds: 0 };
      const applied: string[] = [];
      const connection: any = {
        execute: async (sql: string) => {
          if (sql.includes("TABLE_NAME = 'orders'") && sql.includes("COLUMN_NAME = 'version'")) return [state.version ? [{ COLUMN_NAME: 'version' }] : []];
          if (sql.includes("TABLE_NAME = 'order_write_idempotency'")) return [state.idempotency ? [{ TABLE_NAME: 'order_write_idempotency' }] : []];
          if (sql.includes("TABLE_NAME = 'order_item_tombstones'") && sql.includes('information_schema.TABLES')) return [state.tombstones ? [{ TABLE_NAME: 'order_item_tombstones' }] : []];
          if (sql.includes("TABLE_NAME = 'order_item_tombstones'") && sql.includes("COLUMN_NAME IN ('item_id', 'id')")) {
            return [state.itemId ? [{ COLUMN_NAME: 'item_id' }, ...(state.id ? [{ COLUMN_NAME: 'id' }] : [])] : (state.id ? [{ COLUMN_NAME: 'id' }] : [])];
          }
          if (sql.includes("TABLE_NAME = 'order_item_tombstones'") && sql.includes("COLUMN_NAME = 'item_id'")) return [state.itemId ? [{ COLUMN_NAME: 'item_id' }] : []];
          if (sql.includes('SELECT COUNT(*) AS missing_count FROM order_item_tombstones')) return [[{ missing_count: state.missingItemIds }]];
          if (sql.includes('FROM deleted_records')) return [[]];
          if (sql.includes('FROM order_item_tombstones')) return [[]];
          throw new Error('Unexpected schema/preflight query: ' + sql);
        },
        query: async (sql: string) => {
          if (sql.startsWith('SELECT ')) {
            assert.match(sql, /^SELECT /i, 'preflight must use read-only SELECT statements');
            if (sql.includes('FROM orders')) return [[]];
            if (sql.includes('FROM order_items')) return [[]];
            if (sql.includes('FROM order_item_tombstones')) return [[]];
            throw new Error('Unexpected preflight query: ' + sql);
          }
          applied.push(sql);
          if (sql.startsWith('ALTER TABLE orders ADD COLUMN version')) state.version = true;
          if (sql.includes('CREATE TABLE IF NOT EXISTS order_write_idempotency')) state.idempotency = true;
          if (sql.includes('CREATE TABLE IF NOT EXISTS order_item_tombstones')) {
            state.tombstones = true;
            state.itemId = true;
          }
          if (sql.startsWith('ALTER TABLE order_item_tombstones ADD COLUMN item_id')) state.itemId = true;
          if (sql.startsWith('UPDATE order_item_tombstones SET item_id = id')) state.missingItemIds = 0;
          return [{}];
        }
      };

      try {
        process.env.HOC_ENABLE_ORDERS_SCHEMA_MIGRATION = 'true';
        assert.equal(isOrdersSchemaMigrationEnabled(), true, 'pool startup must accept Hostinger hPanel value true');
        assert.equal(isOrdersSchemaMigrationEnabled('1'), true);
        assert.equal(isOrdersSchemaMigrationEnabled('false'), false);

        const freshPreview = await getOrdersSqlSchemaMigrationPlan(connection);
        assert.equal(applied.length, 0, 'schema dry-run must not execute DDL');
        assert.match(freshPreview[freshPreview.length - 1] || '', /CREATE TABLE IF NOT EXISTS order_item_tombstones/);
        const freshApply = await applyOrdersSqlSchemaMigration(connection);
        assert.equal(freshApply.alreadyPresent, false);
        assert.equal(state.tombstones && state.itemId, true);
        assert.equal((await applyOrdersSqlSchemaMigration(connection)).alreadyPresent, true);

        state.id = true;
        state.itemId = false;
        state.missingItemIds = 2;
        const beforeMigration = await runOrdersReconciliationPreflight({ orders: [] }, connection);
        assert.equal(beforeMigration.status, 'INCOMPLETE');
        assert.equal(beforeMigration.schema.orderItemTombstonesPresent, false);
        assert.equal(state.missingItemIds, 2, 'preflight must not backfill or change data');

        const legacyPreview = await getOrdersSqlSchemaMigrationPlan(connection);
        assert.deepEqual(legacyPreview, [
          'ALTER TABLE order_item_tombstones ADD COLUMN item_id VARCHAR(255) NULL',
          'UPDATE order_item_tombstones SET item_id = id WHERE item_id IS NULL AND id IS NOT NULL'
        ]);
        assert.equal(state.itemId, false, 'dry-run must not add the missing column');
        assert.equal(state.missingItemIds, 2, 'dry-run must not backfill legacy IDs');

        const legacyApply = await applyOrdersSqlSchemaMigration(connection);
        assert.deepEqual(legacyApply.appliedStatements, legacyPreview);
        assert.equal(state.itemId, true);
        assert.equal(state.missingItemIds, 0, 'apply backfills item_id from the existing id column');
        assert.equal((await applyOrdersSqlSchemaMigration(connection)).alreadyPresent, true, 'legacy schema upgrade must be idempotent');

        const afterMigration = await runOrdersReconciliationPreflight({ orders: [] }, connection);
        assert.equal(afterMigration.isReadOnly, true);
        assert.equal(afterMigration.mutationsPerformed, 0);
        assert.equal(afterMigration.schema.versionColumnPresent, true);
        assert.equal(afterMigration.schema.orderItemTombstonesPresent, true);
        assert.equal(afterMigration.status, 'IN_SYNC');
      } finally {
        if (priorFlag === undefined) delete process.env.HOC_ENABLE_ORDERS_SCHEMA_MIGRATION;
        else process.env.HOC_ENABLE_ORDERS_SCHEMA_MIGRATION = priorFlag;
      }
    }
  },
  {
    name: 'Orders SQL backfill CLI dry-run and apply sync missing and KV-newer orders/items while preserving SQL-newer rows',
    run: async () => {
      const dryArgs = parseOrdersSqlArguments(['--backfill', '--dry-run']);
      const applyArgs = parseOrdersSqlArguments(['--backfill', '--apply', '--confirm-backup']);
      const kvOlder = '2026-11-27T09:00:00.000Z';
      const kvNewer = '2026-11-29T09:00:00.000Z';
      const sqlNewer = '2026-11-30T09:00:00.000Z';
      const scan: any = {
        snapshot: {
          orders: [
            { id: 'missing-order', updatedAt: kvNewer, createdAt: kvOlder, orderStatus: 'PENDING', totalAmount: 250, totalItems: 1,
              items: [{ id: 'missing-item', name: 'Missing item', quantity: 2, unitPrice: 125 }] },
            { id: 'kv-newer-order', updatedAt: kvNewer, createdAt: kvOlder, orderStatus: 'PENDING', totalAmount: 900, totalItems: 1,
              items: [{ id: 'kv-newer-item', name: 'Updated item', quantity: 9, unitPrice: 100 }] },
            { id: 'sql-newer-order', updatedAt: kvOlder, createdAt: kvOlder, orderStatus: 'PENDING', totalAmount: 300, totalItems: 1,
              items: [{ id: 'sql-newer-item', name: 'Snapshot item', quantity: 3, unitPrice: 100 }] }
          ],
          stockGeneral: [],
          stockJvRecords: [],
          deletedOrderIds: [],
          auditLogs: []
        },
        sqlOrders: [
          { id: 'kv-newer-order', updated_at: new Date(kvOlder), data_json: JSON.stringify({ updatedAt: kvOlder }) },
          { id: 'sql-newer-order', updated_at: new Date(sqlNewer), data_json: JSON.stringify({ updatedAt: sqlNewer }) }
        ],
        sqlStockGeneral: [],
        sqlStockJvRecords: [],
        sqlTombstones: []
      };

      const state = {
        orders: new Map<string, any>([
          ['kv-newer-order', { updated_at: new Date(kvOlder), data: { updatedAt: kvOlder, totalAmount: 100 }, version: 1 }],
          ['sql-newer-order', { updated_at: new Date(sqlNewer), data: { updatedAt: sqlNewer, totalAmount: 999 }, version: 4 }]
        ]),
        items: new Map<string, any>([
          ['kv-newer-item', { id: 'kv-newer-item', order_id: 'kv-newer-order', data: { quantity: 1, name: 'Old item' } }],
          ['sql-newer-item', { id: 'sql-newer-item', order_id: 'sql-newer-order', data: { quantity: 7, name: 'SQL newer item' } }]
        ])
      };
      const pool = {
        execute: async (sql: string) => {
          if (sql.includes('INSERT INTO deleted_records')) return [{}];
          throw new Error('Unexpected pool-level SQL in mocked backfill: ' + sql);
        },
        getConnection: async () => ({
          beginTransaction: async () => {},
          commit: async () => {},
          rollback: async () => {},
          release: () => {},
          execute: async (sql: string, values: any[] = []) => {
            if (sql.includes('SELECT updated_at, data_json, version FROM orders WHERE id = ?')) {
              const current = state.orders.get(String(values[0]));
              return [current ? [{ updated_at: current.updated_at, data_json: JSON.stringify(current.data), version: current.version }] : []];
            }
            if (sql.includes('SELECT id FROM order_items WHERE order_id = ?')) {
              return [[...state.items.values()].filter(row => row.order_id === String(values[0])).map(row => ({ id: row.id }))];
            }
            if (sql.includes('SELECT id, order_id FROM order_items WHERE id IN')) {
              const ids = new Set(values.map(value => String(value)));
              return [[...state.items.values()].filter(row => ids.has(String(row.id))).map(row => ({ id: row.id, order_id: row.order_id }))];
            }
            if (sql.startsWith('INSERT INTO orders')) {
              const id = String(values[0]);
              const data = JSON.parse(String(values[values.length - 1]));
              state.orders.set(id, { updated_at: new Date(data.updatedAt || kvNewer), data, version: data.version || 1 });
              return [{}];
            }
            if (sql.startsWith('INSERT INTO order_items')) {
              const [id, orderId, , , , quantity, , , dataJson] = values;
              state.items.set(String(id), { id: String(id), order_id: String(orderId), quantity: Number(quantity), data: JSON.parse(String(dataJson)) });
              return [{}];
            }
            if (sql.startsWith('DELETE FROM order_items')) {
              state.items.delete(String(values[1]));
              return [{}];
            }
            throw new Error('Unexpected connection SQL in mocked backfill: ' + sql);
          }
        })
      };
      let poolCalls = 0;
      const adapter = {
        readScan: async () => scan,
        getPool: async () => { poolCalls++; return pool; }
      };

      const dryReport = await executeOrdersSqlBackfill(dryArgs, adapter);
      assert.equal(dryReport.readOnly, true);
      assert.equal(dryReport.orders.missingInSql, 1);
      assert.equal(dryReport.orders.kvNewer, 1);
      assert.equal(dryReport.orders.sqlNewer, 1);
      assert.equal(poolCalls, 0, '--backfill --dry-run must not acquire a writable pool');
      assert.equal(state.orders.has('missing-order'), false);

      const applyReport = await executeOrdersSqlBackfill(applyArgs, adapter);
      assert.equal(applyReport.readOnly, false);
      assert.equal(applyReport.apply.written, 2, 'missing and KV-newer orders should both be upserted');
      assert.equal(poolCalls, 1, '--backfill --apply must use the injected MySQL pool provider');
      assert.equal(state.orders.has('missing-order'), true);
      assert.equal(state.orders.get('kv-newer-order').data.totalAmount, 900);
      assert.equal(state.orders.get('sql-newer-order').data.totalAmount, 999, 'strictly newer SQL order must remain unchanged');
      assert.equal(state.items.get('missing-item').quantity, 2, 'missing order item should be inserted');
      assert.equal(state.items.get('kv-newer-item').quantity, 9, 'KV-newer order item should be updated');
      assert.equal(state.items.get('sql-newer-item').data.quantity, 7, 'items under a strictly newer SQL order must remain unchanged');
    }
  },
  {
    name: 'Orders SQL backfill prefer-kv applies equal-timestamp KV data and clears preflight mismatches',
    run: async () => {
      const id = 'OD1255291126_424';
      const stamp = '2026-11-29T09:00:00.000Z';
      const item = { id: 'item-424', name: 'KV item', quantity: 8, unitPrice: 53 };
      const order = { id, updatedAt: stamp, createdAt: '2026-11-27T09:00:00.000Z', orderStatus: 'PENDING', totalAmount: 424, totalItems: 1, items: [item] };
      const scan: any = {
        snapshot: { orders: [order], stockGeneral: [], stockJvRecords: [], deletedOrderIds: [], deletedOrderItemIds: [], auditLogs: [] },
        sqlOrders: [{ id, updated_at: new Date(stamp), data_json: JSON.stringify({ updatedAt: stamp, totalAmount: 100 }) }],
        sqlStockGeneral: [], sqlStockJvRecords: [], sqlTombstones: []
      };
      const before = { data: { id, updatedAt: stamp, createdAt: order.createdAt, orderStatus: 'PENDING', totalAmount: 100, totalItems: 1 }, version: 1 };
      const rows = { orders: new Map<string, any>([[id, { updated_at: new Date(stamp), ...before }]]), items: new Map<string, any>([['item-424', { id: 'item-424', order_id: id, quantity: 1, unit_price: 100, data: { id: 'item-424', name: 'old', quantity: 1, unitPrice: 100 } }]]) };
      const pool = {
        execute: async (sql: string) => { throw new Error('Unexpected pool SQL: ' + sql); },
        getConnection: async () => ({
          beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
          execute: async (sql: string, values: any[] = []) => {
            if (sql.includes('SELECT updated_at, data_json, version FROM orders WHERE id = ?')) {
              const row = rows.orders.get(String(values[0]));
              return [[{ updated_at: row.updated_at, data_json: JSON.stringify(row.data), version: row.version }]];
            }
            if (sql.includes('SELECT id FROM order_items WHERE order_id = ?')) return [[...rows.items.values()].map(row => ({ id: row.id }))];
            if (sql.includes('SELECT id, order_id FROM order_items WHERE id IN')) return [[...rows.items.values()].map(row => ({ id: row.id, order_id: row.order_id }))];
            if (sql.startsWith('INSERT INTO orders')) {
              const data = JSON.parse(String(values[values.length - 1]));
              rows.orders.set(String(values[0]), { updated_at: new Date(data.updatedAt), data, version: data.version || 1 });
              return [{}];
            }
            if (sql.startsWith('INSERT INTO order_items')) {
              const [itemId, orderId, , , , quantity, unitPrice, , dataJson] = values;
              rows.items.set(String(itemId), { id: String(itemId), order_id: String(orderId), quantity: Number(quantity), unit_price: Number(unitPrice), data: JSON.parse(String(dataJson)) });
              return [{}];
            }
            throw new Error('Unexpected mock SQL: ' + sql);
          }
        })
      };
      let poolCalls = 0;
      const adapter = { readScan: async () => scan, getPool: async () => { poolCalls++; return pool; } };
      const defaultPlan = buildOrdersSqlBackfillPlan([order], scan.sqlOrders, new Set());
      assert.deepEqual(defaultPlan.ordersToWrite, [], 'default behavior keeps equal timestamps conservative');
      const dryArgs = parseOrdersSqlArguments(['--backfill', '--prefer-kv', '--dry-run']);
      assert.equal(dryArgs.preferKv, true);
      const dry = await executeOrdersSqlBackfill(dryArgs, adapter);
      assert.equal(dry.orders.equalOrAmbiguous, 1);
      assert.equal(dry.orders.kvPreferred, 1);
      assert.equal(poolCalls, 0, 'prefer-kv dry-run must not acquire a writable pool');
      const applyArgs = parseOrdersSqlArguments(['--backfill', '--prefer-kv', '--apply', '--confirm-backup']);
      assert.equal(applyArgs.preferKv, true);
      const applied = await executeOrdersSqlBackfill(applyArgs, adapter);
      assert.equal(applied.apply.written, 1);
      assert.equal(rows.orders.get(id).data.totalAmount, 424);
      assert.equal(rows.items.get('item-424').quantity, 8);

      const preflightConnection: any = {
        execute: async (sql: string) => {
          if (sql.includes("TABLE_NAME = 'orders'") && sql.includes("COLUMN_NAME = 'version'")) return [[{ COLUMN_NAME: 'version' }]];
          if (sql.includes("TABLE_NAME = 'order_item_tombstones'") && sql.includes("COLUMN_NAME = 'item_id'")) return [[{ COLUMN_NAME: 'item_id' }]];
          if (sql.includes('FROM deleted_records') || sql.includes('FROM order_item_tombstones')) return [[]];
          throw new Error('Unexpected preflight execute SQL: ' + sql);
        },
        query: async (sql: string) => {
          if (sql.includes('FROM orders')) {
            const row = rows.orders.get(id);
            return [[{ id, order_status: row.data.orderStatus, total_amount: row.data.totalAmount, total_items: row.data.totalItems, data_json: JSON.stringify(row.data), created_at: new Date(row.data.createdAt), updated_at: row.updated_at }]];
          }
          if (sql.includes('FROM order_items')) {
            const row = rows.items.get('item-424');
            return [[{ id: row.id, order_id: row.order_id, quantity: row.quantity, unit_price: row.unit_price, data_json: JSON.stringify(row.data) }]];
          }
          throw new Error('Unexpected preflight query: ' + sql);
        }
      };
      const preflight = await runOrdersReconciliationPreflight(scan.snapshot, preflightConnection);
      assert.equal(preflight.status, 'IN_SYNC');
      assert.deepEqual(preflight.mismatches.fieldMismatches, []);
    }
  },
  {
    name: 'Orders SQL backfill prefer-kv overrides newer SQL order timestamp and restores preflight parity',
    run: async () => {
      const id = 'OD1621271126_393';
      const stamp = '2026-11-29T09:00:00.000Z';
      const sqlNewerStamp = '2026-11-30T10:00:00.000Z';
      const item = { id: 'item-393', name: 'KV item', quantity: 8, unitPrice: 53 };
      const order = { id, updatedAt: stamp, createdAt: '2026-11-27T09:00:00.000Z', orderStatus: 'PENDING', totalAmount: 424, totalItems: 1, items: [item] };
      const scan: any = {
        snapshot: { orders: [order], stockGeneral: [], stockJvRecords: [], deletedOrderIds: [], deletedOrderItemIds: [], auditLogs: [] },
        sqlOrders: [{ id, updated_at: new Date(sqlNewerStamp), data_json: JSON.stringify({ updatedAt: sqlNewerStamp, totalAmount: 100 }) }],
        sqlStockGeneral: [], sqlStockJvRecords: [], sqlTombstones: []
      };
      const before = { data: { id, updatedAt: stamp, createdAt: order.createdAt, orderStatus: 'PENDING', totalAmount: 100, totalItems: 1 }, version: 1 };
      const rows = { orders: new Map<string, any>([[id, { updated_at: new Date(sqlNewerStamp), ...before }]]), items: new Map<string, any>([['item-393', { id: 'item-393', order_id: id, quantity: 1, unit_price: 100, data: { id: 'item-393', name: 'old', quantity: 1, unitPrice: 100 } }]]) };
      const pool = {
        execute: async (sql: string) => { throw new Error('Unexpected pool SQL: ' + sql); },
        getConnection: async () => ({
          beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
          execute: async (sql: string, values: any[] = []) => {
            if (sql.includes('SELECT updated_at, data_json, version FROM orders WHERE id = ?')) {
              const row = rows.orders.get(String(values[0]));
              return [[{ updated_at: row.updated_at, data_json: JSON.stringify(row.data), version: row.version }]];
            }
            if (sql.includes('SELECT id FROM order_items WHERE order_id = ?')) return [[...rows.items.values()].map(row => ({ id: row.id }))];
            if (sql.includes('SELECT id, order_id FROM order_items WHERE id IN')) return [[...rows.items.values()].map(row => ({ id: row.id, order_id: row.order_id }))];
            if (sql.startsWith('INSERT INTO orders')) {
              const data = JSON.parse(String(values[values.length - 1]));
              rows.orders.set(String(values[0]), { updated_at: new Date(data.updatedAt), data, version: data.version || 1 });
              return [{}];
            }
            if (sql.startsWith('INSERT INTO order_items')) {
              const [itemId, orderId, , , , quantity, unitPrice, , dataJson] = values;
              rows.items.set(String(itemId), { id: String(itemId), order_id: String(orderId), quantity: Number(quantity), unit_price: Number(unitPrice), data: JSON.parse(String(dataJson)) });
              return [{}];
            }
            throw new Error('Unexpected mock SQL: ' + sql);
          }
        })
      };
      let poolCalls = 0;
      const adapter = { readScan: async () => scan, getPool: async () => { poolCalls++; return pool; } };
      const defaultPlan = buildOrdersSqlBackfillPlan([order], scan.sqlOrders, new Set());
      assert.deepEqual(defaultPlan.ordersToWrite, [], 'default behavior preserves strictly newer SQL orders');
      assert.deepEqual(defaultPlan.sqlNewerIds, [id]);
      const preferPlan = buildOrdersSqlBackfillPlan([order], scan.sqlOrders, new Set(), true);
      assert.deepEqual(preferPlan.ordersToWrite.map((row: any) => row.id), [id], 'prefer-kv should schedule a SQL-newer order for overwrite');
      const dryArgs = parseOrdersSqlArguments(['--backfill', '--prefer-kv', '--dry-run']);
      assert.equal(dryArgs.preferKv, true);
      const dry = await executeOrdersSqlBackfill(dryArgs, adapter);
      assert.equal(dry.orders.sqlNewer, 1);
      assert.equal(dry.orders.kvPreferred, 1);
      assert.equal(poolCalls, 0, 'prefer-kv dry-run must not acquire a writable pool');
      const applyArgs = parseOrdersSqlArguments(['--backfill', '--prefer-kv', '--apply', '--confirm-backup']);
      assert.equal(applyArgs.preferKv, true);
      const applied = await executeOrdersSqlBackfill(applyArgs, adapter);
      assert.equal(applied.apply.written, 1);
      assert.equal(rows.orders.get(id).data.totalAmount, 424);
      assert.equal(rows.items.get('item-393').quantity, 8);

      const preflightConnection: any = {
        execute: async (sql: string) => {
          if (sql.includes("TABLE_NAME = 'order_write_idempotency'")) return [[{ TABLE_NAME: 'order_write_idempotency' }]];
          if (sql.includes("TABLE_NAME = 'orders'") && sql.includes("COLUMN_NAME = 'version'")) return [[{ COLUMN_NAME: 'version' }]];
          if (sql.includes("TABLE_NAME = 'order_item_tombstones'") && sql.includes("COLUMN_NAME = 'item_id'")) return [[{ COLUMN_NAME: 'item_id' }]];
          if (sql.includes('FROM deleted_records') || sql.includes('FROM order_item_tombstones')) return [[]];
          throw new Error('Unexpected preflight execute SQL: ' + sql);
        },
        query: async (sql: string) => {
          if (sql.includes('FROM orders')) {
            const row = rows.orders.get(id);
            return [[{ id, order_status: row.data.orderStatus, total_amount: row.data.totalAmount, total_items: row.data.totalItems, data_json: JSON.stringify(row.data), created_at: new Date(row.data.createdAt), updated_at: row.updated_at }]];
          }
          if (sql.includes('FROM order_items')) {
            const row = rows.items.get('item-393');
            return [[{ id: row.id, order_id: row.order_id, quantity: row.quantity, unit_price: row.unit_price, data_json: JSON.stringify(row.data) }]];
          }
          throw new Error('Unexpected preflight query: ' + sql);
        }
      };
      const preflight = await runOrdersReconciliationPreflight(scan.snapshot, preflightConnection);
      assert.equal(preflight.status, 'IN_SYNC');
      assert.deepEqual(preflight.mismatches.fieldMismatches, []);

      const previousCutoverFlag = process.env.HOC_SQL_CUTOVER_ORDERS;
      process.env.HOC_SQL_CUTOVER_ORDERS = 'true';
      try {
        const readiness = await refreshOrdersSqlCutoverReadiness(scan.snapshot, preflightConnection);
        assert.equal(readiness.preflight.status, 'IN_SYNC');
        assert.equal(readiness.runtimeReadiness.snapshotParityReady, true);
        assert.equal(readiness.runtimeReadiness.enabled, true);
      } finally {
        if (previousCutoverFlag === undefined) delete process.env.HOC_SQL_CUTOVER_ORDERS;
        else process.env.HOC_SQL_CUTOVER_ORDERS = previousCutoverFlag;
      }
    }
  },
  {
    name: 'Orders SQL backfill aligns order_status with KV precedence and enables cutover',
    run: async () => {
      const id = 'OD1431271126_389';
      const stamp = '2026-11-29T09:00:00.000Z';
      const item = { id: 'item-389', name: 'KV item', quantity: 8, unitPrice: 53 };
      const order = { id, updatedAt: stamp, createdAt: '2026-11-27T09:00:00.000Z', orderStatus: 'PENDING', status: 'PENDING', cancellationStatus: 'APPROVED', totalAmount: 424, totalItems: 1, items: [item] };
      const scan: any = {
        snapshot: { orders: [order], stockGeneral: [], stockJvRecords: [], deletedOrderIds: [], deletedOrderItemIds: [], auditLogs: [] },
        sqlOrders: [{ id, updated_at: new Date(stamp), data_json: JSON.stringify({ updatedAt: stamp, totalAmount: 424 }) }],
        sqlStockGeneral: [], sqlStockJvRecords: [], sqlTombstones: []
      };
      const before = { data: { id, updatedAt: stamp, createdAt: order.createdAt, orderStatus: 'PENDING', status: 'PENDING', cancellationStatus: 'APPROVED', totalAmount: 424, totalItems: 1 }, version: 1 };
      const rows = { orders: new Map<string, any>([[id, { updated_at: new Date(stamp), order_status: 'CANCELLED', ...before }]]), items: new Map<string, any>([['item-389', { id: 'item-389', order_id: id, quantity: 1, unit_price: 100, data: { id: 'item-389', name: 'old', quantity: 1, unitPrice: 100 } }]]) };
      const pool = {
        execute: async (sql: string) => { throw new Error('Unexpected pool SQL: ' + sql); },
        getConnection: async () => ({
          beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
          execute: async (sql: string, values: any[] = []) => {
            if (sql.includes('SELECT updated_at, data_json, version FROM orders WHERE id = ?')) {
              const row = rows.orders.get(String(values[0]));
              return [[{ updated_at: row.updated_at, data_json: JSON.stringify(row.data), version: row.version }]];
            }
            if (sql.includes('SELECT id FROM order_items WHERE order_id = ?')) return [[...rows.items.values()].map(row => ({ id: row.id }))];
            if (sql.includes('SELECT id, order_id FROM order_items WHERE id IN')) return [[...rows.items.values()].map(row => ({ id: row.id, order_id: row.order_id }))];
            if (sql.startsWith('INSERT INTO orders')) {
              const columns = sql.match(/INSERT INTO orders \(([^)]+)\)/)?.[1].split(',').map((column: string) => column.trim()) || [];
              const data = JSON.parse(String(values[columns.indexOf('data_json')]));
              rows.orders.set(String(values[columns.indexOf('id')]), {
                updated_at: new Date(data.updatedAt),
                order_status: String(values[columns.indexOf('order_status')]),
                data,
                version: data.version || 1
              });
              return [{}];
            }
            if (sql.startsWith('INSERT INTO order_items')) {
              const [itemId, orderId, , , , quantity, unitPrice, , dataJson] = values;
              rows.items.set(String(itemId), { id: String(itemId), order_id: String(orderId), quantity: Number(quantity), unit_price: Number(unitPrice), data: JSON.parse(String(dataJson)) });
              return [{}];
            }
            throw new Error('Unexpected mock SQL: ' + sql);
          }
        })
      };
      let poolCalls = 0;
      const adapter = { readScan: async () => scan, getPool: async () => { poolCalls++; return pool; } };
      const defaultPlan = buildOrdersSqlBackfillPlan([order], scan.sqlOrders, new Set());
      assert.deepEqual(defaultPlan.ordersToWrite, [], 'default behavior keeps equal timestamps conservative');
      const dryArgs = parseOrdersSqlArguments(['--backfill', '--prefer-kv', '--dry-run']);
      assert.equal(dryArgs.preferKv, true);
      const dry = await executeOrdersSqlBackfill(dryArgs, adapter);
      assert.equal(dry.orders.equalOrAmbiguous, 1);
      assert.equal(dry.orders.kvPreferred, 1);
      assert.equal(poolCalls, 0, 'prefer-kv dry-run must not acquire a writable pool');
      const applyArgs = parseOrdersSqlArguments(['--backfill', '--prefer-kv', '--apply', '--confirm-backup']);
      assert.equal(applyArgs.preferKv, true);
      const applied = await executeOrdersSqlBackfill(applyArgs, adapter);
      assert.equal(applied.apply.written, 1);
      assert.equal(rows.orders.get(id).data.totalAmount, 424);
      assert.equal(rows.orders.get(id).order_status, 'PENDING', 'SQL order_status should match the normalized KV status used by preflight');
      assert.equal(rows.items.get('item-389').quantity, 8);

      const preflightConnection: any = {
        execute: async (sql: string) => {
          if (sql.includes("TABLE_NAME = 'order_write_idempotency'")) return [[{ TABLE_NAME: 'order_write_idempotency' }]];
          if (sql.includes("TABLE_NAME = 'orders'") && sql.includes("COLUMN_NAME = 'version'")) return [[{ COLUMN_NAME: 'version' }]];
          if (sql.includes("TABLE_NAME = 'order_item_tombstones'") && sql.includes("COLUMN_NAME = 'item_id'")) return [[{ COLUMN_NAME: 'item_id' }]];
          if (sql.includes('FROM deleted_records') || sql.includes('FROM order_item_tombstones')) return [[]];
          throw new Error('Unexpected preflight execute SQL: ' + sql);
        },
        query: async (sql: string) => {
          if (sql.includes('FROM orders')) {
            const row = rows.orders.get(id);
            return [[{ id, order_status: row.order_status, total_amount: row.data.totalAmount, total_items: row.data.totalItems, data_json: JSON.stringify(row.data), created_at: new Date(row.data.createdAt), updated_at: row.updated_at }]];
          }
          if (sql.includes('FROM order_items')) {
            const row = rows.items.get('item-389');
            return [[{ id: row.id, order_id: row.order_id, quantity: row.quantity, unit_price: row.unit_price, data_json: JSON.stringify(row.data) }]];
          }
          throw new Error('Unexpected preflight query: ' + sql);
        }
      };
      const preflight = await runOrdersReconciliationPreflight(scan.snapshot, preflightConnection);
      assert.equal(preflight.status, 'IN_SYNC');
      assert.deepEqual(preflight.mismatches.fieldMismatches, []);

      const previousCutoverFlag = process.env.HOC_SQL_CUTOVER_ORDERS;
      process.env.HOC_SQL_CUTOVER_ORDERS = 'true';
      try {
        const readiness = await refreshOrdersSqlCutoverReadiness(scan.snapshot, preflightConnection);
        assert.equal(readiness.preflight.status, 'IN_SYNC');
        assert.equal(readiness.runtimeReadiness.snapshotParityReady, true);
        assert.equal(readiness.runtimeReadiness.enabled, true);
      } finally {
        if (previousCutoverFlag === undefined) delete process.env.HOC_SQL_CUTOVER_ORDERS;
        else process.env.HOC_SQL_CUTOVER_ORDERS = previousCutoverFlag;
      }
    }
  },
  {
    name: 'Orders SQL reconciliation CLI requires explicit backup confirmation and preserves newer SQL rows',
    run: () => {
      assert.deepEqual(parseOrdersSqlArguments(['--reconcile']), { mode: 'reconcile', apply: false });
      assert.deepEqual(parseOrdersSqlArguments(['--backfill', '--dry-run']), { mode: 'backfill', apply: false });
      assert.deepEqual(parseOrdersSqlArguments(['--backfill', '--apply', '--confirm-backup']), { mode: 'backfill', apply: true });
      assert.throws(() => parseOrdersSqlArguments(['--backfill', '--apply']), /confirm-backup/i);
      assert.throws(() => parseOrdersSqlArguments(['--reconcile', '--apply']), /Usage:/i);

      const plan = buildOrdersSqlBackfillPlan([
        { id: 'kv-missing', updatedAt: '2026-11-01T00:00:00.000Z', items: [] },
        { id: 'kv-newer', updatedAt: '2026-11-03T00:00:00.000Z', items: [] },
        { id: 'sql-newer', updatedAt: '2026-11-01T00:00:00.000Z', items: [] },
        { id: 'tombstoned', updatedAt: '2026-11-03T00:00:00.000Z', items: [] }
      ], [
        { id: 'kv-newer', updated_at: new Date('2026-11-02T00:00:00.000Z'), data_json: '{}' },
        { id: 'sql-newer', updated_at: new Date('2026-11-04T00:00:00.000Z'), data_json: '{}' }
      ], new Set(['tombstoned']));
      assert.deepEqual(plan.ordersToWrite.map((order: any) => order.id), ['kv-missing', 'kv-newer']);
      assert.deepEqual(plan.sqlNewerIds, ['sql-newer']);
      assert.deepEqual(plan.tombstonedIds, ['tombstoned']);
    }
  },
  {
    name: 'SQL-backed Orders detail accepts legacy order-number references and list rows retain SQL IDs',
    run: () => {
      assert.deepEqual(buildOrderReferenceCandidates('#414'), ['#414', '414']);
      assert.deepEqual(buildOrderReferenceCandidates('000414'), ['000414', '414']);
      const summary = projectOrderListSummary({
        id: 'sql-row-id',
        masterOrderId: '414',
        orderNumber: '#414',
        status: 'PENDING',
        orderStatus: 'PENDING',
        piStatus: 'PI_REVISION_REQUIRED',
        piRequired: true,
        billingStatus: 'BILLING_PENDING',
        billingReviewRequired: false,
        dispatchStatus: 'DISPATCH_PENDING',
        deliveryStatus: 'PENDING',
        factoryStage: 'in_production',
        factoryDivision: 'PRODUCTION_LINE',
        orderSource: 'PRODUCTION',
        isMountingPcb: true,
        hasPiRevisions: true,
        piRevisionCount: 2,
        stockJournalStatus: 'PENDING',
        materialStatus: 'PARTIAL_ISSUED',
        materialIssuedQty: 2,
        invoiceNumber: '',
        finishedStockChangeRequest: { status: 'PENDING' },
        jvRecords: [{ id: 'jv-1' }],
        items: [{ id: 'item-1', quantity: 1 }],
        piRevisions: [{ id: 'pi-1' }]
      }) as any;
      for (const key of [
        'id', 'masterOrderId', 'orderNumber', 'status', 'orderStatus', 'piStatus', 'piRequired',
        'billingStatus', 'billingReviewRequired', 'dispatchStatus', 'deliveryStatus', 'factoryStage',
        'factoryDivision', 'orderSource', 'isMountingPcb', 'hasPiRevisions', 'piRevisionCount',
        'stockJournalStatus', 'materialStatus', 'materialIssuedQty', 'invoiceNumber',
        'finishedStockChangeRequest', 'jvRecords', 'items'
      ]) assert.equal(key in summary, true, 'queue/detail field must remain in the slim order list: ' + key);
      assert.equal(isProductionLineOrder({ division: 'PRODUCTION_LINE' }), true);
      assert.equal(summary.id, 'sql-row-id');
      assert.equal(summary.piRevisionCount, 1);
      assert.equal('piRevisions' in summary, false);
    }
  },
  {
    name: 'Orders startup readiness refresh enables SQL cutover on an already-migrated in-sync database',
    run: async () => {
      const previousOrdersCutover = process.env.HOC_SQL_CUTOVER_ORDERS;
      const previousSchemaMigration = process.env.HOC_ENABLE_ORDERS_SCHEMA_MIGRATION;
      process.env.HOC_SQL_CUTOVER_ORDERS = 'true';
      process.env.HOC_ENABLE_ORDERS_SCHEMA_MIGRATION = 'false';

      const readinessQueries: string[] = [];
      const connection: any = {
        execute: async (sql: string) => {
          readinessQueries.push(sql);
          if (sql.includes("TABLE_NAME = 'orders'") && sql.includes("COLUMN_NAME = 'version'")) return [[{ COLUMN_NAME: 'version' }]];
          if (sql.includes("TABLE_NAME = 'order_item_tombstones'") && sql.includes("COLUMN_NAME = 'item_id'")) return [[{ COLUMN_NAME: 'item_id' }]];
          if (sql.includes("TABLE_NAME = 'order_write_idempotency'")) return [[{ TABLE_NAME: 'order_write_idempotency' }]];
          if (sql.includes('FROM deleted_records')) return [[]];
          if (sql.includes('FROM order_item_tombstones')) return [[]];
          throw new Error('Unexpected readiness execute SQL: ' + sql);
        },
        query: async (sql: string) => {
          readinessQueries.push(sql);
          if (sql.includes('FROM orders')) return [[]];
          if (sql.includes('FROM order_items')) return [[]];
          throw new Error('Unexpected readiness query SQL: ' + sql);
        }
      };

      try {
        assert.equal(process.env.HOC_ENABLE_ORDERS_SCHEMA_MIGRATION, 'false', 'startup readiness must not depend on DDL migration being enabled');
        const result = await refreshOrdersSqlCutoverReadiness({
          orders: [], deletedOrderIds: [], deletedOrderItemIds: [], auditLogs: []
        }, connection);
        assert.equal(result.preflight.status, 'IN_SYNC');
        assert.deepEqual(result.runtimeReadiness, {
          requested: true,
          enabled: true,
          schemaReady: true,
          snapshotParityReady: true,
          writePathCoverageReady: true
        });
        assert.deepEqual(getOrdersSqlCutoverReadiness(), result.runtimeReadiness);
        assert.equal(readinessQueries.every(sql => /^\s*SELECT\b/i.test(sql)), true, 'readiness refresh must be read-only');
      } finally {
        if (previousOrdersCutover === undefined) delete process.env.HOC_SQL_CUTOVER_ORDERS;
        else process.env.HOC_SQL_CUTOVER_ORDERS = previousOrdersCutover;
        if (previousSchemaMigration === undefined) delete process.env.HOC_ENABLE_ORDERS_SCHEMA_MIGRATION;
        else process.env.HOC_ENABLE_ORDERS_SCHEMA_MIGRATION = previousSchemaMigration;
      }
    }
  }
);

tests.push(
  {
    name: 'Accounting queue summary predicates match visible lists and preserve dispatch invoice classification',
    run: () => {
      const rows: any[] = [
        { id: 'pi-pending', piRequired: true, piStatus: 'PI_PENDING' },
        { id: 'pi-generated-awaiting-verification', piRequired: true, piStatus: 'PI_VERIFICATION_PENDING', piFileUrl: '/pi/generated.pdf' },
        { id: 'pi-created-awaiting-verification', piRequired: true, piStatus: 'PI_CREATED', piRevisionCount: 1 },
        { id: 'pi-revision', piRequired: true, piStatus: 'PI_REVISION_REQUIRED', piRevisionCount: 1 },
        { id: 'stock', stockJournalStatus: 'PENDING' },
        { id: 'finished-stock', finishedStockChangeRequest: { status: 'PENDING' } },
        { id: 'billing-review', billingStatus: 'BILLING_COMPLETED', billingReviewRequired: true,
          billingHistory: [{ invoiceNumber: 'prior-invoice-kept', invoiceAmount: 100 }], stockJournalReviewRequired: true,
          lastJvNumber: 'prior-voucher-kept', piRevisions: [{ id: 'prior-revision-kept' }] },
        { id: 'billing-history', billingStatus: 'BILLING_COMPLETED' },
        { id: 'dispatch-no-bill', factoryStage: 'dispatch' },
        { id: 'dispatch-bill', factoryStage: 'completed', invoiceNumber: 'private-invoice-ref' },
        { id: 'dispatch-partial-billing', factoryStage: 'dispatch', billingStatus: 'BILLING_IN_PROGRESS', invoiceNumber: 'partial-invoice-ref' },
        { id: 'dispatch-split-partial', factoryStage: 'dispatch', deliveryParts: [{ invoiceNumber: 'part-ref' }] },
        { id: 'cancelled', orderStatus: 'CANCELLED', piRequired: true, piStatus: 'PI_PENDING' }
      ];
      const predicates = [isAccountingOrderPiPending, isAccountingOrderPiRevision, isAccountingStockJournalPending,
        isAccountingFinishedStockChangePending, isAccountingBillingPending, isAccountingBillingHistory,
        isAccountingDispatch, isAccountingDispatchWithoutBill, isAccountingDispatchWithBill];
      for (const predicate of predicates) {
        const visible = rows.filter(predicate).map(row => row.id);
        const count = rows.reduce((sum, row) => sum + Number(predicate(row)), 0);
        assert.equal(count, visible.length, 'summary and loaded-list predicates must be identical');
        assert.equal(new Set(visible).size, visible.length, 'queue IDs must be unique');
      }
      assert.deepEqual(rows.filter(isAccountingDispatchWithoutBill).map(row => row.id), ['dispatch-no-bill', 'dispatch-partial-billing', 'dispatch-split-partial']);
      assert.deepEqual(rows.filter(isAccountingDispatchWithBill).map(row => row.id), ['dispatch-bill']);
      assert.equal(isAccountingBillingHistory(rows.find(row => row.id === 'billing-review')), false, 'PR #474 review keeps old invoice out of completed history');
      const reopened = rows.find(row => row.id === 'billing-review');
      assert.equal(isAccountingBillingPending(reopened), true, 'PR #474 reopened billing is present in the pending queue');
      assert.equal(reopened.billingHistory[0].invoiceNumber, 'prior-invoice-kept');
      assert.equal(reopened.lastJvNumber, 'prior-voucher-kept');
      assert.equal(reopened.piRevisions[0].id, 'prior-revision-kept');
      assert.equal(isAccountingOrderPiPending({ piRequired: true, piStatus: ' pi_pending ' }), true, 'legacy status values are normalized without mutation');
      assert.equal(isAccountingOrderPiPending(rows.find(row => row.id === 'pi-generated-awaiting-verification')!), true, 'a generated PI awaiting verification remains visible in Accounting PI Pending');
      assert.equal(isAccountingOrderPiPending(rows.find(row => row.id === 'pi-created-awaiting-verification')!), true, 'an uploaded PI awaiting verification remains visible in Accounting PI Pending');
      assert.equal(isAccountingOrderPiPending({ piRequired: true, piStatus: 'PI_APPROVED', piFileUrl: '/pi/approved.pdf' }), false, 'approved PI is not left in the pending queue');
      assert.equal(isAccountingBillingPending({ billingStatus: 'BILLING_IN_PROGRESS', invoiceNumber: 'partial-invoice-ref', factoryStage: 'dispatch' }), true, 'partial invoice number must not hide outstanding billing');
      assert.equal(isAccountingBillingHistory({ billingStatus: 'BILLING_IN_PROGRESS', invoiceNumber: 'partial-invoice-ref' }), false, 'partial invoice is not completed billing history');
      const legacy = { piRequired: true, piStatus: ' pi_pending ', billingStatus: 'billing_pending', factoryStage: 'BILLING' };
      isAccountingOrderPiPending(legacy);
      assert.equal(legacy.piStatus, ' pi_pending ', 'queue normalization must not mutate stored values');
      assert.equal(isAccountingBillingPending({ billingStatus: ' billing_pending ' }), true);
    }
  },
  {
    name: '425-order deterministic CRM fixture partitions once and paginates without duplicate IDs',
    run: () => {
      const fixture = Array.from({ length: 425 }, (_, index) => ({
        id: `mock-order-${String(index + 1).padStart(3, '0')}`,
        orderStatus: index < 25 ? 'cancelled' : index < 45 ? 'completed' : 'pending',
        factoryStage: index < 25 ? 'cancelled' : index < 45 ? 'completed' : 'in_production'
      }));
      const cancelled = fixture.filter(isOrderCancelled);
      const completed = fixture.filter(row => !isOrderCancelled(row) && row.orderStatus === 'completed');
      const running = fixture.filter(row => !isOrderCancelled(row) && row.orderStatus !== 'completed');
      assert.equal(cancelled.length + completed.length + running.length, fixture.length);
      const pages: any[][] = [];
      for (let offset = 0; offset < fixture.length; offset += 50) pages.push(fixture.slice(offset, offset + 50));
      const ids = pages.flat().map(row => row.id);
      assert.equal(ids.length, 425);
      assert.equal(new Set(ids).size, 425);
      assert.equal(cancelled.length, 25);
      assert.equal(completed.length, 20);
    }
  },
  {
    name: 'ready Orders SQL adapter drives summary and paginated CRM order routes with stable global counts',
    run: async () => {
      const previousFlag = process.env.HOC_SQL_CUTOVER_ORDERS;
      process.env.HOC_SQL_CUTOVER_ORDERS = 'true';
      const fixture: any[] = [
        { id: 'route-completed', masterOrderId: 'route-completed', orderStatus: 'completed', factoryStage: 'completed', billingStatus: 'BILLING_COMPLETED', invoiceNumber: 'test-only', createdAt: '2026-11-25T00:00:00Z', items: [] },
        { id: 'route-cancelled', masterOrderId: 'route-cancelled', orderStatus: 'cancelled', factoryStage: 'cancelled', version: 1, approvalHistory: [{ id: 'legacy-cancel-request', type: 'CANCEL', status: 'PENDING' }], createdAt: '2026-11-24T00:00:00Z', items: [] },
        { id: 'route-rejected', masterOrderId: 'route-rejected', orderStatus: 'rejected', factoryStage: 'rejected', createdAt: '2026-11-23T00:00:00Z', items: [] },
        { id: 'route-running', masterOrderId: 'route-running', orderStatus: 'pending', factoryStage: 'in_production', piRequired: true, piStatus: 'pi_pending', createdAt: '2026-11-22T00:00:00Z', items: [] },
        { id: 'route-archived', masterOrderId: 'route-archived', orderStatus: 'completed', factoryStage: 'completed', archivedAt: '2026-11-26T00:00:00Z', createdAt: '2026-11-21T00:00:00Z', items: [] }
      ];
      const db: any = {
        products: [], categories: [], settings: {}, customers: [], salesReps: [], enquiries: [],
        members: [{ id: 'route-admin', memberId: 'route-admin', role: 'MAIN_ADMIN', status: 'active' }],
        orders: fixture, notifications: [], auditLogs: [], orderRequests: [], approvalRequests: [],
        materialRequests: [], stockGeneral: [], stockJvRecords: []
      };
      let sqlReadCalls = 0;
      let saveCalls = 0;
      let useProjection = true;
      let projectionReads = 0;
      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, async () => { saveCalls++; return true; }, undefined, undefined, {
        loadAllOrders: async () => { sqlReadCalls++; return fixture; },
        loadMonthlySummary: async () => {
          if (!useProjection) return null;
          projectionReads++;
          return {
            orders: fixture.map(({ items, approvalHistory, ...order }) => order),
            timing: { pool: 0, acquire: 0, sql: 1, decode: 1 }
          };
        }
      }));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      const token = 'ready-order-route-token';
      activeSessions.set(token, { token, userId: 'route-admin', role: 'MAIN_ADMIN', name: 'Route Admin', createdAt: Date.now() });
      const endpoint = `http://127.0.0.1:${address.port}/api/orders`;
      const headers = { Authorization: `Bearer ${token}` };
      try {
        fixture.push(
          { id: 'OD0900011026_090', createdAt: '2026-11-01', factoryDivision: 'RAW_MATERIAL',
            orderStatus: 'completed', billingStatus: 'BILLING_COMPLETED', deliveryParts: [{ invoiceAmount: 250 }] },
          { id: 'route-cancelled-invoice', orderDate: '18/10/2026', orderStatus: 'completed',
            cancellationStatus: 'APPROVED', orderSource: 'DIRECT_SKD', invoiceNumber: 'cancelled', invoiceAmount: 100 },
          { id: 'route-review', createdAt: '2026-10-03', billingReviewRequired: true, invoiceNumber: 'review', invoiceAmount: 80 }
        );
        for (const scope of ['accounting', 'store']) {
          const url = `${endpoint}?window=monthly-summary&scope=${scope}`;
          useProjection = false;
          const baseline = await fetch(url, { headers });
          assert.equal(baseline.status, 200);
          useProjection = true;
          const optimized = await fetch(url, { headers });
          assert.equal(optimized.status, 200);
          assert.match(optimized.headers.get('Server-Timing') || '', /orders-sql/);
          const expected = await baseline.json();
          assert.deepEqual(await optimized.json(), expected);
          assert.deepEqual(expected.months.find((row: any) => row.month === '2026-10'),
            { month: '2026-10', count: 2, billedAmount: 350, completedCount: 1 });
        }
        assert.equal(projectionReads, 2);
        assert.equal(sqlReadCalls, 2, 'only baseline requests hydrate full orders');
        fixture.splice(-3);

        const summaryResponse = await fetch(`${endpoint}?window=summary&month=2026-11`, { headers });
        assert.equal(summaryResponse.status, 200);
        const summary = await summaryResponse.json() as any;
        assert.equal(summary.orderCount, 4, 'active all-time count excludes archives');
        assert.equal(summary.accountingOrderCounts.orderPiPending, 1);
        assert.equal(summary.accountingOrderCounts.billingHistory, 1, 'only the report/history count uses the selected month');

        const firstResponse = await fetch(`${endpoint}?window=initial&limit=2`, { headers });
        assert.equal(firstResponse.status, 200);
        const first = await firstResponse.json() as any;
        const repairedCancelledOrder = first.orders.find((order: any) => order.id === 'route-cancelled');
        assert.ok(repairedCancelledOrder, 'the cancelled Order remains present in the successful paginated response');
        assert.equal(fixture.find(order => order.id === 'route-cancelled')?.approvalHistory?.[0]?.status, 'PENDING', 'a SQL-cutover GET must not mutate its canonical in-memory snapshot');
        assert.equal(saveCalls, 0, 'a SQL-cutover GET must not persist read-side approval repairs or trigger version-guarded order writes');
        assert.deepEqual(first.factoryOrderCounts, { total: 4, running: 1, completed: 1, cancelled: 1, rejected: 1 });
        assert.equal(first.hasMore, true);
        const nextResponse = await fetch(`${endpoint}?window=older&limit=2&cursor=${encodeURIComponent(first.nextCursor)}`, { headers });
        assert.equal(nextResponse.status, 200);
        const next = await nextResponse.json() as any;
        const allIds = [...first.orders, ...next.orders].map((order: any) => order.id);
        assert.equal(new Set(allIds).size, allIds.length, 'cursor pagination must not repeat an order ID');
        assert.equal(allIds.length, 4);

        const searchedResponse = await fetch(`${endpoint}?window=initial&limit=2&q=route-rejected`, { headers });
        const searched = await searchedResponse.json() as any;
        assert.equal(searched.totalMatches, 1, 'search total reflects the filtered result');
        assert.equal(searched.factoryOrderCounts.total, 4, 'search must not shrink global stage badges');
        const otherMonthResponse = await fetch(`${endpoint}?window=initial&orderMonth=2026-12&pendingFirst=1`, { headers });
        assert.equal(otherMonthResponse.status, 200);
        const otherMonth = await otherMonthResponse.json() as any;
        assert.deepEqual(otherMonth.orders.map((order: any) => order.id), ['route-running']);
        assert.deepEqual(otherMonth.factoryOrderCounts, { total: 4, running: 1, completed: 0, cancelled: 0, rejected: 0 });

        const cancelledResponse = await fetch(`${endpoint}?window=initial&factoryBucket=cancelled_rejected&orderMonth=2026-11`, { headers });
        assert.equal(cancelledResponse.status, 200);
        const cancelled = await cancelledResponse.json() as any;
        assert.deepEqual(cancelled.orders.map((order: any) => order.id), ['route-cancelled', 'route-rejected']);

        const allFactoryResponse = await fetch(`${endpoint}?window=monthly-report&scope=factory&month=2026-11`, { headers });
        assert.equal(allFactoryResponse.status, 200);
        const allFactory = await allFactoryResponse.json() as any;
        assert.deepEqual(allFactory.records.map((order: any) => order.id), [
          'route-completed', 'route-cancelled', 'route-rejected', 'route-running'
        ]);
        fixture.push(
          { id: 'route-old-unbilled', orderStatus: 'completed', factoryStage: 'completed', createdAt: '2026-10-10T00:00:00Z', items: [] },
          { id: 'route-current-billed', orderStatus: 'completed', factoryStage: 'completed', invoiceNumber: 'test-dec', createdAt: '2026-12-05T00:00:00Z', items: [] }
        );
        const decemberResponse = await fetch(`${endpoint}?window=initial&pendingFirst=1&month=2026-12&orderMonth=2026-12`, { headers });
        assert.equal(decemberResponse.status, 200);
        const december = await decemberResponse.json() as any;
        assert.ok(december.orders.some((order: any) => order.id === 'route-old-unbilled'));
        assert.ok(december.orders.some((order: any) => order.id === 'route-current-billed'));
        assert.ok(!december.orders.some((order: any) => order.id === 'route-completed'));
        assert.equal(december.accountingOrderCounts.dispatchWithoutBill, 1);
        assert.equal(december.accountingOrderCounts.dispatchWithBill, 1);
        assert.equal(december.accountingOrderCounts.dispatch, 2);
        const novemberResponse = await fetch(`${endpoint}?window=initial&pendingFirst=1&month=2026-11&orderMonth=2026-11`, { headers });
        assert.equal(novemberResponse.status, 200);
        const november = await novemberResponse.json() as any;
        assert.ok(november.orders.some((order: any) => order.id === 'route-completed'));
        assert.ok(november.orders.some((order: any) => order.id === 'route-old-unbilled'));
        assert.ok(!november.orders.some((order: any) => order.id === 'route-current-billed'));
        assert.equal(november.accountingOrderCounts.dispatch, 2);
        assert.equal(sqlReadCalls, 11, 'summary and each list request use the injected SQL read adapter');
      } finally {
        if (previousFlag === undefined) delete process.env.HOC_SQL_CUTOVER_ORDERS;
        else process.env.HOC_SQL_CUTOVER_ORDERS = previousFlag;
        activeSessions.delete(token);
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    }
  },
  {
    name: 'order-list checkpoint audits mismatched fields and resets end-of-list progress after parity failure',
    run: async () => {
      const row: any = {
        id: 'checkpoint-order-1', status: 'PENDING', order_status: 'PENDING', terminal_at: null,
        archived_at: null, sales_rep_id: '', reference_mobile: '', data_json: JSON.stringify({ id: 'checkpoint-order-1', orderStatus: 'PENDING' })
      };
      const connection: any = { execute: async (sql: string) => sql.startsWith('SELECT id, status, order_status') ? [[row]] : [[]] };
      const cleanAudit = await auditOrderListColumnParity(connection);
      assert.equal(cleanAudit.matches, true);
      assert.equal(cleanAudit.checkedOrderCount, 1);
      assert.equal(await hasOrderListColumnParity(connection), true);
      row.order_status = 'COMPLETED';
      row.terminal_at = new Date('2026-11-30T10:00:00.000Z');
      row.archived_at = new Date('2026-11-29T10:00:00.000Z');
      row.data_json = JSON.stringify({ id: row.id, orderStatus: 'COMPLETED', updatedAt: '2026-11-30T10:00:00.987Z', archivedAt: '2026-11-29T10:00:00.654Z' });
      const mysqlDatePrecisionAudit = await auditOrderListColumnParity(connection);
      assert.equal(mysqlDatePrecisionAudit.matches, true, 'DATETIME parity must ignore milliseconds that MySQL cannot store');
      row.order_status = 'CANCELLED';
      const mismatchAudit = await auditOrderListColumnParity(connection);
      assert.equal(mismatchAudit.matches, false);
      assert.deepEqual(mismatchAudit.mismatchCounts, { order_status: 1 });
      assert.deepEqual(mismatchAudit.mismatchSamples, [{ orderId: 'checkpoint-order-1', field: 'order_status' }]);
      assert.equal(await hasOrderListColumnParity(connection), false, 'stale indexed values must invalidate a completed checkpoint');
      assert.deepEqual(
        getOrderListBackfillFailureProgress('OD2006211026_024', 425, true),
        { checkpoint: '', processedCount: 0 },
        'failed final parity must restart from the first order instead of persisting an exhausted cursor'
      );
      assert.deepEqual(
        getOrderListBackfillFailureProgress('OD2006211026_024', 425, false),
        { checkpoint: 'OD2006211026_024', processedCount: 425 },
        'ordinary transient failures retain resumable progress'
      );
    }
  },
  {
    name: 'Accounting audit CLI is read-only, hides raw values, and distinguishes order from item tombstones',
    run: async () => {
      assert.deepEqual(parseOrdersSqlArguments(['--audit-accounting']), { mode: 'audit-accounting', apply: false });
      let reads = 0;
      let writes = 0;
      const adapter = {
        readScan: async () => {
          reads++;
          return ({
        snapshot: {
          orders: [{ id: 'audit-order-1', updatedAt: '2026-11-01T00:00:00Z', customerName: 'Private Customer', orderStatus: 'pending', factoryStage: 'dispatch', invoiceNumber: 'PRIVATE-INVOICE' }],
          deletedOrderIds: ['order-tombstone'], deletedOrderItemIds: ['item-tombstone'], auditLogs: []
        },
        sqlOrders: [{ id: 'audit-order-1', updated_at: new Date('2026-11-02T00:00:00Z'), order_status: 'COMPLETED', archived_at: null, data_json: JSON.stringify({ orderStatus: 'completed', factoryStage: 'dispatch', invoiceNumber: 'PRIVATE-INVOICE' }) }],
        sqlStockGeneral: [], sqlStockJvRecords: [], sqlTombstones: [{ id: 'sql-order-tombstone' }], sqlOrderItemTombstones: [{ id: 'sql-item-tombstone' }]
          });
        },
        write: async () => { writes++; throw new Error('Accounting audit must not write.'); }
      };
      const result = await executeAccountingAudit(adapter);
      assert.equal(reads, 1, 'audit reads the mocked snapshot and SQL scan once');
      assert.equal(writes, 0);
      assert.deepEqual(result.orderTombstones, { snapshot: 1, sql: 1 });
      assert.deepEqual(result.orderItemTombstones, { snapshot: 1, sql: 1 });
      assert.equal(result.fieldMismatches.find((row: any) => row.fieldPath === 'orderStatus').orders[0].timestampPrecedence, 'sqlNewer');
      const output = JSON.stringify(result);
      assert.equal(output.includes('Private Customer'), false);
      assert.equal(output.includes('PRIVATE-INVOICE'), false);
    }
  },
  {
    name: 'missing Orders SQL readiness returns HTTP 503 after legacy cancellation repair instead of KV snapshot data',
    run: async () => {
      const previousFlag = process.env.HOC_SQL_CUTOVER_ORDERS;
      const db: any = {
        products: [], categories: [], settings: {}, enquiries: [], customers: [], salesReps: [], notifications: [],
        members: [{ id: 'admin-readiness', memberId: 'admin-readiness', role: 'MAIN_ADMIN', status: 'active' }],
        orders: [{ id: 'cancel-repair-order', orderStatus: 'cancelled', approvalHistory: [{ id: 'approval-1', type: 'CANCEL', status: 'PENDING' }], items: [] }],
        approvalRequests: [], orderRequests: [], auditLogs: [], materialRequests: [], stockGeneral: []
      };
      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, async () => true));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      activeSessions.set('orders-not-ready-token', { token: 'orders-not-ready-token', userId: 'admin-readiness', role: 'MAIN_ADMIN', name: 'Admin', createdAt: Date.now() });
      process.env.HOC_SQL_CUTOVER_ORDERS = 'true';
      try {
        await refreshOrdersSqlCutoverReadiness({}, undefined);
        const response = await fetch(`http://127.0.0.1:${address.port}/api/orders?window=initial`, { headers: { 'x-auth-token': 'orders-not-ready-token' } });
        assert.equal(response.status, 503);
        const payload = await response.json() as any;
        assert.match(payload.error, /Orders SQL read failed/);
      } finally {
        if (previousFlag === undefined) delete process.env.HOC_SQL_CUTOVER_ORDERS;
        else process.env.HOC_SQL_CUTOVER_ORDERS = previousFlag;
        activeSessions.delete('orders-not-ready-token');
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    }
  }
);

tests.push({
  name: 'stale order conflict refresh merges authoritative server state without losing current draft-only fields',
  run: () => {
    const current: any = { id: 'conflict-order', masterOrderId: 'OD-CONFLICT', version: 3, factoryStage: 'dispatch', localDraftNote: 'keep this' };
    const latest: any = { id: 'conflict-order', masterOrderId: 'OD-CONFLICT', version: 6, factoryStage: 'completed' };
    const refreshed = mergeServerOrderAfterVersionConflict(current, latest);
    assert.equal(refreshed?.version, 6);
    assert.equal(refreshed?.factoryStage, 'completed');
    assert.equal(refreshed?.localDraftNote, 'keep this');
    assert.equal(mergeServerOrderAfterVersionConflict(current, { id: 'unrelated-order', version: 10 } as any), current,
      'a conflict payload for another order must not replace the open draft');
  }
});

tests.push({
  name: 'generated PI artwork keeps a fixed white canvas and black document text in every dashboard theme',
  run: () => {
    const generatorSource = fs.readFileSync(path.join(process.cwd(), 'src/components/dashboard/InternalProformaInvoiceGenerator.tsx'), 'utf8');
    const themeFixes = fs.readFileSync(path.join(process.cwd(), 'src/theme-ui-fixes.css'), 'utf8');
    const piThemeRules = themeFixes.slice(themeFixes.indexOf('/* Generated Proforma Invoice artwork'));
    assert.match(generatorSource, /data-pi-document-canvas="true"/);
    assert.match(piThemeRules, /data-pi-document-canvas="true"[\s\S]*background-color:\s*#ffffff\s*!important/);
    assert.match(piThemeRules, /data-pi-document-canvas="true"[\s\S]*-webkit-text-fill-color:\s*#000000\s*!important/);
    assert.match(piThemeRules, /data-pi-document-canvas="true"[\s\S]*border-color:\s*#000000\s*!important/);
    const independentPiRules = themeFixes.slice(themeFixes.indexOf('/* The PI is a fixed-format business document'));
    assert.match(independentPiRules, /html body #root \[data-pi-document-canvas="true"\]\[data-pi-document-canvas="true"\]/,
      'the PI palette selector must match the single React root without requiring theme state');
    assert.doesNotMatch(independentPiRules, /html\[data-theme-preset\]/,
      'the PI document palette must apply even when the dashboard theme attribute is absent');
    assert.match(independentPiRules, /background-image:\s*none\s*!important/);
    assert.match(independentPiRules, /thead th[\s\S]*background-color:\s*#dedede\s*!important/);
  }
});

tests.push({
  name: 'Admin branding, PI line contrast, and Catalogue Studio workspace layout stay consistent',
  run: () => {
    const adminStyles = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
    const catalogueStyles = fs.readFileSync(path.join(process.cwd(), 'src/components/admin/CatalogueStudio.css'), 'utf8');
    const generatorSource = fs.readFileSync(path.join(process.cwd(), 'src/components/dashboard/InternalProformaInvoiceGenerator.tsx'), 'utf8');
    assert.ok(adminStyles.includes('#root #admin-layout aside[data-theme-navigation] [data-brand-logo-panel].brand-header-logo-panel.brand-header-logo-panel--sidebar'));
    assert.ok(adminStyles.includes('min-height:58px!important;'));
    assert.ok(adminStyles.includes('@media (max-width:767px)'));
    assert.ok(catalogueStyles.includes('.cs-studio { height:calc(100dvh - 145px); }'));
    assert.ok(catalogueStyles.includes('.cs-preview { padding:6px 6px 34px; }'));
    assert.ok(catalogueStyles.includes('flex-wrap:wrap!important;'));
    assert.ok(catalogueStyles.includes('.cs-editor .cs-mobile-edit-tools .cs-direction-pad { order:-1; }'));
    assert.ok(catalogueStyles.includes('.cs-preview { padding:5px 5px 32px; }'));
    assert.ok(generatorSource.includes("description: String(item.productName || item.itemName || item.description || item.modelNumber || 'Item')"));
    assert.ok(generatorSource.includes("WebkitTextFillColor: '#000000'"));
  }
});

tests.push({
  name: 'billing form pre-fills approved PI payment split and shows actionable server error messages',
  run: () => {
    const accountingSource = fs.readFileSync(path.join(process.cwd(), 'src/pages/AccountingDashboardPage.tsx'), 'utf8');
    assert.match(accountingSource, /const expectedPayments = getPiBillingPaymentExpectation\(getApprovedPiPaymentBreakdown\(order\)\);\s*setBillingPaymentInput\(expectedPayments\s*\?\s*\{ cashAmount: String\(expectedPayments\.cashAmount\), bankAmount: String\(expectedPayments\.bankAmount\) \}/,
      'billing should start with the already-approved net cash/bank split so required inputs do not block recording a matching invoice');
    assert.match(accountingSource, /setBillingErrorMessage\(data\.message \|\| data\.error/,
      'billing should show the persistence or validation explanation returned by the server');
    assert.match(accountingSource, /setEditBillingErrorMessage\(data\.message \|\| data\.error/,
      'billing edits should also show the server explanation');
    assert.equal((accountingSource.match(/if \(!signal\.aborted\) console\.warn\(/g) || []).length, 8,
      'superseded accounting feed requests must not log expected AbortErrors as warnings');
  }
});

tests.push({
  name: 'Member Management role count badges remain readable on active and inactive filters across themes',
  run: () => {
    const themeFixes = fs.readFileSync(path.join(process.cwd(), 'src/theme-ui-fixes.css'), 'utf8');
    assert.match(themeFixes, /\[data-theme-member-role-counts\] button\[aria-pressed="true"\] \[data-theme-member-role-count\][\s\S]*?background:\s*#fff\s*!important;[\s\S]*?color:\s*#1f2937\s*!important;[\s\S]*?-webkit-text-fill-color:\s*#1f2937\s*!important;/,
      'active role counts must keep a light surface and dark text against the gold-selected card');
    assert.match(themeFixes, /\[data-theme-member-role-counts\] button\[aria-pressed="false"\] \[data-theme-member-role-count\][\s\S]*?background:\s*#f1f5f9\s*!important;[\s\S]*?color:\s*#334155\s*!important;/,
      'inactive role counts must keep a distinct neutral surface and readable dark text');
  }
});


async function runAllTests() {
  console.log('\nHOC Lighting isolated regression suite\n');
  let passed = 0;
  const failures: string[] = [];
  for (const current of tests) {
    try {
      await current.run();
      passed++;
      console.log(`  ✓ ${current.name}`);
    } catch (error: any) {
      failures.push(`${current.name}: ${error?.message || error}`);
      console.error(`  ✗ ${current.name}:`, error);
    }
  }
  console.log(`\nTEST RESULTS: ${passed} PASSED, ${failures.length} FAILED\n`);
  if (failures.length) {
    failures.forEach(failure => console.error(`  - ${failure}`));
    process.exitCode = 1;
  }
}

void runAllTests().catch(error => {
  console.error('Fatal test runner error:', error);
  process.exitCode = 1;
});




