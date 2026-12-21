import {
  pendingFinishedReceipt,
  revisionBillingBlocked,
  unverifiedSurplus,
  type OrderQuantityRevision,
  type RevisionBatch,
  type RevisionStep
} from './orderQuantityRevision';

export type QuantityRevisionAudience = 'production' | 'store' | 'factory' | 'accounting';
type QuantityRevisionAction = 'request' | 'issue' | 'return' | 'propose-return' | 'verify-surplus' |
  'advance' | 'post-finished-receipt' | 'post-return-correction';

const audienceRole: Record<QuantityRevisionAudience, string> = {
  production: 'PRODUCTION_TEAM',
  store: 'STORE_KEEPER_WAREHOUSE',
  factory: 'FACTORY_MANAGER',
  accounting: 'ACCOUNTING'
};

function canonicalRole(value: unknown): string {
  const role = String(value || '').trim().toUpperCase().replace(/[\\s-]+/g, '_');
  if (['ADMIN', 'MAIN_ADMIN', 'SUPER_ADMIN'].includes(role)) return 'MAIN_ADMIN';
  if (['FACTORY_MANAGER', 'FACTORY_HEAD'].includes(role)) return 'FACTORY_MANAGER';
  if (['PRODUCTION_TEAM', 'PRODUCTION_SUPERVISOR'].includes(role)) return 'PRODUCTION_TEAM';
  if (['STORE_KEEPER_WAREHOUSE', 'STORE_KEEPER', 'STORE_IN_CHARGE'].includes(role)) return 'STORE_KEEPER_WAREHOUSE';
  if (['ACCOUNTING', 'ACCOUNTS'].includes(role)) return 'ACCOUNTING';
  return role;
}

/** Canonical role gate shared by dashboard visibility and the server endpoint.
 * Assignment ownership is intentionally checked separately by the server.
 */
export function canPerformQuantityRevisionAction(
  roleValue: unknown,
  actionValue: unknown,
  skd: boolean,
  stepValue?: unknown,
  mixedPartCode?: unknown
): boolean {
  const role = canonicalRole(roleValue);
  const action = String(actionValue || '').trim().toLowerCase();
  const step = String(stepValue || '').trim().toUpperCase();

  if (action === 'post-finished-receipt' || action === 'post-return-correction')
    return role === 'ACCOUNTING' || role === 'MAIN_ADMIN';
  if (action === 'verify-surplus')
    return ['MAIN_ADMIN', 'FACTORY_MANAGER', 'PRODUCTION_TEAM'].includes(role);
  if (action === 'issue' || action === 'return')
    return ['MAIN_ADMIN', 'FACTORY_MANAGER', 'STORE_KEEPER_WAREHOUSE'].includes(role);
  if (action === 'advance') {
    const stepRole = step === 'DISPATCH' && Boolean(mixedPartCode) ? 'STORE_KEEPER_WAREHOUSE' :
      step === 'PRODUCTION' || step === 'QC' ? 'PRODUCTION_TEAM' :
        skd ? 'STORE_KEEPER_WAREHOUSE' : 'PRODUCTION_TEAM';
    return ['MAIN_ADMIN', 'FACTORY_MANAGER', stepRole].includes(role);
  }
  if (action === 'request' || action === 'propose-return')
    return role === 'MAIN_ADMIN' || role === 'FACTORY_MANAGER' ||
      (skd ? role === 'STORE_KEEPER_WAREHOUSE' : role === 'PRODUCTION_TEAM');
  return false;
}

export function isQuantityRevisionRequester(
  revision: OrderQuantityRevision,
  audience: QuantityRevisionAudience
): boolean {
  return canPerformQuantityRevisionAction(audienceRole[audience], 'request', Boolean(revision.skd));
}

export function canActOnQuantityRevisionBatch(
  revision: OrderQuantityRevision,
  batch: RevisionBatch,
  audience: QuantityRevisionAudience,
  mixedPartCode?: unknown
): boolean {
  if (revision.manualReview || batch.step === 'DONE') return false;
  if (batch.step === 'ISSUE')
    return !revision.needsRequest && canPerformQuantityRevisionAction(
      audienceRole[audience], 'issue', Boolean(revision.skd), batch.step, mixedPartCode
    );
  return canPerformQuantityRevisionAction(
    audienceRole[audience], 'advance', Boolean(revision.skd), batch.step, mixedPartCode
  );
}

export function getQuantityRevisionVisibility(
  revision: OrderQuantityRevision | undefined,
  audience: QuantityRevisionAudience
) {
  if (!revision || !revisionBillingBlocked(revision)) {
    return {
      visible: false, showRequestButton: false, showWaitingMessage: false,
      showProposeReturn: false, showVerifyReturn: false, showVerifySurplus: false,
      showFinishedReceipt: false, showReturnCorrections: false
    };
  }

  const requester = isQuantityRevisionRequester(revision, audience);
  const canStoreAction = canPerformQuantityRevisionAction(audienceRole[audience], 'return', Boolean(revision.skd));
  const pendingFinished = revision.lines.some(line => pendingFinishedReceipt(line) > 0);
  const hasUnverifiedSurplus = revision.lines.some(line => unverifiedSurplus(line) > 0);
  const requestPending = revision.needsRequest || revision.legacyRequestReview ||
    (revision.legacyRequestReview === undefined && !revision.batches.length);

  return {
    visible: true,
    showRequestButton: !revision.manualReview && requestPending && !revision.returnRequired && requester,
    showWaitingMessage: revision.needsRequest && !requester,
    showProposeReturn: !revision.manualReview && revision.returnRequired && requester,
    showVerifyReturn: !revision.manualReview && Boolean(revision.returnProposal) && canStoreAction,
    showVerifySurplus: !revision.manualReview && !revision.surplusConfirmed &&
      canPerformQuantityRevisionAction(audienceRole[audience], 'verify-surplus', Boolean(revision.skd)) &&
      pendingFinished && !hasUnverifiedSurplus,
    showFinishedReceipt: !revision.manualReview && revision.surplusConfirmed && pendingFinished &&
      canPerformQuantityRevisionAction(audienceRole[audience], 'post-finished-receipt', Boolean(revision.skd)),
    showReturnCorrections: !revision.manualReview &&
      canPerformQuantityRevisionAction(audienceRole[audience], 'post-return-correction', Boolean(revision.skd)) &&
      Boolean(revision.journalCorrections?.some(c => !c.postedAt))
  };
}
