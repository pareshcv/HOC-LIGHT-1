import { isAccountingOrderPiNewRequest, isAccountingStockJournalPending, isAccountingFinishedStockChangePending, isAccountingBillingPending } from './accountingOrderQueuePredicates';
import { isProductionLineOrder } from '../../src/utils/orderQueuePredicates';
import { classifyFactoryOrderTab } from '../../src/utils/crmOrderStatusUtils';
import { isMixedLinePart, isMixedPipelineScopeOrder } from '../../src/utils/mixedOrderWorkflow';
import { isOrderCancelled, isOrderRejected } from '../../src/utils/universalOrderItemUtils';


export interface AdminDashboardNavCountInput {
  orders: any[];
  inquiries: any[];
  approvalRequests: any[];
  orderRequests: any[];
  mountingPcbStockJournals: any[];
}

export interface AdminDashboardNavCounts {
  orderApprovals: number;
  crmRunningOrders: number;
  accountingPiHub: number;
  factoryIncoming: number;
  productionLine: number;
  storeKeeper: number;
  accountingBreakdown: {
    inquiryPi: number;
    orderPi: number;
    materialIssueJv: number;
    stockChangeOrRevision: number;
    pcbMountJv: number;
    billing: number;
  };
}

const statusOf = (value: unknown) => String(value ?? '').trim().toUpperCase();
const isNewInquiryPiRequest = (entry: any): boolean => Boolean(entry?.inquiryPiRequired) &&
  String(entry?.status || '').toLowerCase() !== 'converted' && !entry?.wonOrderId &&
  ['PENDING', 'NONE', 'REJECTED', ''].includes(statusOf(entry?.inquiryPiStatus));
const isTerminal = (order: any) => isOrderCancelled(order) || isOrderRejected(order) ||
  ['CANCELLED', 'REJECTED', 'COMPLETED', 'DISPATCHED'].includes(statusOf(order.orderStatus || order.status)) ||
  statusOf(order.factoryStage) === 'COMPLETED' || Boolean(order.dispatchSubmittedAt || order.dispatchCompletedAt);

const approvalKey = (request: any) => {
  const type = statusOf(request.type || request.requestType || request.actionType);
  const orderId = String(request.masterOrderId || request.orderId || '');
  const created = String(request.requestedAt || request.createdAt || '');
  if (orderId && type && created) return [orderId, type, created].join(':');
  return String(request.id || [orderId, type, created].join(':'));
};

export function computeAdminDashboardNavCounts(input: AdminDashboardNavCountInput): AdminDashboardNavCounts {
  const orders = Array.isArray(input.orders) ? input.orders : [];
  const masters = orders.filter(order => !isMixedLinePart(order));
  const pendingApprovals = new Map<string, any>();
  const addApproval = (request: any) => {
    if (!request || statusOf(request.status) !== 'PENDING') return;
    const key = approvalKey(request);
    if (key && !pendingApprovals.has(key)) pendingApprovals.set(key, request);
  };
  (input.approvalRequests || []).forEach(addApproval);
  (input.orderRequests || []).forEach(addApproval);
  const inquiryPi = (input.inquiries || []).filter(isNewInquiryPiRequest).length;
  const orderPi = orders.filter(isAccountingOrderPiNewRequest).length;
  const materialIssueJv = orders.filter(isAccountingStockJournalPending).length;
  const stockChangeOrRevision = orders.filter(order => !isMixedLinePart(order) && isAccountingFinishedStockChangePending(order)).length;
  const pcbMountJv = (input.mountingPcbStockJournals || []).filter(row =>
    ['PENDING', 'REVERSAL_PENDING'].includes(statusOf(row.status))
  ).length;
  const billing = orders.filter(isAccountingBillingPending).length;

  const pendingApprovalOrderKeys = new Set<string>();
  const recordPendingApprovalOrder = (request: any) => {
    if (statusOf(request?.status) !== 'PENDING') return;
    const key = String(request.masterOrderId || request.orderId || '');
    if (key) pendingApprovalOrderKeys.add(key);
  };
  (input.approvalRequests || []).forEach(recordPendingApprovalOrder);
  (input.orderRequests || []).forEach(recordPendingApprovalOrder);
  const hasPendingApproval = (order: any) => pendingApprovalOrderKeys.has(String(order.masterOrderId || order.id || '')) ||
    statusOf(order.pendingApproval?.status) === 'PENDING' ||
    [...(order.approvalHistory || []), ...(order.modificationRequests || [])].some(request => statusOf(request?.status) === 'PENDING');

  const running = masters.filter(order => !isTerminal(order) && classifyFactoryOrderTab(order) === 'running').length;
  const factoryIncoming = masters.filter(order => !isTerminal(order) && !hasPendingApproval(order) &&
    !(order.factoryDivision || order.division) &&
    !['DIRECT_SKD', 'RAW_MATERIAL', 'PRODUCTION', 'PRODUCTION_LINE'].includes(statusOf(order.orderSource)) &&
    ['NEW_ORDER', ''].includes(statusOf(order.factoryStage))).length;

  const productionKeys = new Set<string>();
  const storeKeys = new Set<string>();
  for (const order of orders) {
    if (isTerminal(order)) continue;
    const key = String(order.masterOrderId || order.id || '');
    if (!key) continue;
    const mixedPart = isMixedLinePart(order);
    const mixedPartCode = statusOf(order.mixedPartCode);
    const productionScope = mixedPart ? mixedPartCode === 'B'
      : isProductionLineOrder(order) || isMixedPipelineScopeOrder(order, 'production');
    const storeScope = mixedPart ? mixedPartCode === 'A'
      : isMixedPipelineScopeOrder(order, 'store') ||
        order.factoryDivision === 'RAW_MATERIAL' || order.orderSource === 'DIRECT_SKD' ||
        ['MATERIAL_REQUESTED', 'MATERIAL_ISSUED'].includes(statusOf(order.factoryStage)) ||
        ['REQUESTED', 'PARTIAL_ISSUED', 'FULL_ISSUED'].includes(statusOf(order.materialStatus));
    if (productionScope) productionKeys.add(key);
    if (storeScope) storeKeys.add(key);
  }

  return {
    orderApprovals: pendingApprovals.size,
    crmRunningOrders: running,
    accountingPiHub: inquiryPi + orderPi + materialIssueJv + stockChangeOrRevision + pcbMountJv + billing,
    factoryIncoming,
    productionLine: productionKeys.size,
    storeKeeper: storeKeys.size,
    accountingBreakdown: { inquiryPi, orderPi, materialIssueJv, stockChangeOrRevision, pcbMountJv, billing }
  };
}
