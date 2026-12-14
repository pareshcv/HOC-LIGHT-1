import { isOrderCancelled } from './universalOrderItemUtils';

type StockJvQueueOrder = Parameters<typeof isOrderCancelled>[0] & {
  stockJournalStatus?: string | null;
  factoryDivision?: string | null;
  orderSource?: string | null;
  orderType?: string | null;
  materialStatus?: string | null;
  materialIssuedQty?: number | null;
};

export function isAccountingStockJvPendingOrder(order: StockJvQueueOrder): boolean {
  return !isOrderCancelled(order) &&
    order.stockJournalStatus !== 'POSTED' &&
    order.stockJournalStatus !== 'NOT_APPLICABLE' &&
    order.factoryDivision !== 'RAW_MATERIAL' &&
    order.orderSource !== 'DIRECT_SKD' &&
    String(order.orderType || '').toUpperCase() !== 'SKD' &&
    (order.stockJournalStatus === 'PENDING' ||
      ['PARTIAL_ISSUED', 'FULL_ISSUED', 'ISSUED'].includes(order.materialStatus || '') ||
      Boolean(Number(order.materialIssuedQty) > 0) ||
      (Array.isArray((order as any).items) && (order as any).items.some((item: any) =>
        !item?.isRejected && item?.status !== 'rejected' && !item?.rejected &&
        Number(item?.issuedQuantity ?? item?.actualIssuedQty ?? item?.producedQuantity) > 0
      )));
}
