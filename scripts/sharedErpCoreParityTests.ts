import assert from 'node:assert/strict';
import {
  getBillingDisplayState,
  isAccountingBillingCompletedOrder,
  isAccountingBillingPendingOrder,
  isOperationalBillingPendingOrder
} from '../shared/erp/accountingBillingQueue';
import * as newViewBilling from '../src/utils/accountingBillingQueue';
import * as oldViewBilling from '../src-legacy/utils/accountingBillingQueue';

// All three view entry points must expose the exact same canonical functions.
for (const [name, sharedFn] of Object.entries({
  getBillingDisplayState,
  isAccountingBillingCompletedOrder,
  isAccountingBillingPendingOrder,
  isOperationalBillingPendingOrder
})) {
  assert.equal(newViewBilling[name as keyof typeof newViewBilling], sharedFn, `New/Gemini ${name} must re-export the shared implementation`);
  assert.equal(oldViewBilling[name as keyof typeof oldViewBilling], sharedFn, `Old ${name} must re-export the shared implementation`);
}

const completeInvoice = {
  billingStatus: 'BILLING_PENDING',
  invoiceNumber: 'INV-1001',
  finalInvoiceAmount: 1250,
  billingReconciliationProgress: { pending: false }
};
assert.equal(isAccountingBillingCompletedOrder(completeInvoice), true);
assert.equal(isAccountingBillingPendingOrder(completeInvoice), false);
assert.equal(getBillingDisplayState(completeInvoice), 'BILLING_COMPLETED');

const reviewRequired = {
  billingStatus: 'BILLING_PENDING',
  invoiceNumber: 'INV-1002',
  finalInvoiceAmount: 1250,
  billingReviewRequired: true
};
assert.equal(isAccountingBillingCompletedOrder(reviewRequired), false);
assert.equal(isAccountingBillingPendingOrder(reviewRequired), true);

const partialDelivery = {
  billingStatus: 'BILLING_PENDING',
  invoiceNumber: 'INV-1003',
  totalDeliverableQty: 10,
  deliveryParts: [{ status: 'billed', quantity: 4 }]
};
assert.equal(isAccountingBillingCompletedOrder(partialDelivery), false);
assert.equal(isAccountingBillingPendingOrder(partialDelivery), true);

const cancelled = { billingStatus: 'BILLING_PENDING', isCancelled: true };
assert.equal(isAccountingBillingPendingOrder(cancelled), false);

const childOrder = { billingStatus: 'NOT_TRIGGERED', mixedParentBillingStatus: 'BILLING_PENDING' };
assert.equal(isOperationalBillingPendingOrder(childOrder), true);
childOrder.mixedParentBillingStatus = 'BILLING_COMPLETED';
assert.equal(isOperationalBillingPendingOrder(childOrder), false);

console.log('Shared ERP billing core parity checks passed for Old, New and Gemini view entry points.');
