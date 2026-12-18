import React from 'react';
import { CircleX } from 'lucide-react';
import type { OrderRecord } from '../../types';
import { MatrixScrollContainer } from '../common/MatrixScrollContainer';
import { OrderHistoryItemMatrix, getOrderHistoryMatrixRows } from './OrderHistoryItemMatrix';
import { OrderStagePhotosGrid } from './OrderStagePhotosGrid';
import { MixedPartStatuses } from './OrderRouteBadge';
import { getDisplayOrderInstructions } from '../../utils/orderInstructionDisplay';
import { formatInstructionByline } from '../../utils/instructionHistoryUtils';

/** Shared phone layout for the three operational dashboards. */
export function OperationalMobileOrderDetails({ order, onReject }: { order: OrderRecord; onReject?: () => void }) {
  const instructions = getDisplayOrderInstructions(order);
  const isSkd = order.factoryDivision === 'RAW_MATERIAL' || order.orderSource === 'DIRECT_SKD' || order.orderType === 'SKD';
  return <div data-operational-mobile-details className="min-w-0 space-y-2 md:hidden">
    <div data-operational-mobile-matrix className="min-w-0">
      <MatrixScrollContainer itemMatrix label="Order item matrix">
        <OrderHistoryItemMatrix order={order} visibleMatrixRows={getOrderHistoryMatrixRows(order)}
          isSkd={isSkd} canViewQuotedPrice={false} />
      </MatrixScrollContainer>
    </div>
    {instructions.length > 0 && <details data-operational-mobile-instructions>
      <summary className="cursor-pointer px-2 py-1.5 text-xs font-bold">Recorded Instructions ({instructions.length})</summary>
      <div className="space-y-2 border-t border-current/20 px-2 py-2 text-xs">
        {instructions.map(entry => <div key={entry.id}>
          <strong>{formatInstructionByline(entry)}</strong>
          {entry.createdAt && Number.isFinite(Date.parse(entry.createdAt)) && <time className="ml-2 text-[10px]">{new Date(entry.createdAt).toLocaleString('en-IN')}</time>}
          <p className="mt-1 whitespace-pre-wrap break-words">{entry.instruction}</p>
        </div>)}
      </div>
    </details>}
    <OrderStagePhotosGrid order={order} variant="compact" showTitle={false} thumbnailPreviewsOnly includeMixedParts />
    {order.factoryDivision !== 'MIXED' && order.responsibleMemberName &&
      <div data-operational-mobile-assignee className="text-xs font-semibold">Assigned: {order.responsibleMemberName}</div>}
    <MixedPartStatuses order={order} />
    {onReject && <button type="button" onClick={onReject} data-theme-button="danger"
      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold">
      <CircleX size={15} aria-hidden="true" /> Cancel / Reject Order
    </button>}
  </div>;
}
