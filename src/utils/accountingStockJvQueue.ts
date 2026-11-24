import { isOrderCancelled } from './universalOrderItemUtils';

type StockJvQueueOrder = Parameters<typeof isOrderCancelled>[0] & {
  stockJournalStatus?: string | null;
  factoryDivision?: string | null;
  orderSource?: string | null;
  materialStatus?: string | null;
  materialIssuedQty?: number | null;
};

export function isAccountingStockJvPendingOrder(order: StockJvQueueOrder): boolean {
  return !isOrderCancelled(order) &&
    order.stockJournalStatus !== 'POSTED' &&
    order.stockJournalStatus !== 'NOT_APPLICABLE' &&
    order.factoryDivision !== 'RAW_MATERIAL' &&
    order.orderSource !== 'DIRECT_SKD' &&
    (order.stockJournalStatus === 'PENDING' ||
      ['PARTIAL_ISSUED', 'FULL_ISSUED', 'ISSUED'].includes(order.materialStatus || '') ||
      Boolean(order.materialIssuedQty));
}
