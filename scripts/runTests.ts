import fs from 'fs';
import path from 'path';
import assert from 'assert/strict';
import express from 'express';
import { activeSessions, revokeStaffSessions, createCrmRouter, globalAccessLockDurationMs, hashPassword, isGlobalAccessLockActive } from '../server/crmServer';
import { INVALID_LOGIN_MESSAGE } from '../src/utils/authMessages';
import { getLoginEnterAction } from '../src/utils/loginKeyboardUtils';
import { safeSettingsValue } from '../src/utils/safeSettingsValue';
import { addDeletedRecordIds, filterDeletedRecords } from '../server/customerDeletionUtils';
import { cloneSnapshotForPersistence, mergeRelationalRecords, mergeRelationalSettings } from '../server/persistenceUtils';
import { collectDeletedOrderIdsFromAuditLogs } from '../server/mysqlAdapter';
import { ORDER_ITEM_SUGGESTION_SEED } from '../server/orderItemSuggestionSeed';
import { normalizeOrderSuggestionType, normalizeOrderSuggestionValue } from '../server/orderItemSuggestionUtils';
import { formatUniversalItemLine, getAlternatingOrderCardClass, isOrderCancelled } from '../src/utils/universalOrderItemUtils';
import { getOrderStatusDistribution, getOrderStatusPresentation } from '../src/utils/crmOrderStatusUtils';
import { isPreviousDeploymentMarker, resolveHostingerDeploymentId, resolveHostingerPersistentUploadsDir } from '../server/uploadStorageUtils';
import { sanitizeCustomerOrderNestedFinancials, sanitizeOperationalOrderFinancials } from '../server/customerOrderSanitizer';
import { privateMediaOwners, canViewPrivateMedia } from '../server/privateMediaAccess';

type Test = { name: string; run: () => void | Promise<void> };
const tests: Test[] = [
  {
    name: 'F14: operational order projection hides financials but retains factory stages and quantities',
    run: () => {
      const original = {
        id:'f14-o1', factoryStage:'material_issued', billingStatus:'BILLING_PENDING',
        materialIssuedQty:5, readyStockQty:1, invoiceAmount:12345,
        invoicePdfUrl:'/uploads/private-invoice.pdf', stockJvRecords:[{jvNumber:'JV-SECRET'}],
        items:[{quantity:6,modelNumber:'COB-1',quotedPrice:800}],
        orderAuditTrail:[{description:'Invoice due INR 8,000', metadata:{totalAmount:8000}}]
      };
      const safe:any = sanitizeOperationalOrderFinancials(original);
      assert.equal(safe.factoryStage,'material_issued');
      assert.equal(safe.billingStatus,'BILLING_PENDING');
      assert.equal(safe.materialIssuedQty,5);
      assert.equal(safe.readyStockQty,1);
      assert.equal(safe.invoiceAmount,undefined);
      assert.equal(safe.invoicePdfUrl,undefined);
      assert.equal(safe.stockJvRecords,undefined);
      assert.equal(safe.items[0].quotedPrice,undefined);
      assert(!safe.orderAuditTrail[0].description.includes('8,000'));
      assert.equal(original.invoiceAmount,12345,'canonical data unchanged');
    }
  },
  {
    name: 'F14: rejects forged admin tokens, scopes customer orders and removes staff passwords',
    run: async () => {
      const db: any = {
        products: [], categories: [], settings: {}, admin: {}, salesReps: [{id:'repA',name:'Rep A',status:'active',mobile:'9999999999',plainPassword:'SECRET-REP'}],
        customers:[{id:'b-customer',status:'active',fullName:'Buyer A'}],
        members:[{id:'test-staff',memberId:'STAFF1',name:'Test Staff',role:'ACCOUNTING',status:'active',plainPassword:'SECRET-PASSWORD',passwordHash:'private-hash'}],
        orders:[
          {id:'my-order',masterOrderId:'my-order',customerId:'b-customer',salesRepId:'repA',items:[],orderStatus:'pending',orderAuditTrail:[]},
          {id:'other-order',masterOrderId:'other-order',customerId:'somebody-else',salesRepId:'repB',items:[],orderStatus:'pending',orderAuditTrail:[]}
        ], enquiries:[],notifications:[],auditLogs:[],orderRequests:[],approvalRequests:[],materialRequests:[],stockGeneral:[],stockJvRecords:[]
      };
      const app = express();
      app.use(express.json());
      app.use('/api',createCrmRouter(()=>db,()=>{}));
      const server = app.listen(0,'127.0.0.1');
      await new Promise<void>(resolve=>server.once('listening',resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      const url = 'http://127.0.0.1:' + address.port + '/api';
      const headers = (token:string) => ({Authorization:'Bearer '+token});
      try {
        assert.equal((await fetch(url+'/orders')).status,401);
        assert.equal((await fetch(url+'/orders',{headers:headers('hoc-admin-auth-token-valid')})).status,401);
        assert.equal((await fetch(url+'/members',{headers:headers('cust-token-b-customer-12345')})).status,403);
        const adminMembers = await fetch(url+'/members',{headers:headers('admin_master_session')});
        assert.equal(adminMembers.status,200);
        const members = await adminMembers.json() as any[];
        assert.equal(members[0].plainPassword,undefined);
        assert.equal(members[0].passwordHash,undefined);
        const mine = await fetch(url+'/orders',{headers:headers('cust-token-b-customer-12345')});
        assert.equal(mine.status,200);
        assert.deepEqual((await mine.json() as any[]).map(o=>o.id),['my-order']);
        assert.equal((await fetch(url+'/orders/other-order',{headers:headers('cust-token-b-customer-12345')})).status,404);
        const cancelOther = await fetch(url+'/orders/other-order/requests',{
          method:'POST',headers:{...headers('cust-token-b-customer-12345'),'Content-Type':'application/json'},
          body:JSON.stringify({requestType:'CANCELLATION',reason:'not mine'})
        });
        assert.equal(cancelOther.status,404);
        const publicReps = await fetch(url+'/sales-reps?all=true');
        assert.equal(publicReps.status,200);
        assert.equal((await publicReps.json() as any[])[0].plainPassword,undefined);
      } finally {
        await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
      }
    }
  },
  {
    name: 'F14: uploaded PI is visible only to its authorized customer; internal invoice denied',
    run: () => {
      const db:any = {orders:[{
        id:'order-private',customerId:'buyer-1',salesRepId:'rep-1',
        invoicePdfUrl:'/uploads/bill-sensitive.pdf',
        piRevisions:[{piFileUrl:'/uploads/approved-pi.pdf',isCurrentApproved:true,visibleToCustomer:true}],
        materialIssuedPhoto:'/uploads/material-sensitive.jpg'
      }]};
      assert(privateMediaOwners('bill-sensitive.pdf',db));
      assert.equal(canViewPrivateMedia('approved-pi.pdf',db,{role:'customer',userId:'buyer-1'}),true);
      assert.equal(canViewPrivateMedia('approved-pi.pdf',db,{role:'customer',userId:'buyer-2'}),false);
      assert.equal(canViewPrivateMedia('bill-sensitive.pdf',db,{role:'customer',userId:'buyer-1'}),false);
      assert.equal(canViewPrivateMedia('bill-sensitive.pdf',db,{role:'ACCOUNTING',userId:'accountant'}),true);
      assert.equal(canViewPrivateMedia('material-sensitive.jpg',db,{role:'customer',userId:'buyer-1'}),false);
      assert.equal(canViewPrivateMedia('material-sensitive.jpg',db,{role:'SALES_REPRESENTATIVE',userId:'rep-2'}),false);
    }
  },
  {
    name: 'Option B preserves historical stages while supporting optional staff, archive and delivery metadata',
    run: async () => {
      const baseOrder: any = {
        id: 'b-completed', masterOrderId: 'b-completed', customerId: 'b-customer',
        customerName: 'B Customer', customerShopName: 'B Shop',
        salesRepId: 'b-rep', salesRepName: 'Rep', orderStatus: 'completed',
        factoryStage: 'completed', biltyPhotoUrl: 'https://example.test/bilty.jpg',
        items: [{ id: 'item1', modelNumber: 'LED', quantity: 5 }],
        piRequired: true, piStatus: 'PI_APPROVED',
        currentApprovedPi: undefined, orderAuditTrail: [], createdAt: new Date().toISOString()
      };
      const db: any = {
        products: [], categories: [], settings: {}, admin: {}, customers: [{ id: 'b-customer', status: 'active' }],
        members: [
          { id: 'b-prod', name: 'Production Worker', role: 'PRODUCTION_TEAM', status: 'active' },
          { id: 'b-factory', name: 'Factory Head', role: 'FACTORY_MANAGER', status: 'active' }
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
        assert((await customerOrders.json() as any[]).some(o => o.id === 'b-completed'),
          'customer must keep access to own archived order history');
        const customerTracking = await fetch(base + '/orders/master-tracking', {
          headers: { Authorization: 'Bearer cust-token-b-customer-12345' }
        });
        assert.equal(customerTracking.status, 403, 'customer must not see staff tracking with financials');

        const restore = await post('/orders/b-completed/restore');
        assert.equal(restore.status, 200);
        assert.equal(baseOrder.archivedAt, undefined);
        const delivered = await post('/orders/b-completed/confirm-delivery');
        assert.equal(delivered.status, 200);
        assert.equal(baseOrder.deliveryStatus, 'DELIVERED');
        assert.equal(baseOrder.orderStatus, 'completed');
        assert.equal(baseOrder.factoryStage, 'completed');
        const deliveredAgain = await post('/orders/b-completed/confirm-delivery');
        assert.equal(deliveredAgain.status, 200);
        const duplicateDelivery: any = await deliveredAgain.json();
        assert.equal(duplicateDelivery.unchanged, true, 'repeated delivery confirmation must be idempotent');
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
        customerShopName: 'Test shop'
      };
      const cleaned: any = sanitizeCustomerOrderNestedFinancials(order);
      assert.equal(order.stockJvRecords.length, 1, 'original data must remain untouched');
      assert.equal(order.orderAuditTrail[0].metadata.invoiceAmount, 1250);
      assert.equal(cleaned.stockJvRecords, undefined);
      assert.equal(cleaned.orderAuditTrail[0].metadata.invoiceAmount, undefined);
      assert.equal(cleaned.orderAuditTrail[0].metadata.nested.quotedPrice, undefined);
      assert.equal(cleaned.orderAuditTrail[0].metadata.nested.note.includes('400'), false);
      assert.equal(cleaned.orderAuditTrail[0].description.includes('1,250'), false);
      assert.equal(cleaned.items[0].price, undefined);
      assert.equal(cleaned.items[0].configurations[0].cct, '3K');
      assert.equal(cleaned.customerShopName, 'Test shop');
    }
  },
  {
    name: 'workflow regression: inquiry rejection, material shortage, Admin cancellation notice and terminal guards',
    run: async () => {
      const db: any = {
        products: [], categories: [], settings: {}, admin: {},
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
        }],
        enquiries: [{
          id: 'inq-work', status: 'contacted', inquiryPiRequired: true, inquiryPiStatus: 'PENDING',
          customerName: 'Test', customerShopName: 'Test shop', salesRepId: 'rep-work'
        }],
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
      const post = (url: string, body: any, token = 'admin_master_session') => fetch(base + url, {
        method: 'POST', headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }, body: JSON.stringify(body)
      });
      try {
        // A pending Estimate PI must not stop a sales representative rejecting the inquiry.
        const reject = await fetch(base + '/crm/enquiries/inq-work/status', {
          method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin_master_session' },
          body: JSON.stringify({ status: 'rejected', rejectionReason: 'Cancelled by customer' })
        });
        assert.equal(reject.status, 200);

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
        const stockCheck = await post('/orders/order-stock/production-stock-check', { readyStockQty: 0, manufacturingQty: 6, updatedBy: 'Production' });
        assert.equal(stockCheck.status, 200);
        assert(db.notifications.some((n: any) => n.recipientId === 'store-work' && n.masterOrderId === 'order-stock'),
          'production stock check must notify Store');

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
        const productionDone = await post('/orders/order-reported/production-complete', { producedQuantity: 2, updatedBy: 'Production' });
        assert.equal(productionDone.status, 200);
        const reported = db.orders.find((o: any) => o.id === 'order-reported');
        assert.equal(reported.producedQty, 3, 'legacy deliverable math must still use issued quantity');
        assert.equal(reported.productionReportedQty, 2, 'separately preserve actual quantity submitted by production');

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
    run: () => {
      const savedSessions = new Map(activeSessions);
      try {
        activeSessions.clear();
        for (const role of ['customer', 'MAIN_ADMIN', 'SALES_REPRESENTATIVE', 'SALES_HEAD', 'FACTORY_MANAGER', 'PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE', 'ACCOUNTING']) {
          activeSessions.set(role, { token: role, userId: role, role: role as any, name: role, identifier: role, createdAt: Date.now() });
        }
        revokeStaffSessions();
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
        adminGlobalAccessLock: { startedAt: now, until: now + 60000 },
        members: [
          { id: 'inactive-staff', memberId: 'inactive-staff', role: 'FACTORY_MANAGER', status: 'inactive', passwordHash: hashPassword('correct-password') },
          { id: 'active-staff', memberId: 'active-staff', role: 'ACCOUNTING', status: 'active', passwordHash: hashPassword('correct-password') }
        ], salesReps: [], customers: [], orders: [], settings: {},
        admin: { email: 'admin@example.test', passwordHash: 'unused' },
        enquiries: [], notifications: [], auditLogs: [], otpLogs: [],
        orderRequests: [], materialRequests: [], stockGeneral: []
      };
      db.customers.push({ id: 'customer-lock-test', username: 'customer-lock-test', fullName: 'Customer', shopName: 'Test shop', mobile: '9000012345', email: '', status: 'active', isVerified: true, passwordHash: hashPassword('customer-password') });
      assert.equal(isGlobalAccessLockActive(db, now), true);
      assert.equal(isGlobalAccessLockActive(db, now + 60000), false);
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
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: 'staff', password: 'wrong' })
        });
        assert.equal(login.status, 401);
        const lockResponse = await login.json();
        assert.deepEqual(lockResponse, { error: INVALID_LOGIN_MESSAGE });

        const heartbeat = await fetch(`${base}/auth/validate-session?role=member&id=staff`);
        assert.equal(heartbeat.status, 200);
        assert.deepEqual(await heartbeat.json(), { valid: false, reason: 'login_required' });

        const protectedRequest = await fetch(`${base}/orders`, { headers: { 'x-auth-token': 'member-token-staff-123' } });
        assert.equal(protectedRequest.status, 401);
        assert.deepEqual(await protectedRequest.json(), { error: INVALID_LOGIN_MESSAGE });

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
        for (const identifier of ['admin', 'active-staff', 'inactive-staff']) {
          const blocked = await fetch(`${base}/auth/member-login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier, password: 'correct-password' })
          });
          assert.equal(blocked.status, 401);
          assert.deepEqual(await blocked.json(), { error: INVALID_LOGIN_MESSAGE });
        }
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

        db.adminGlobalAccessLock.until = Date.now() - 1;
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
    name: 'suggestions normalize supply type and values',
    run: () => {
      assert.equal(normalizeOrderSuggestionType('Finished'), 'Finish');
      assert.equal(normalizeOrderSuggestionType('skd'), 'SKD');
      assert.equal(normalizeOrderSuggestionType('HOUSING'), 'Housing');
      assert.equal(normalizeOrderSuggestionType('unknown'), null);
      assert.equal(normalizeOrderSuggestionValue('  101   8W RD WH 3K  '), '101 8w rd wh 3k');
    }
  },
  {
    name: 'suggestion catalogues contain non-empty, unique normalized entries',
    run: () => {
      for (const [type, entries] of Object.entries(ORDER_ITEM_SUGGESTION_SEED)) {
        assert(entries.length > 0, `${type} must contain suggestions`);
        const values = entries.map(normalizeOrderSuggestionValue);
        assert(values.every(Boolean), `${type} cannot contain blank suggestions`);
        assert.equal(new Set(values).size, values.length, `${type} entries must be unique`);
      }
      assert.equal(ORDER_ITEM_SUGGESTION_SEED.Finish.length, 1589);
      assert.equal(ORDER_ITEM_SUGGESTION_SEED.Housing.length, 488);
    }
  },
  {
    name: 'legacy HOC-DIRECT order lines preserve the actual product specification',
    run: () => assert.equal(formatUniversalItemLine({
      productName: '503 20W BK 4K LPF', description: '503 20W BK 4K LPF',
      variant: 'Finish · 503 20W BK 4K LPF', modelNumber: 'HOC-DIRECT',
      supplyType: 'Finish', quantity: 50, unit: 'PCS'
    }), 'Finish 503 20W BK 4K LPF 50PCS')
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
    name: 'only an administrator can delete a cancelled order and its durable tombstone is saved',
    run: async () => {
      const db: any = {
        products: [], categories: [], settings: {}, admin: {}, enquiries: [], customers: [], salesReps: [],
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
      try {
        const repDelete = await fetch(endpoint, { method: 'DELETE', headers: { 'x-auth-token': 'member-token-sales-1-test' } });
        assert.equal(repDelete.status, 403, 'unrelated Sales Rep may not discover a cancelled order');
        assert.equal(db.orders.length, 1, 'sales roles cannot delete cancelled orders');

        const adminDelete = await fetch(endpoint, { method: 'DELETE', headers: { 'x-auth-token': 'admin_master_session' } });
        assert.equal(adminDelete.status, 200);
        assert.equal(db.orders.length, 0, 'the deleted order is removed from the canonical database');
        assert.deepEqual(db.deletedOrderIds, ['order-cancel-1']);
        assert.equal(persistedDb, db, 'the database save callback runs before successful deletion is returned');
      } finally {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    }
  },
  {
    name: 'cancelled orders have their own CRM chart slice, not an active stage',
    run: () => {
      const data = getOrderStatusDistribution([
        { orderStatus: 'cancelled', factoryStage: 'material_requested' } as any,
        { orderStatus: 'pending', factoryStage: 'material_requested' } as any
      ]);
      assert.deepEqual(data.map(item => [item.statusKey, item.value]), [
        ['material_requested', 1], ['cancelled', 1]
      ]);
      assert.equal(data.find(item => item.statusKey === 'cancelled')?.color, '#ef4444');
    }
  },
  {
    name: 'order card backgrounds alternate predictably',
    run: () => {
      assert.notEqual(getAlternatingOrderCardClass(0), getAlternatingOrderCardClass(1));
      assert.equal(getAlternatingOrderCardClass(2), getAlternatingOrderCardClass(0));
      assert.match(getAlternatingOrderCardClass(5, true), /cancelled-order-row/);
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
    name: 'product PDF generator exports its public entry point',
    run: async () => {
      const { generateProductPdf } = await import('../server/productPdfGenerator');
      assert.equal(typeof generateProductPdf, 'function');
    }
  }
];

async function runAllTests() {
  console.log('\nHOC Lighting isolated regression suite\n');
  let passed = 0;
  const failures: string[] = [];
  for (const current of tests) {
    // Tests must register actual server-side sessions. A token's spelling alone
    // must never authorize anything in production or in regression tests.
    const now = Date.now();
    for (const fixture of [
      { token: 'admin_master_session', userId: 'member-admin-1', role: 'MAIN_ADMIN' },
      { token: 'cust-token-b-customer-12345', userId: 'b-customer', role: 'customer' },
      { token: 'member-token-sales-1-test', userId: 'sales-1', role: 'SALES_REPRESENTATIVE' },
      { token: 'member-token-staff-123', userId: 'staff-lock-test', role: 'FACTORY_MANAGER' },
      { token: 'member-token-active-staff-123', userId: 'staff-active-test', role: 'FACTORY_MANAGER' }
    ]) activeSessions.set(fixture.token, {
      token: fixture.token, userId: fixture.userId, role: fixture.role as any,
      name: fixture.role, identifier: fixture.userId, createdAt: now
    });
    try {
      await current.run();
      passed++;
      console.log(`  ✓ ${current.name}`);
    } catch (error: any) {
      failures.push(`${current.name}: ${error?.message || error}`);
      console.error(`  ✗ ${current.name}: ${error?.stack || error}`);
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
