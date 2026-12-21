import { getOrderInstructionHistory } from './instructionHistoryUtils';
import { getCleanOrderInstructionEntries } from './universalOrderItemUtils';

export function getDisplayOrderInstructions(order: any) {
  const seen = new Set<string>();
  const normalize = (value: unknown) => String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  const entries = getOrderInstructionHistory(order).filter(entry => {
    const key = normalize(entry.instruction);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  for (const child of (Array.isArray(order?.mixedChildren) ? order.mixedChildren : [])) {
    for (const entry of getOrderInstructionHistory(child)) {
      const key = normalize(entry.instruction);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      entries.push({ ...entry, id: 'part-' + String(child.mixedPartCode || child.id) + '-' + entry.id,
        stageLabel: `Part ${child.mixedPartCode || ''} · ${entry.stageLabel || entry.stage}` });
    }
  }
  // Some older orders kept multiple distinct notes in fields that share a
  // stage. The history reader uses the primary field, so include any remaining
  // alternate notes without repeating text already recorded in the ledger.
  const legacyAlternates: Array<[string, string, string]> = [
    ['INQUIRY', 'Inquiry', 'shareInstructions'],
    ['INQUIRY_PI', 'Inquiry PI', 'inquiryPiNotes'],
    ['FACTORY_ROUTING', 'Factory routing', 'factoryInstructions'],
    ['PRODUCTION_STOCK_CHECK', 'Stock', 'productionRequisitionNotes'],
    ['PRODUCTION_TO_QC', 'Production', 'productionActionInstructions']
  ];
  for (const [stage, stageLabel, field] of legacyAlternates) {
    const instruction = typeof order?.[field] === 'string' ? order[field].trim() : '';
    const key = normalize(instruction);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    entries.push({ id: 'legacy-alternate-' + field, stage, stageLabel, instruction,
      createdBy: 'Not recorded (legacy order)', createdRole: 'LEGACY', createdAt: '' });
  }
  for (const entry of getCleanOrderInstructionEntries(order)) {
    const key = normalize(entry.text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    entries.push({ id: 'extra-' + entries.length, stage: 'ORDER_CREATION', stageLabel: 'Order', instruction: entry.text, createdBy: entry.label, createdRole: 'Recorded', createdAt: '' });
  }
  return entries;
}

