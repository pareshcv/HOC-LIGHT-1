type InstructionHistoryEntry = {
  id: string;
  stage?: string;
  instruction: string;
  createdBy?: string;
  createdRole?: string;
  createdAt: string;
  [key: string]: any;
};
type OrderRecord = Record<string, any>;

export type InstructionHistoryTarget = {
  id?: string;
  instructionHistory?: InstructionHistoryEntry[];
};

export type InstructionHistoryInput = Omit<InstructionHistoryEntry, 'id' | 'createdAt'> & {
  id?: string;
  createdAt?: string;
};

const normalizeInstructionText = (value: unknown): string =>
  String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

const SHORT_STAGE_LABELS: Record<string, string> = {
  INQUIRY: 'Inquiry',
  ORDER_CREATION: 'Order',
  INQUIRY_PI: 'Inquiry PI',
  ORDER_PI: 'Order PI',
  FACTORY_STAGE: 'Factory',
  FACTORY_ROUTING: 'Factory',
  FACTORY_ACCEPTANCE: 'Factory Accept',
  PRODUCTION_STOCK_CHECK: 'Stock',
  FINISHED_STOCK_CHANGE: 'Finish',
  STORE_MATERIAL_ISSUE: 'Issue',
  MATERIAL_ACCEPTANCE: 'Material',
  PRODUCTION_TO_QC: 'Production',
  PRODUCTION_ACTION: 'Production',
  QC: 'QC',
  QC_MISMATCH: 'QC',
  PACKING: 'Packing',
  STOCK_JOURNAL: 'Stock JV',
  BILLING: 'Billing',
  DISPATCH: 'Dispatch'
};

export function getInstructionStageShortLabel(stage: unknown): string {
  const key = String(stage || '').trim().toUpperCase();
  return SHORT_STAGE_LABELS[key] || key.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase()) || 'Stage';
}

export function formatInstructionByline(entry: Pick<InstructionHistoryEntry, 'stage' | 'createdBy'>): string {
  const author = String(entry.createdBy || '').trim();
  const safeAuthor = author && !/^(not recorded.*|unknown|system|legacy record)$/i.test(author) ? author : 'Legacy record';
  return `${safeAuthor} (${getInstructionStageShortLabel(entry.stage)})`;
}

export function appendInstructionHistory(
  target: InstructionHistoryTarget,
  input: InstructionHistoryInput
): InstructionHistoryEntry | null {
  const instruction = String(input.instruction || '').trim();
  if (!instruction) return null;
  if (!Array.isArray(target.instructionHistory)) target.instructionHistory = [];
  const normalizedInstruction = normalizeInstructionText(instruction);
  // Instructions are copied through later stages. Record an instruction once
  // per order; later stages should only add text that is actually new.
  if (target.instructionHistory.some(entry => normalizeInstructionText(entry.instruction) === normalizedInstruction)) return null;
  const createdAt = input.createdAt || new Date().toISOString();
  const record: InstructionHistoryEntry = {
    ...input,
    id: input.id || `instruction-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    instruction,
    createdAt
  };
  target.instructionHistory.push(record);
  return record;
}

/** Resolve the recorded person who entered a particular stage instruction. */
export function getInstructionAuthor(order: OrderRecord | any, instruction: unknown, stage: string): string | undefined {
  const key = normalizeInstructionText(instruction);
  if (!key) return undefined;
  const stageAliases: Record<string, string[]> = {
    PRODUCTION_TO_QC: ['PRODUCTION_TO_QC', 'PRODUCTION_ACTION'],
    PRODUCTION_ACTION: ['PRODUCTION_ACTION', 'PRODUCTION_TO_QC']
  };
  const patterns = (stageAliases[String(stage || '').toUpperCase()] || [String(stage || '')])
    .map(value => new RegExp(value, 'i'));
  const match = getOrderInstructionHistory(order).find(entry =>
    normalizeInstructionText(entry.instruction) === key && patterns.some(pattern => pattern.test(String(entry.stage || '')))
  );
  const author = String(match?.createdBy || '').trim();
  return author && !/^(not recorded.*|unknown|system|legacy record)$/i.test(author) ? author : undefined;
}

/** Older records keep their original instruction fields; surface them until migrated into the ledger. */
export function getOrderInstructionHistory(order: OrderRecord | any): InstructionHistoryEntry[] {
  const ledger = Array.isArray(order?.instructionHistory)
    ? [...order.instructionHistory].sort((a, b) => {
        const at = Date.parse(a.createdAt || '');
        const bt = Date.parse(b.createdAt || '');
        return (Number.isFinite(at) ? at : Number.MAX_SAFE_INTEGER) - (Number.isFinite(bt) ? bt : Number.MAX_SAFE_INTEGER);
      })
    : [];
  const records: InstructionHistoryEntry[] = [];
  const seen = new Set<string>();
  const addUnique = (entry: InstructionHistoryEntry) => {
    const key = normalizeInstructionText(entry.instruction);
    if (!key || seen.has(key)) return;
    seen.add(key);
    records.push(entry);
  };
  ledger.forEach(addUnique);
  const legacy: Array<{ stage: string; stageLabel: string; instruction?: string }> = [
    { stage: 'INQUIRY', stageLabel: 'Inquiry', instruction: order?.orderInstructions || order?.shareInstructions },
    { stage: 'ORDER_CREATION', stageLabel: 'Order creation', instruction: order?.notes },
    { stage: 'INQUIRY_PI', stageLabel: 'Inquiry PI', instruction: order?.inquiryPiInstructions || order?.inquiryPiNotes },
    { stage: 'ORDER_PI', stageLabel: 'Order PI', instruction: order?.piInstructions },
    { stage: 'FACTORY_STAGE', stageLabel: 'Factory stage', instruction: order?.factoryStageInstructions },
    { stage: 'FACTORY_ROUTING', stageLabel: 'Factory routing', instruction: order?.factoryRoutingNotes || order?.factoryInstructions },
    { stage: 'FACTORY_ACCEPTANCE', stageLabel: 'Factory acceptance', instruction: order?.factoryAcceptanceInstructions },
    { stage: 'PRODUCTION_STOCK_CHECK', stageLabel: 'Production stock check / material request', instruction: order?.productionStockCheckInstructions || order?.productionRequisitionNotes },
    { stage: 'FINISHED_STOCK_CHANGE', stageLabel: 'Finished stock change', instruction: order?.finishedStockChangeRequest?.notes },
    { stage: 'STORE_MATERIAL_ISSUE', stageLabel: 'Store material issue', instruction: order?.storeIssueInstructions },
    { stage: 'MATERIAL_ACCEPTANCE', stageLabel: 'Material acceptance', instruction: order?.materialAcceptanceInstructions },
    { stage: 'PRODUCTION_TO_QC', stageLabel: 'Production → QC', instruction: order?.assemblyNotes || order?.productionActionInstructions },
    { stage: 'QC', stageLabel: 'Quality control', instruction: order?.qcInstructions },
    { stage: 'QC_MISMATCH', stageLabel: 'Quality control mismatch', instruction: order?.qcMismatchInstructions },
    { stage: 'PACKING', stageLabel: 'Packing', instruction: order?.packingInstructions },
    { stage: 'STOCK_JOURNAL', stageLabel: 'Stock journal', instruction: order?.stockJournalInstructions },
    { stage: 'BILLING', stageLabel: 'Billing', instruction: order?.billingNotes },
    { stage: 'DISPATCH', stageLabel: 'Dispatch / delivery', instruction: order?.dispatchInstructions }
  ];
  for (const item of legacy) {
    const instruction = String(item.instruction || '').trim();
    const key = normalizeInstructionText(instruction);
    if (!key || seen.has(key)) continue;
    addUnique({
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
