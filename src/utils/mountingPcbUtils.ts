export type MountingPcbMovementType = 'BARE_ISSUE' | 'FINISHED_RETURN' | 'BARE_RETURN';

export interface MountingPcbParty {
  id: string;
  name: string;
  phone?: string;
  personName?: string;
  address?: string;
  photoUrl?: string;
  memberId?: string;
  hasRecoverablePassword?: boolean;
  active?: boolean;
}

export interface MountingPcbStockItem {
  id: string;
  name: string;
  finishedItems: { id: string; name: string }[];
}

export interface MountingPcbTransaction {
  id: string;
  voucherId: string;
  voucherNo: string;
  partyId: string;
  type: MountingPcbMovementType;
  bareItemId: string;
  finishedItemId?: string;
  quantity: number;
  date: string;
  notes?: string;
  createdAt: string;
  createdById?: string;
  createdByName?: string;
  createdByRole?: string;
  updatedAt?: string;
  updatedByName?: string;
  deletedAt?: string;
  deletedByName?: string;
}

export interface MountingPcbPartyBalance {
  partyId: string;
  bareItemId: string;
  issued: number;
  finishedReturned: number;
  bareReturned: number;
  pending: number;
  finishReturns: Record<string, number>;
}

export function summarizeMountingPcbJobWork(
  items: MountingPcbStockItem[],
  parties: MountingPcbParty[],
  transactions: MountingPcbTransaction[]
): MountingPcbPartyBalance[] {
  const itemIds = new Set(items.map(item => item.id));
  const partyIds = new Set(parties.map(party => party.id));
  const variantParent = new Map<string, string>();
  for (const item of items) {
    for (const finish of item.finishedItems || []) variantParent.set(finish.id, item.id);
  }

  const balances = new Map<string, MountingPcbPartyBalance>();
  const ensure = (partyId: string, bareItemId: string) => {
    const key = partyId + '\u0000' + bareItemId;
    let balance = balances.get(key);
    if (!balance) {
      balance = { partyId, bareItemId, issued: 0, finishedReturned: 0, bareReturned: 0, pending: 0, finishReturns: {} };
      balances.set(key, balance);
    }
    return balance;
  };

  for (const tx of [...transactions].sort((a, b) => {
    const dateOrder = String(a.date || '').localeCompare(String(b.date || ''));
    return dateOrder || String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  })) {
    if (tx.deletedAt) continue;
    const qty = Number(tx.quantity);
    if (!Number.isSafeInteger(qty) || qty <= 0 || !partyIds.has(tx.partyId)) continue;
    let bareItemId = tx.bareItemId;
    if (tx.type === 'FINISHED_RETURN' && tx.finishedItemId) {
      bareItemId = variantParent.get(tx.finishedItemId) || bareItemId;
    }
    if (!itemIds.has(bareItemId)) continue;
    const balance = ensure(tx.partyId, bareItemId);
    if (tx.type === 'BARE_ISSUE') {
      balance.issued += qty;
      balance.pending += qty;
    } else if (tx.type === 'BARE_RETURN') {
      balance.bareReturned += qty;
      balance.pending -= qty;
    } else if (tx.type === 'FINISHED_RETURN' && tx.finishedItemId) {
      balance.finishedReturned += qty;
      balance.finishReturns[tx.finishedItemId] = (balance.finishReturns[tx.finishedItemId] || 0) + qty;
      balance.pending -= qty;
    }
  }
  return Array.from(balances.values()).map(row => ({ ...row, pending: Math.max(0, row.pending) }));
}

