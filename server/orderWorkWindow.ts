import { classifyFactoryOrderTab } from '../src/utils/crmOrderStatusUtils';
import {
  isAccountingOrderPiPending, isAccountingStockJournalPending, isAccountingFinishedStockChangePending,
  isAccountingBillingPending, isAccountingDispatchWithoutBill, isAccountingOrderPiRevision,
  isAccountingBillingHistory, isAccountingDispatchWithBillInMonth
} from '../src/utils/accountingOrderQueuePredicates';
import { hasOrderPiInMonth } from '../src/utils/accountingHistoryMonth';
import { getYearMonth } from '../src/utils/pipelineDateUtils';

/** Keep outstanding work ahead of the independently paged history. */
export function isOutstandingOrderListWork(order: any, accounting: boolean): boolean {
  const bucket = classifyFactoryOrderTab(order);
  if (bucket === 'cancelled_rejected') return false;
  return bucket === 'running' || (accounting && (
    isAccountingOrderPiPending(order) || isAccountingStockJournalPending(order) ||
    isAccountingFinishedStockChangePending(order) || isAccountingBillingPending(order) ||
    isAccountingDispatchWithoutBill(order)
  ));
}

export function splitOrderWorkWindow<T>(orders: T[], accounting: boolean) {
  const pending: T[] = [];
  const history: T[] = [];
  for (const order of orders) (isOutstandingOrderListWork(order, accounting) ? pending : history).push(order);
  return { pending, history };
}

export function matchesAccountingOrderHistory(order: any, tab: string, month: string): boolean {
  if (tab === 'pi_revisions') return isAccountingOrderPiRevision(order) && hasOrderPiInMonth(order, month);
  if (tab === 'billing_history') return isAccountingBillingHistory(order) && getYearMonth(order) === month;
  if (tab === 'delivery_with_bill') return isAccountingDispatchWithBillInMonth(order, month);
  return false;
}
