export type MountingPcbMovementType = 'BARE_ISSUE' | 'FINISHED_RETURN' | 'BARE_RETURN' | 'SMD_ISSUE' | 'SMD_RETURN' | 'SMD_CONSUMED';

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

export interface MountingPcbSmdItem { id: string; name: string; }

export interface MountingPcbStockItem {
  id: string;
  name: string;
  finishedItems: { id: string; name: string; smdMappings?: { smdItemId: string; quantity: number }[] }[];
}

export interface MountingPcbTransaction {
  id: string;
  voucherId: string;
  voucherNo: string;
  partyId: string;
  type: MountingPcbMovementType;
  bareItemId: string;
  finishedItemId?: string;
  smdItemId?: string;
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
  voucherAmount?: number;
  voucherPhotoUrl?: string;
  voucherPhotoName?: string;
  sourceSubmissionId?: string;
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



export interface MountingPcbSmdBalance {
  partyId: string;
  smdItemId: string;
  issued: number;
  returned: number;
  consumed: number;
  pending: number;
}

export function summarizeMountingPcbSmdStock(
  smdItems: MountingPcbSmdItem[],
  parties: MountingPcbParty[],
  transactions: MountingPcbTransaction[]
): MountingPcbSmdBalance[] {
  const smdIds = new Set(smdItems.map(item => item.id));
  const partyIds = new Set(parties.map(party => party.id));
  const balances = new Map<string, MountingPcbSmdBalance>();
  for (const tx of transactions) {
    if (tx.deletedAt || !tx.smdItemId || !smdIds.has(tx.smdItemId) || !partyIds.has(tx.partyId)) continue;
    const quantity = Number(tx.quantity);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) continue;
    const key = tx.partyId + '\\u0000' + tx.smdItemId;
    const row = balances.get(key) || { partyId: tx.partyId, smdItemId: tx.smdItemId, issued: 0, returned: 0, consumed: 0, pending: 0 };
    if (tx.type === 'SMD_ISSUE') row.issued += quantity;
    else if (tx.type === 'SMD_RETURN') row.returned += quantity;
    else if (tx.type === 'SMD_CONSUMED') row.consumed += quantity;
    balances.set(key, row);
  }
  return Array.from(balances.values()).map(row => ({ ...row, pending: Math.max(0, row.issued - row.returned - row.consumed) }));
}

export interface MountingPcbTransactionVoucherGroup {
  voucherId: string;
  voucherNo: string;
  partyId: string;
  date: string;
  notes?: string;
  lines: MountingPcbTransaction[];
}

/** Groups ledger rows so each voucher is represented once in movement history. */
export function groupMountingPcbTransactionsByVoucher(
  transactions: MountingPcbTransaction[]
): MountingPcbTransactionVoucherGroup[] {
  const groups = new Map<string, MountingPcbTransactionVoucherGroup>();
  for (const transaction of transactions) {
    const key = transaction.voucherId || transaction.voucherNo;
    const group = groups.get(key) || {
      voucherId: transaction.voucherId || key,
      voucherNo: transaction.voucherNo,
      partyId: transaction.partyId,
      date: transaction.date,
      notes: transaction.notes,
      lines: []
    };
    group.lines.push(transaction);
    if (!group.notes && transaction.notes) group.notes = transaction.notes;
    groups.set(key, group);
  }
  return Array.from(groups.values()).sort((a, b) =>
    String(b.date || '').localeCompare(String(a.date || '')) ||
    String(b.lines[0]?.createdAt || '').localeCompare(String(a.lines[0]?.createdAt || ''))
  );
}

export interface MountingPcbAutomaticUsageSummary {
  voucherId: string;
  voucherNo: string;
  partyId: string;
  date: string;
  bareItemId: string;
  finishedItemId: string;
  finishedQuantity: number;
  bareQuantity: number;
  smdConsumptions: { smdItemId: string; quantity: number }[];
}

/**
 * Returns the stock consumed automatically when accepted Finish PCB quantities
 * are recorded. Consumption is kept separate from physical return lines.
 */
export function summarizeMountingPcbAutomaticUsage(
  transactions: MountingPcbTransaction[]
): MountingPcbAutomaticUsageSummary[] {
  const summaries = new Map<string, MountingPcbAutomaticUsageSummary>();
  const ensure = (transaction: MountingPcbTransaction) => {
    const voucherId = transaction.voucherId || transaction.voucherNo;
    const finishedItemId = transaction.finishedItemId || '';
    const key = [voucherId, transaction.bareItemId, finishedItemId].join('\u0000');
    let summary = summaries.get(key);
    if (!summary) {
      summary = {
        voucherId,
        voucherNo: transaction.voucherNo,
        partyId: transaction.partyId,
        date: transaction.date,
        bareItemId: transaction.bareItemId,
        finishedItemId,
        finishedQuantity: 0,
        bareQuantity: 0,
        smdConsumptions: []
      };
      summaries.set(key, summary);
    }
    return summary;
  };

  for (const transaction of transactions) {
    if (transaction.deletedAt) continue;
    const quantity = Number(transaction.quantity);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) continue;
    if (transaction.type === 'FINISHED_RETURN' && transaction.finishedItemId) {
      const summary = ensure(transaction);
      summary.finishedQuantity += quantity;
      summary.bareQuantity += quantity;
    } else if (transaction.type === 'SMD_CONSUMED' && transaction.finishedItemId && transaction.smdItemId) {
      const summary = ensure(transaction);
      const smd = summary.smdConsumptions.find(row => row.smdItemId === transaction.smdItemId);
      if (smd) smd.quantity += quantity;
      else summary.smdConsumptions.push({ smdItemId: transaction.smdItemId, quantity });
    }
  }

  return Array.from(summaries.values()).filter(row => row.bareQuantity || row.smdConsumptions.length)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || a.voucherNo.localeCompare(b.voucherNo));
}

export interface MountingPcbAvailableFinishVariant {
  bareItemId: string;
  finishedItemId: string;
  name: string;
}

/**
 * Lists Finish PCB variants that this party can currently make with both
 * outstanding Bare PCB and the SMD quantities mapped to one finished board.
 */
export function getAvailableMountingPcbFinishVariants(
  items: MountingPcbStockItem[],
  partyId: string,
  bareBalances: MountingPcbPartyBalance[],
  smdBalances: MountingPcbSmdBalance[]
): MountingPcbAvailableFinishVariant[] {
  const barePendingById = new Map(
    bareBalances.filter(row => row.partyId === partyId).map(row => [row.bareItemId, row.pending])
  );
  const smdPendingById = new Map(
    smdBalances.filter(row => row.partyId === partyId).map(row => [row.smdItemId, row.pending])
  );

  return items.flatMap(item => {
    if ((barePendingById.get(item.id) || 0) < 1) return [];
    return (item.finishedItems || []).filter(finish => {
      const requiredBySmd = new Map<string, number>();
      for (const mapping of finish.smdMappings || []) {
        const required = Number(mapping.quantity);
        if (!mapping.smdItemId || !Number.isSafeInteger(required) || required <= 0) return false;
        requiredBySmd.set(mapping.smdItemId, (requiredBySmd.get(mapping.smdItemId) || 0) + required);
      }
      return Array.from(requiredBySmd).every(([smdItemId, required]) => (smdPendingById.get(smdItemId) || 0) >= required);
    }).map(finish => ({ bareItemId: item.id, finishedItemId: finish.id, name: finish.name }));
  });
}

