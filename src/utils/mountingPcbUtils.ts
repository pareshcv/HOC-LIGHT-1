export type MountingPcbMovementType = 'BARE_RECEIPT' | 'FINISHED_RECEIPT';

export interface MountingPcbStockItem {
  id: string;
  name: string;
  finishedItems: { id: string; name: string }[];
}

export interface MountingPcbTransaction {
  id: string;
  type: MountingPcbMovementType;
  bareItemId: string;
  finishedItemId?: string;
  quantity: number;
}

export function summarizeMountingPcbStock(
  items: MountingPcbStockItem[],
  transactions: MountingPcbTransaction[]
): { bareBalances: Record<string, number>; finishedBalances: Record<string, number> } {
  const bareBalances: Record<string, number> = {};
  const finishedBalances: Record<string, number> = {};
  for (const item of items) {
    bareBalances[item.id] = 0;
    for (const finish of item.finishedItems || []) finishedBalances[finish.id] = 0;
  }
  for (const transaction of transactions) {
    const quantity = Number(transaction.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) continue;
    if (!(transaction.bareItemId in bareBalances)) continue;
    if (transaction.type === 'BARE_RECEIPT') {
      bareBalances[transaction.bareItemId] += quantity;
    } else if (transaction.type === 'FINISHED_RECEIPT' && transaction.finishedItemId && transaction.finishedItemId in finishedBalances) {
      bareBalances[transaction.bareItemId] -= quantity;
      finishedBalances[transaction.finishedItemId] += quantity;
    }
  }
  return { bareBalances, finishedBalances };
}
