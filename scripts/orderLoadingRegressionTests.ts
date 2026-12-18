import assert from 'node:assert/strict';
import { buildOrderApprovalCenter } from '../server/orderApprovalCenter';
import { mergeNotificationReadState } from '../server/notificationParity';
import { createCrmEnquiryDraftMiddleware } from '../server/crmEnquiryHandlers';

const pending = { id: 'gate-1', orderId: 'order-1', type: 'CANCEL', status: 'PENDING' };
const approved = { ...pending, status: 'APPROVED', adminDecisionAt: '2026-12-17T10:00:00Z' };
const modification = { id: 'request-1', masterOrderId: 'master-1', status: 'REJECTED' };
const center = buildOrderApprovalCenter([
  { id: 'order-1', masterOrderId: 'master-1', shopName: 'Test shop',
    pendingApproval: pending, approvalHistory: [approved], modificationRequests: [modification] },
  { id: 'unrelated', shopName: 'Other shop' }
], [modification], [pending]);
assert.equal(center.approvals.length, 1);
assert.equal(center.approvals[0].status, 'APPROVED');
const reconciled = buildOrderApprovalCenter([
  { id: 'order-1', orderStatus: 'cancelled', updatedAt: '2026-12-17T10:00:00Z', pendingApproval: pending }
], [], [pending]);
assert.equal(reconciled.approvals[0].status, 'APPROVED');
assert.equal(pending.status, 'PENDING', 'Reading history must not mutate the source');
assert.equal(center.requests.length, 1);
assert.deepEqual(center.orders.map(order => order.id), ['order-1']);
assert.deepEqual(buildOrderApprovalCenter([], [modification], []).requests, [modification]);
assert.deepEqual(mergeNotificationReadState(
  { id: 'n', readBy: ['a'], title: 'Notice' },
  { id: 'n', readBy: ['b', 'a'], acknowledgedBy: ['b'], read: true }
), { id: 'n', readBy: ['b', 'a'], title: 'Notice', acknowledgedBy: ['b'], read: true });

const calls: any[] = [];
let finish!: (value: any) => void;
const result = new Promise<any>(resolve => { finish = resolve; });
const middleware = createCrmEnquiryDraftMiddleware({
  enabled: () => true,
  getDatabase: () => ({ enquiries: [], customers: [], salesReps: [] }),
  repository: { listCrmRecords: async (options: any) => {
    calls.push(options);
    return { records: [{ id: 'e-1', inquiryItems: [{ productName: 'Test' }] }], totalMatches: 51,
      hasMore: true, nextCursor: 'cursor-token', statusCounts: {} };
  } } as any
});
middleware(
  { method: 'GET', path: '/crm/enquiries', query: { paged: 'true', limit: '50' },
    user: { role: 'MAIN_ADMIN', userId: 'admin' } } as any,
  { status() { return this; }, json: finish } as any,
  () => { throw new Error('Unexpected route fallthrough'); }
);
const page = await result;
assert.equal(calls.length, 1, 'Only the requested inquiry page is read');
assert.equal(calls[0].slim, false, 'Item details remain available for the expanded row');
assert.equal(page.records[0].inquiryItems[0].productName, 'Test');
assert.equal(page.nextCursor, 'cursor-token');
console.log('Order loading and notification parity regressions passed.');
