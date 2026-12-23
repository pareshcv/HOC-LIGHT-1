/** Per-line reconciliation for quantities edited after a material requisition.
 * All quantities here are in the order line's unit. Physical BOM conversions
 * require an explicit material mapping and must not be inferred from a model name.
 */
import { isProductionLineManufacturedItem } from './universalOrderItemUtils';
export type RevisionStep = 'ISSUE' | 'PRODUCTION' | 'QC' | 'PACKING' | 'DISPATCH' | 'DONE';
export interface RevisionLine {
  id: string; label: string; unit: string; required: number; ready: number;
  issued: number; previousOrdered: number; ordered: number; production: boolean;
  processedFloor: number;
  produced?: number; qcPassed?: number; surplusReceived?: number; dispatched?: number; billed?: number;
}
export interface RevisionBatch {
  id: string; createdAt: string; createdBy: string; step: RevisionStep;
  managedByPipeline: boolean; shortageConfirmed?: boolean; shortageQuantity?: number; shortageNotes?: string;
  lines: { id: string; quantity: number; issued: number; produced?: number; producedBaseline?: number; qcPassed?: number; qcPassedBaseline?: number; shortageConfirmed?: number }[];
  events: { step: string; at: string; actor: string; photos?: string[]; notes?: string; biltyPhoto?: string; localDelivery?: boolean }[];
}
export interface MaterialReturnLine {
  orderLineId: string; material: string; quantity: number; unit: string; issueReference: string;
}
export interface OrderQuantityRevision {
  revision: number; updatedAt: string; originalStage: string; lines: RevisionLine[];
  batches: RevisionBatch[]; needsRequest: boolean; returnRequired: boolean; manualReview?: string;
  originalOrderStatus?: string;
  legacyRequestReview?: boolean;
  journalCorrections?: { id: string; quantities: Record<string, number>; originalJv: string; materials?: MaterialReturnLine[]; postedAt?: string; jvNumber?: string; reference?: string }[];
  surplusConfirmed?: boolean;
  returnProposal?: { id: string; quantities: Record<string, number>; materials?: MaterialReturnLine[]; reason: string; by: string; at: string };
  dispositions?: { id: string; kind: 'MATERIAL_RETURN' | 'FINISHED_RECEIPT'; quantities: Record<string, number>; at: string; by: string; reference?: string; materials?: MaterialReturnLine[] }[];
  skd: boolean;
}
const qty = (value: unknown) => Math.max(0, Number(value) || 0);
const active = (item: any) => !item?.isRejected && !item?.rejected && item?.status !== 'rejected';
export const isDirectSkdRevision = (order: any) =>
  order?.factoryDivision === 'RAW_MATERIAL' || order?.orderSource === 'DIRECT_SKD';
export const materialTarget = (line: RevisionLine) => Math.max(line.required, line.produced || 0);
export const returnableMaterial = (line: RevisionLine) => Math.max(0, line.issued - materialTarget(line));
export const pendingFinishedReceipt = (line: RevisionLine) =>
  Math.max(0, Math.min(line.produced || 0, line.qcPassed || 0) - line.required - (line.surplusReceived || 0));
export const unverifiedSurplus = (line: RevisionLine) =>
  Math.max(0, (line.produced || 0) - line.required - (line.surplusReceived || 0) - pendingFinishedReceipt(line));
const early = ['material_requested', 'material_skd', 'material_issued', 'order_confirmed'];
const late = ['qc_inspection', 'qc', 'packing', 'packed', 'parcel_packed', 'dispatch', 'completed', 'dispatched'];

export function reconcileOrderQuantity(order: any, before: any, now: string, reviewLegacyRequest = false): OrderQuantityRevision | undefined {
  const oldItems = new Map((before.items || []).filter(active).map((i: any) => [String(i.id), i]));
  const items = (order.items || []).filter(active);
  const changed = items.some((i: any) => qty(i.quantity) !== qty((oldItems.get(String(i.id)) as any)?.quantity)) ||
    [...oldItems.keys()].some(id => !items.some((i: any) => String(i.id) === id));
  if (!changed && !reviewLegacyRequest) return order.quantityRevision;
  const stage = String(before.factoryStage || '').toLowerCase();
  if (!before.quantityRevision && !['material_requested', 'material_skd', 'material_issued', 'in_production', ...late].includes(stage)) return undefined;
  const prior: OrderQuantityRevision | undefined = before.quantityRevision;
  const skd = isDirectSkdRevision(order);
  const lines: RevisionLine[] = [];
  let manualReview = prior?.manualReview?.startsWith('Legacy') ? prior.manualReview : undefined;
  for (const item of items) {
    const id = String(item.id || '');
    if (!id) { manualReview = 'A line has no stable ID. Factory review is required.'; continue; }
    const old: any = oldItems.get(id);
    const previous = prior?.lines.find(line => line.id === id);
    const ready = skd ? 0 : Math.min(qty(item.quantity), qty(previous?.ready ?? old?.readyStockQty));
    const issuedValue = old?.issuedQuantity ?? old?.actualIssuedQty;
    let issued = previous?.issued ?? qty(issuedValue);
    if (!previous && issuedValue == null && old && qty(before.materialIssuedQty) > 0) {
      if (oldItems.size === 1) issued = qty(before.materialIssuedQty);
      else manualReview = 'Legacy issued quantities need a line-by-line reconciliation.';
    }
    const production = !skd && Boolean(old?.requiresProduction ?? item.requiresProduction ?? isProductionLineManufacturedItem(item));
    const ordered = qty(item.quantity);
    const required = Math.max(0, ordered - ready);
    // Material issued, actual output and customer allocation are separate facts.
    const produced = production ? Math.max(previous?.produced || 0, qty(old?.producedQuantity),
      late.includes(stage) && old?.producedQuantity == null ? issued : 0) : 0;
    const qcPassed = Math.min(produced, Math.max(previous?.qcPassed || 0, qty(old?.qcPassedQuantity),
      (String(before.qcStatus || '').toUpperCase() === 'PASSED' ||
        (!before.qcStatus && ['packing', 'packed', 'parcel_packed', 'dispatch', 'completed', 'dispatched'].includes(stage))) ? produced : 0));
    const dispatched = Math.max(previous?.dispatched || 0, qty(old?.dispatchedQuantity),
      before.dispatchSubmittedAt || before.dispatchCompletedAt || ['completed', 'dispatched'].includes(stage) ?
        Math.min(qty(old?.quantity), qty(old?.readyStockQty) + issued) : 0);
    const billed = Math.max(previous?.billed || 0, qty(old?.billedQuantity),
      before.invoiceNumber || before.billingStatus === 'BILLING_COMPLETED' ? qty(old?.quantity) : 0);
    const surplusReceived = previous?.surplusReceived || 0;
    const processedFloor = Math.max(previous?.processedFloor || 0, produced);
    if (ordered < Math.max(dispatched, billed) || surplusReceived > Math.max(0, produced - required)) {
      manualReview = 'Dispatched, billed or stock-received quantities require a separate return or allocation correction.';
    }
    if (skd && late.includes(stage) && issued > required) {
      manualReview = 'Packed SKD quantities require an unpacking or return review.';
    }
    lines.push({ id, label: String(item.modelNumber || item.productName || id), unit: String(item.unit || 'Pcs'),
      required, ready, issued, ordered, previousOrdered: qty(old?.quantity), production, processedFloor, produced, qcPassed, dispatched, billed, surplusReceived });
  }
  for (const [id, old] of oldItems as Map<string, any>) {
    if (!lines.some(line => line.id === id) && (qty(old.issuedQuantity ?? old.actualIssuedQty) || qty(old.readyStockQty))) {
      manualReview = 'A processed line was removed. Restore the line and reconcile its material first.';
    }
  }
  const batches = structuredClone(prior?.batches || []);
  // A later increase in the manufacturing requirement reopens any previously
  // closed shortage balance. The old shortage event remains in history, but
  // it cannot suppress a new request for newly required material.
  for (const batch of batches.filter(candidate => candidate.shortageConfirmed)) {
    let reopened = false;
    for (const entry of batch.lines) {
      const current = lines.find(line => line.id === entry.id);
      const previous = prior?.lines.find(line => line.id === entry.id);
      const closed = Math.max(0, Number(entry.shortageConfirmed ?? (batch.shortageConfirmed ? entry.quantity - entry.issued : 0)) || 0);
      if (current && previous && current.required > previous.required && closed > 0) {
        entry.shortageConfirmed = 0;
        reopened = true;
      } else if (entry.shortageConfirmed === undefined && batch.shortageConfirmed) {
        // Materialize legacy batch-level shortage into per-line history before
        // changing the batch total, so unaffected lines stay closed.
        entry.shortageConfirmed = closed;
      }
    }
    if (reopened) {
      batch.shortageQuantity = batch.lines.reduce((n, line) => n + Math.max(0, Number(line.shortageConfirmed || 0)), 0);
      batch.shortageConfirmed = batch.shortageQuantity > 0;
      batch.events.push({ step: 'SHORTAGE_REOPENED', at: now, actor: 'System',
        notes: 'Order requirement increased; previously unavailable material is requested again for the affected item lines.' });
    }
  }
  // Original pipeline requests predate revision batches. They must be explicitly
  // superseded even when the new requirement is zero or the order total is unchanged.
  const legacyRequestReview = Boolean(reviewLegacyRequest || prior?.legacyRequestReview || (!prior &&
    (['material_requested', 'material_skd'].includes(stage) ||
      ['REQUESTED', 'PENDING', 'PARTIAL_ISSUED', 'PARTIALLY_ISSUED'].includes(String(before.materialStatus || '').toUpperCase()))));
  const pending = (id: string) => batches.filter(b => b.step === 'ISSUE').reduce((sum, b) =>
    sum + b.lines.filter(l => l.id === id).reduce((n, l) => n + l.quantity - l.issued, 0), 0);
  const shortage = (id: string) => batches.reduce((sum, b) => sum + b.lines.filter(l => l.id === id)
    .reduce((n, l) => n + Math.max(0, Number(l.shortageConfirmed ?? (b.shortageConfirmed ? l.quantity - l.issued : 0)) || 0), 0), 0);
  return { revision: (prior?.revision || 0) + 1, updatedAt: now, originalStage: stage,
    originalOrderStatus: before.orderStatus, skd,
    lines, batches, manualReview, dispositions: structuredClone(prior?.dispositions || []),
    surplusConfirmed: false, returnProposal: undefined, journalCorrections: structuredClone(prior?.journalCorrections || []),
    legacyRequestReview,
    needsRequest: legacyRequestReview || lines.some(l => Math.max(0, materialTarget(l) - l.issued - shortage(l.id)) !== pending(l.id)),
    returnRequired: lines.some(l => l.issued > materialTarget(l)) };
}

/** Prevent quantity edits from changing work that is already fully produced.
 * A partial production run may still be revised, but its new quantity cannot fall
 * below the physically produced floor; only the unproduced balance is adjustable.
 */
export function getQuantityChangeBlockReason(before: any, proposedItems: any[]): string | undefined {
  if (!Array.isArray(proposedItems)) return undefined;
  const oldItems = (before.items || []).filter(active);
  const stage = String(before.factoryStage || '').toLowerCase();
  for (let index = 0; index < oldItems.length; index++) {
    const old: any = oldItems[index];
    const proposed: any = (old.id && proposedItems.find(item => String(item.id || '') === String(old.id))) || proposedItems[index];
    if (!proposed || qty(proposed.quantity) === qty(old.quantity)) continue;
    const production = !isDirectSkdRevision(before) && Boolean(old.requiresProduction ?? isProductionLineManufacturedItem(old));
    if (!production) continue;
    const prior = before.quantityRevision?.lines?.find((line: RevisionLine) => line.id === String(old.id || ''));
    const ready = qty(prior?.ready ?? old.readyStockQty);
    const previousRequired = Math.max(0, qty(old.quantity) - ready);
    if (!previousRequired) continue;
    const issued = qty(old.issuedQuantity ?? old.actualIssuedQty);
    const produced = Math.max(Number(prior?.processedFloor || 0), Number(prior?.produced || 0),
      qty(old.producedQuantity), late.includes(stage) && old.producedQuantity == null ? issued : 0);
    const label = String(old.modelNumber || old.productName || old.id || 'Order item');
    const nextOrdered = qty(proposed.quantity);
    const dispatched = Math.max(Number(prior?.dispatched || 0), qty(old.dispatchedQuantity),
      before.dispatchSubmittedAt || before.dispatchCompletedAt || ['completed', 'dispatched'].includes(stage)
        ? Math.min(qty(old.quantity), qty(old.readyStockQty) + issued) : 0);
    const billed = Math.max(Number(prior?.billed || 0), qty(old.billedQuantity),
      before.invoiceNumber || before.billingStatus === 'BILLING_COMPLETED' ? qty(old.quantity) : 0);
    if (nextOrdered < Math.max(dispatched, billed)) {
      return label + ': quantity cannot be reduced below the ' + Math.max(dispatched, billed) + ' units already dispatched or billed.';
    }
    // Once the previous manufacturing requirement is fully produced, a later
    // order reduction is an allocation change, not a raw-material return:
    // the excess finished units remain pending QC/Finished Stock receipt.
    // During a genuinely partial run, the order cannot fall below output
    // already physically produced because those units cannot be returned raw.
    if (produced < previousRequired && nextOrdered - ready < produced) {
      return label + ': quantity cannot be reduced below the ' + produced + ' units already produced during the partial run.';
    }
  }
  return undefined;
}

export function getRevisionSummary(revision?: OrderQuantityRevision) {
  if (!revision) return { required: 0, issued: 0, pending: 0, shortage: 0, additional: 0, returns: 0, unfinished: 0 };
  const batches = Array.isArray(revision.batches) ? revision.batches : [];
  const lines = Array.isArray(revision.lines) ? revision.lines : [];
  const pendingFor = (id: string) => batches.filter(b => b.step === 'ISSUE')
    .reduce((n, b) => n + b.lines.filter(l => l.id === id).reduce((v, l) => v + l.quantity - l.issued, 0), 0);
  const shortageFor = (id: string) => batches
    .reduce((n, b) => n + b.lines.filter(l => l.id === id).reduce((v, l) =>
      v + Math.max(0, Number(l.shortageConfirmed ?? (b.shortageConfirmed ? l.quantity - l.issued : 0)) || 0), 0), 0);
  return lines.reduce((s, l) => {
    const pending = pendingFor(l.id);
    const shortage = shortageFor(l.id);
    s.required += l.required; s.issued += l.issued; s.pending += pending; s.shortage += shortage;
    s.additional += Math.max(0, materialTarget(l) - l.issued - pending - shortage);
    s.returns += returnableMaterial(l);
    s.unfinished += batches.filter(b => !b.managedByPipeline && b.step !== 'DONE' && b.step !== 'ISSUE')
      .reduce((n, b) => n + b.lines.filter(x => x.id === l.id).reduce((v, x) => v + x.issued, 0), 0);
    return s;
  }, { required: 0, issued: 0, pending: 0, shortage: 0, additional: 0, returns: 0, unfinished: 0 });
}

export function createRevisionBatch(revision: OrderQuantityRevision, id: string, actor: string, at: string): RevisionBatch | undefined {
  if (revision.manualReview || revision.lines.some(l => returnableMaterial(l) > 0)) return undefined;
  // Supersede only unissued balances. Issued quantities and their event history remain immutable.
  for (const batch of revision.batches.filter(b => b.step === 'ISSUE')) {
    const issued = batch.lines.some(l => l.issued > 0);
    batch.lines.forEach(l => { l.quantity = l.issued; });
    batch.step = !issued || batch.managedByPipeline ? 'DONE' : revision.skd ? 'PACKING' :
      batch.lines.some(l => revision.lines.find(x => x.id === l.id)?.production) ? 'PRODUCTION' : 'QC';
    batch.events.push({ step: 'BALANCE_SUPERSEDED', at, actor });
  }
  revision.legacyRequestReview = false;
  const shortageFor = (id: string) => revision.batches.reduce((n, b) => n + b.lines.filter(line => line.id === id)
    .reduce((sum, line) => sum + Math.max(0, Number(line.shortageConfirmed ?? (b.shortageConfirmed ? line.quantity - line.issued : 0)) || 0), 0), 0);
  const lines = revision.lines.filter(l => materialTarget(l) > l.issued + shortageFor(l.id))
    .map(l => ({ id: l.id, quantity: Math.max(0, materialTarget(l) - l.issued - shortageFor(l.id)), issued: 0,
      produced: 0, producedBaseline: l.produced || 0, qcPassed: 0, qcPassedBaseline: l.qcPassed || 0 }));
  if (!lines.length) { revision.needsRequest = false; return undefined; }
  const batch: RevisionBatch = { id, createdAt: at, createdBy: actor, step: 'ISSUE',
    managedByPipeline: [...early, 'in_production'].includes(revision.originalStage), lines, events: [{ step: 'REQUESTED', at, actor }] };
  revision.batches.push(batch); revision.needsRequest = false; return batch;
}

export function issueRevisionBatch(revision: OrderQuantityRevision, batchId: string, quantities: Record<string, number>,
  actor: string, at: string, skd: boolean, photos: string[], closeShortage = false, shortageNotes = ''): string | undefined {
  const batch = revision.batches.find(b => b.id === batchId && b.step === 'ISSUE');
  if (!batch || revision.needsRequest || revision.manualReview) return 'Refresh the material request before issuing.';
  const entries = batch.lines.filter(l => Number(quantities[l.id]) > 0);
  if (!entries.length || !photos.length) return 'Enter an issue quantity and attach a material photo.';
  const hasBalanceBeforeIssue = batch.lines.some(line => line.issued < line.quantity);
  if (closeShortage && (!hasBalanceBeforeIssue || shortageNotes.trim().length < 5))
    return 'Enter a reason of at least 5 characters to close the unissued balance as a shortage.';
  if (Object.keys(quantities).some(id => !batch.lines.some(l => l.id === id)) ||
      batch.lines.some(l => !Number.isFinite(Number(quantities[l.id] ?? 0)) || Number(quantities[l.id] ?? 0) < 0 ||
        Number(quantities[l.id] ?? 0) > l.quantity - l.issued)) return 'Issue quantity exceeds the outstanding request.';
  if (entries.some(line => {
    const target = revision.lines.find(l => l.id === line.id);
    return !target || target.issued + Number(quantities[line.id]) > materialTarget(target);
  })) return 'Issue quantity exceeds the current requirement.';
  for (const line of entries) {
    const n = Number(quantities[line.id]); line.issued += n;
    const target = revision.lines.find(l => l.id === line.id);
    if (!target || target.issued + n > materialTarget(target)) return 'Issue quantity exceeds the current requirement.';
    target.issued += n;
  }
  batch.events.push({ step: 'ISSUED', at, actor, photos });
  const hasBalance = batch.lines.some(line => line.issued < line.quantity);
  if (closeShortage) {
    for (const line of batch.lines) line.shortageConfirmed = Math.max(0, line.quantity - line.issued);
    batch.shortageQuantity = batch.lines.reduce((n, line) => n + Math.max(0, Number(line.shortageConfirmed || 0)), 0);
    batch.shortageConfirmed = batch.shortageQuantity > 0;
    batch.shortageNotes = shortageNotes.trim();
    batch.events.push({ step: 'SHORTAGE_CONFIRMED', at, actor, notes: batch.shortageNotes });
    batch.step = batch.managedByPipeline ? 'DONE' : skd ? 'PACKING' :
      batch.lines.some(l => revision.lines.find(x => x.id === l.id)?.production) ? 'PRODUCTION' : 'QC';
    revision.needsRequest = false;
  } else if (!hasBalance) {
    batch.step = batch.managedByPipeline ? 'DONE' : skd ? 'PACKING' :
      batch.lines.some(l => revision.lines.find(x => x.id === l.id)?.production) ? 'PRODUCTION' : 'QC';
  }
  return undefined;
}

/** Only the selected batch's line IDs belong in an issue submission. */
export function revisionIssueQuantities(batch: RevisionBatch | undefined, amounts: Record<string, string>): Record<string, number> {
  return Object.fromEntries((batch?.lines || []).map(line => [line.id, Number(amounts[line.id] || 0)]));
}

/** Return the first issue-line quantity outside the remaining batch balance. */
export function findInvalidRevisionIssueLine(
  batch: RevisionBatch | undefined,
  amounts: Record<string, string>
): RevisionBatch['lines'][number] | undefined {
  return batch?.lines.find(line => {
    const amount = Number(amounts[line.id] || 0);
    return !Number.isFinite(amount) || amount < 0 || amount > line.quantity - line.issued;
  });
}

/** Apply a confirmed physical return without erasing the original issue/request history.
 * If a revision batch is still in Production, reduce only its unproduced balance so a
 * later stage completion cannot count returned raw material as finished output.
 */
export function applyMaterialReturnToRevision(
  revision: OrderQuantityRevision,
  quantities: Record<string, number>,
  actor: string,
  at: string,
  notes = ''
): string | undefined {
  const entries = Object.entries(quantities).filter(([, value]) => Number(value) !== 0);
  if (!entries.length || entries.some(([id, value]) => !Number.isFinite(Number(value)) || Number(value) <= 0 ||
      !revision.lines.some(line => line.id === id && Number(value) <= returnableMaterial(line))))
    return 'The returnable material balance changed. Submit a new return proposal.';

  // Older in-progress batches did not record per-batch production. Do not guess how
  // much of their issued material is still raw when aggregate production has advanced.
  for (const [id] of entries) {
    const line = revision.lines.find(candidate => candidate.id === id)!;
    const ambiguous = revision.batches.some(batch => batch.step === 'PRODUCTION' &&
      batch.lines.some(entry => entry.id === id && entry.produced === undefined &&
        line.produced > Number(entry.producedBaseline || 0)));
    if (ambiguous) return 'Production progress for this batch needs a line-by-line review before material can be returned.';
  }

  for (const [id, rawAmount] of entries) {
    const amount = Number(rawAmount);
    const line = revision.lines.find(candidate => candidate.id === id)!;
    let remaining = amount;
    const activeBatches = revision.batches
      .filter(batch => batch.step === 'PRODUCTION')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const batch of activeBatches) {
      const entry = batch.lines.find(candidate => candidate.id === id);
      if (!entry) continue;
      const unproduced = Math.max(0, entry.issued - Number(entry.produced || 0));
      const returned = Math.min(remaining, unproduced);
      if (!returned) continue;
      entry.issued -= returned;
      batch.events.push({ step: 'MATERIAL_RETURNED', at, actor,
        notes: notes || (returned + ' units returned to Storekeeper before production completion.') });
      remaining -= returned;
      if (remaining <= 0) break;
    }
    line.issued -= amount;
  }
  revision.returnRequired = revision.lines.some(line => returnableMaterial(line) > 0);
  const pendingFor = (id: string) => revision.batches.filter(batch => batch.step === 'ISSUE')
    .reduce((sum, batch) => sum + batch.lines.filter(entry => entry.id === id)
      .reduce((value, entry) => value + entry.quantity - entry.issued, 0), 0);
  revision.needsRequest = revision.lines.some(line =>
    Math.max(0, materialTarget(line) - line.issued) !== pendingFor(line.id));
  return undefined;
}

export function advanceRevisionBatch(revision: OrderQuantityRevision, batchId: string, step: RevisionStep,
  actor: string, at: string, skd: boolean, photos: string[], notes?: string): string | undefined {
  const batch = revision.batches.find(b => b.id === batchId);
  if (!batch || batch.step !== step || !['PRODUCTION', 'QC', 'PACKING', 'DISPATCH'].includes(step))
    return 'This batch has moved. Refresh before continuing.';
  if (['PACKING', 'DISPATCH'].includes(step) && !photos.length) return 'Attach the required parcel or packing photo.';
  batch.events.push({ step, at, actor, photos, notes });
  if (step === 'PRODUCTION' || (skd && step === 'PACKING')) {
    for (const line of batch.lines) {
      const target = revision.lines.find(l => l.id === line.id);
      if (target) {
        if (step === 'PRODUCTION') {
          const newlyProduced = Math.max(0, line.issued - Number(line.produced || 0));
          target.processedFloor += newlyProduced;
          target.produced = (target.produced || 0) + newlyProduced;
          line.produced = line.issued;
        }
      }
    }
  }
  if (step === 'QC') revision.surplusConfirmed = false;
  if (step === 'QC') for (const line of batch.lines) {
    const target = revision.lines.find(l => l.id === line.id);
    if (target) {
      const newlyPassed = Math.max(0, Number(line.produced || 0) - Number(line.qcPassed || 0));
      target.qcPassed = Math.min(target.produced || 0, (target.qcPassed || 0) + newlyPassed);
      line.qcPassed = Number(line.produced || 0);
    }
  }
  batch.step = step === 'PRODUCTION' ? 'QC' : step === 'QC' ? 'PACKING' : step === 'PACKING' ? 'DISPATCH' : 'DONE';
  return undefined;
}

export function revisionBillingBlocked(revision?: OrderQuantityRevision): boolean {
  if (!revision) return false;
  const s = getRevisionSummary(revision);
  return Boolean(revision.manualReview || revision.legacyRequestReview || (revision.legacyRequestReview === undefined && Array.isArray(revision.batches) && revision.batches.length === 0) || revision.journalCorrections?.some(c => !c.postedAt) || revision.needsRequest || revision.returnRequired || s.additional ||
    s.returns || s.pending || revision.returnProposal || (Array.isArray(revision.lines) && revision.lines.some(l => pendingFinishedReceipt(l) || unverifiedSurplus(l))) || (Array.isArray(revision.batches) && revision.batches.some(b => b.step !== 'DONE')));
}

export function isSingleQuantityRevisionBillable(rev?: OrderQuantityRevision): boolean {
  if (!rev) return true;
  const lines = Array.isArray(rev.lines) ? rev.lines : [];
  if (!lines.length) return false;
  const actualBillableTotal = lines.reduce((n, l) => {
    const fulfilled = l.production ? Number(l.produced || 0) : Number(l.issued || 0);
    return n + Math.min(l.ordered, l.ready + Math.min(fulfilled, l.required));
  }, 0);
  return actualBillableTotal > 0 && !revisionBillingBlocked(rev) && lines.every(l => {
    const fulfilled = l.production ? Number(l.produced || 0) : Number(l.issued || 0);
    const billable = Math.min(l.ordered, l.ready + Math.min(fulfilled, l.required));
    return (l.dispatched || 0) >= billable;
  });
}

/** Mixed-line orders are billable only when the master and every active part
 * have completed their own quantity-revision reconciliation. */
export function isQuantityRevisionBillable(order: any): boolean {
  const revisions: OrderQuantityRevision[] = [
    order?.quantityRevision,
    ...(Array.isArray(order?.quantityRevisionParts) ? order.quantityRevisionParts.map((part: any) => part?.quantityRevision) : [])
  ].filter(Boolean);
  return revisions.every(revision => isSingleQuantityRevisionBillable(revision));
}

export function confirmCustomerDispatch(rev: OrderQuantityRevision) {
  for (const line of rev.lines) {
    const fulfilled = line.production ? Number(line.produced || 0) : Number(line.issued || 0);
    line.dispatched = Math.min(line.ordered, line.ready + Math.min(fulfilled, line.required));
  }
}

/** Refresh only physical facts confirmed by the normal production/QC workflow. */
export function refreshRevisionPhysicalFacts(order: any, event: 'PRODUCTION' | 'QC') {
  const rev: OrderQuantityRevision | undefined = order.quantityRevision;
  if (!rev) return;
  for (const line of rev.lines) {
    const item = (order.items || []).find((i: any) => String(i.id) === line.id);
    if (!item || !line.production) continue;
    const previousProduced = Number(line.produced || 0);
    const produced = Math.max(previousProduced, qty(item.producedQuantity));
    let producedDelta = produced - previousProduced;
    if (producedDelta > 0) {
      const batches = rev.batches.filter(batch => ['PRODUCTION', 'QC'].includes(batch.step))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      for (const batch of batches) {
        const entry = batch.lines.find(candidate => candidate.id === line.id);
        if (!entry) continue;
        const room = Math.max(0, entry.issued - Number(entry.produced || 0));
        const amount = Math.min(producedDelta, room);
        if (!amount) continue;
        entry.produced = Number(entry.produced || 0) + amount;
        producedDelta -= amount;
        if (producedDelta <= 0) break;
      }
    }
    line.produced = produced;
    line.processedFloor = Math.max(line.processedFloor, produced);
    if (event === 'QC') {
      const previousQc = Number(line.qcPassed || 0);
      const qcPassed = Math.max(previousQc, produced);
      let qcDelta = qcPassed - previousQc;
      const batches = rev.batches.filter(batch => ['PRODUCTION', 'QC', 'PACKING', 'DISPATCH'].includes(batch.step))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      for (const batch of batches) {
        const entry = batch.lines.find(candidate => candidate.id === line.id);
        if (!entry) continue;
        const room = Math.max(0, Number(entry.produced || 0) - Number(entry.qcPassed || 0));
        const amount = Math.min(qcDelta, room);
        if (!amount) continue;
        entry.qcPassed = Number(entry.qcPassed || 0) + amount;
        qcDelta -= amount;
        if (qcDelta <= 0) break;
      }
      line.qcPassed = qcPassed;
    }
  }
  rev.returnRequired = rev.lines.some(l => returnableMaterial(l) > 0);
  if (event === 'QC') rev.surplusConfirmed = false;
}

export function confirmFinishedReceipt(rev: OrderQuantityRevision, quantities: Record<string, number>, id: string, actor: string, at: string, reference: string): string | undefined {
  if (!rev.surplusConfirmed || rev.manualReview || !reference.trim()) return 'A valid stock receipt reference is required.';
  const entries = Object.entries(quantities);
  if (!entries.length || entries.some(([id, n]) => !Number.isFinite(n) || n <= 0 ||
    !rev.lines.some(l => l.id === id && n <= pendingFinishedReceipt(l)))) return 'Receipt exceeds QC-passed surplus.';
  if (rev.dispositions?.some(d => d.id === id)) return 'This receipt has already been recorded.';
  for (const [id, n] of entries) {
    const line = rev.lines.find(l => l.id === id)!;
    line.surplusReceived = (line.surplusReceived || 0) + n;
  }
  (rev.dispositions ||= []).push({ id, kind: 'FINISHED_RECEIPT', quantities, at, by: actor, reference });
}

export function customerAllocationTotal(rev: OrderQuantityRevision): number {
  // This is the current material-backed customer allocation/capacity used by
  // order summaries. Final billing uses calculateItemQuantities and the
  // actual-produced check in isQuantityRevisionBillable.
  return rev.lines.reduce((n, l) => n + Math.min(l.ordered, l.ready + Math.min(l.issued, l.required)), 0);
}
