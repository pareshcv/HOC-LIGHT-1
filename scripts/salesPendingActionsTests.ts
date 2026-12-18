import assert from 'node:assert/strict';
import { inquiryPendingActions, orderPendingActions, publishSalesCardNotices, getSalesCardNotices, noticesForOrder, summarizeSalesCardQuantity } from '../src/utils/salesPendingActions';
const inquiry = { id: 'en1', status: 'pending', inquiryPiRequired: true, inquiryPiStatus: 'GENERATED', reminderDate: '2026-12-15', reminderStatus: 'pending' } as any;
assert.deepEqual(inquiryPendingActions(inquiry, '2026-12-16').map(x => x.key), ['contact', 'inquiry-pi', 'followup']);
assert.deepEqual(inquiryPendingActions({ ...inquiry, wonOrderId: 'od1' }, '2026-12-16'), []);
assert.deepEqual(inquiryPendingActions({ ...inquiry, status: 'contacted', inquiryPiStatus: 'PENDING', reminderStatus: 'completed' }, '2026-12-16'), []);
const order = { id: 'od1', masterOrderId: 'master1', piRequired: true, piStatus: 'PI_CREATED', orderStatus: 'confirmed' } as any;
assert.equal(orderPendingActions(order)[0].key, 'order-pi');
assert.equal(orderPendingActions({ ...order, piStatus: 'PI_REVISION_REQUIRED' })[0].label, 'Review PI revision');
assert.deepEqual(orderPendingActions({ ...order, orderStatus: 'cancelled' }), []);
publishSalesCardNotices([
  { id: 'n1', eventId: 'e1', orderId: 'od1', requiresAcknowledgement: true },
  { id: 'n2', eventId: 'e1', orderId: 'od1', requiresAcknowledgement: true },
  { id: 'n3', masterOrderId: 'master1', read: true },
  { id: 'n4', orderId: 'od2', read: false }
]);
assert.equal(noticesForOrder(getSalesCardNotices(), order).length, 1);
assert.deepEqual(summarizeSalesCardQuantity([{ quantity: 2, unit: 'Pcs' }, { quantity: 3, unit: 'Pcs' }, { quantity: 10, isRejected: true }]), { quantity: 5, quantityUnit: 'Pcs' });
publishSalesCardNotices([]);
console.log('Sales card action and quantity checks passed.');
