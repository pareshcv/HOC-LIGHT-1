import { InstructionHistoryEntry, OrderRecord } from '../types';

export type InstructionHistoryTarget = {
  id?: string;
  instructionHistory?: InstructionHistoryEntry[];
};

export type InstructionHistoryInput = Omit<InstructionHistoryEntry, 'id' | 'createdAt'> & {
  id?: string;
  createdAt?: string;
};

export function appendInstructionHistory(
  target: InstructionHistoryTarget,
  input: InstructionHistoryInput
): InstructionHistoryEntry | null {
  const instruction = String(input.instruction || '').trim();
  if (!instruction) return null;
  if (!Array.isArray(target.instructionHistory)) target.instructionHistory = [];
  const createdAt = input.createdAt || new Date().toISOString();
  const duplicate = target.instructionHistory.some(entry =>
    entry.stage === input.stage &&
    entry.instruction.trim() === instruction &&
    entry.createdAt === createdAt &&
    entry.createdBy === input.createdBy
  );
  if (duplicate) return null;
  const record: InstructionHistoryEntry = {
    ...input,
    id: input.id || `instruction-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    instruction,
    createdAt
  };
  target.instructionHistory.push(record);
  return record;
}

/** Older records keep their original instruction fields; surface them until migrated into the ledger. */
export function getOrderInstructionHistory(order: OrderRecord | any): InstructionHistoryEntry[] {
  const records: InstructionHistoryEntry[] = Array.isArray(order?.instructionHistory)
    ? [...order.instructionHistory]
    : [];
  const legacy: Array<{ stage: string; stageLabel: string; instruction?: string; sourceId?: string }> = [
    { stage: 'INQUIRY', stageLabel: 'Inquiry', instruction: order?.orderInstructions || order?.shareInstructions },
    { stage: 'ORDER_CREATION', stageLabel: 'Order creation', instruction: order?.notes },
    { stage: 'INQUIRY_PI', stageLabel: 'Inquiry PI', instruction: order?.inquiryPiInstructions || order?.inquiryPiNotes },
    { stage: 'ORDER_PI', stageLabel: 'Order PI', instruction: order?.piInstructions },
    { stage: 'FACTORY_ROUTING', stageLabel: 'Factory routing', instruction: order?.factoryInstructions },
    { stage: 'PRODUCTION_STOCK_CHECK', stageLabel: 'Production stock check / material request', instruction: order?.productionRequisitionNotes },
    { stage: 'FINISHED_STOCK_CHANGE', stageLabel: 'Finished stock change', instruction: order?.finishedStockChangeRequest?.notes },
    { stage: 'PRODUCTION_TO_QC', stageLabel: 'Production → QC', instruction: order?.assemblyNotes },
    { stage: 'BILLING', stageLabel: 'Billing', instruction: order?.billingNotes },
    { stage: 'DISPATCH', stageLabel: 'Dispatch / delivery', instruction: order?.dispatchInstructions }
  ];
  for (const item of legacy) {
    const instruction = String(item.instruction || '').trim();
    if (!instruction || records.some(entry => entry.stage === item.stage && entry.instruction.trim() === instruction)) continue;
    records.push({
      id: `legacy-instruction-${item.stage}-${order?.id || order?.masterOrderId || 'order'}`,
      stage: item.stage,
      stageLabel: item.stageLabel,
      instruction,
      createdBy: 'Not recorded (legacy order)',
      createdRole: 'LEGACY',
      createdAt: String(order?.createdAt || '')
    });
  }
  return records.sort((a, b) => {
    const at = Date.parse(a.createdAt || '');
    const bt = Date.parse(b.createdAt || '');
    return (Number.isFinite(at) ? at : Number.MAX_SAFE_INTEGER) - (Number.isFinite(bt) ? bt : Number.MAX_SAFE_INTEGER);
  });
}
