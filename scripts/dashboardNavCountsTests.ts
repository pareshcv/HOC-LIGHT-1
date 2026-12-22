import assert from 'node:assert/strict';
import { computeAdminDashboardNavCounts } from '../shared/erp/dashboardNavCounts';

const orders: any[] = [
  { id: 'PI-NEW', piRequired: true, piStatus: 'PENDING', factoryDivision: 'PRODUCTION_LINE', factoryStage: 'in_production', orderStatus: 'confirmed' },
  { id: 'ISSUE-JV', factoryDivision: 'PRODUCTION_LINE', factoryStage: 'material_issued', materialStatus: 'FULL_ISSUED', stockJournalStatus: 'PENDING', orderStatus: 'confirmed' },
  { id: 'STOCK-CHANGE', factoryDivision: 'PRODUCTION_LINE', factoryStage: 'in_production', finishedStockChangeRequest: { status: 'PENDING' }, orderStatus: 'confirmed' },
  { id: 'BILLING', factoryDivision: 'PRODUCTION_LINE', factoryStage: 'billing', billingStatus: 'BILLING_PENDING', orderStatus: 'confirmed' },
  { id: 'FACTORY-NEW', factoryStage: 'new_order', orderStatus: 'pending' },
  { id: 'STORE-NEW', factoryDivision: 'RAW_MATERIAL', orderSource: 'DIRECT_SKD', factoryStage: 'material_requested', materialStatus: 'REQUESTED', orderStatus: 'confirmed' },
  { id: 'MIX-A', masterOrderId: 'MIX-1', mixedParentOrderId: 'MIX-1', mixedPartCode: 'A', factoryDivision: 'RAW_MATERIAL', orderSource: 'DIRECT_SKD', factoryStage: 'material_requested', orderStatus: 'confirmed' },
  { id: 'MIX-B', masterOrderId: 'MIX-1', mixedParentOrderId: 'MIX-1', mixedPartCode: 'B', factoryDivision: 'PRODUCTION_LINE', factoryStage: 'in_production', orderStatus: 'confirmed' },
  { id: 'APPROVAL-ORDER', orderStatus: 'confirmed', approvalHistory: [{ id: 'REQ-1', type: 'CANCEL', status: 'PENDING', orderId: 'APPROVAL-ORDER' }] }
];

const counts = computeAdminDashboardNavCounts({
  orders,
  inquiries: [
    { id: 'INQ-NEW', inquiryPiRequired: true, inquiryPiStatus: 'PENDING', status: 'pending' },
    { id: 'INQ-SALES', inquiryPiRequired: true, inquiryPiStatus: 'GENERATED', status: 'pending' },
    { id: 'INQ-WON', inquiryPiRequired: true, inquiryPiStatus: 'PENDING', status: 'converted', wonOrderId: 'OD-1' }
  ],
  approvalRequests: [
    { id: 'REQ-1', type: 'CANCEL', status: 'PENDING', orderId: 'APPROVAL-ORDER', createdAt: '2026-12-22T09:00:00Z' },
    { id: 'REQ-1-COPY', type: 'CANCEL', status: 'PENDING', orderId: 'APPROVAL-ORDER', createdAt: '2026-12-22T09:00:00Z' },
    { id: 'REQ-2', type: 'CANCEL', status: 'APPROVED', orderId: 'APPROVAL-ORDER' }
  ],
  orderRequests: [],
  mountingPcbStockJournals: [
    { id: 'PCB-PENDING', status: 'PENDING' },
    { id: 'PCB-POSTED', status: 'POSTED' }
  ]
});

assert.equal(counts.orderApprovals, 1, 'Pending approval copies must be deduplicated and approved requests excluded');
assert.equal(counts.crmRunningOrders, 7, 'CRM count includes all active company master orders');
assert.equal(counts.accountingBreakdown.inquiryPi, 1, 'Inquiry PI count excludes sales-approval and converted inquiries');
assert.equal(counts.accountingBreakdown.orderPi, 1, 'Order PI count includes only new PI requests');
assert.equal(counts.accountingBreakdown.materialIssueJv, 1, 'Material issue JV count includes pending issue journal');
assert.equal(counts.accountingBreakdown.stockChangeOrRevision, 1, 'Stock change/revision count includes pending accounting action');
assert.equal(counts.accountingBreakdown.pcbMountJv, 1, 'PCB JV count excludes posted records');
assert.equal(counts.accountingBreakdown.billing, 1, 'Billing count includes pending billing');
assert.equal(counts.accountingPiHub, 6, 'Accounting badge is the sum of the six outstanding work categories');
assert.equal(counts.factoryIncoming, 1, 'Factory badge counts only unrouted new incoming orders');
assert.equal(counts.productionLine, 5, 'Production badge counts active production-line orders including mixed Part B');
assert.equal(counts.storeKeeper, 3, 'Store Keeper badge includes direct SKD, active production material handoff, and mixed Part A but not mixed Part B');

console.log('PASS admin dashboard nav count formulas and exclusions');
