export type PipelineMilestone = {
  key: string; label: string; done: boolean; active: boolean; notApplicable: boolean; accountingPending?: boolean;
};
export type PipelineStageState = 'completed' | 'active' | 'pending' | 'bounced' | 'cancelled';

/** Resolve each lane independently. Accounting can remain active after packing. */
export function getPipelineStageStates(track: PipelineMilestone[], cancelled: boolean, completed: boolean): Record<string, PipelineStageState> {
  const lastDone = track.reduce((last, stage, index) => stage.done ? index : last, -1);
  const active = track.findIndex((stage, index) =>
    !stage.done && !stage.notApplicable && stage.active && (index > lastDone || stage.accountingPending));
  return Object.fromEntries(track.map((stage, index) => [stage.key,
    stage.done ? 'completed' : cancelled ? 'cancelled' : stage.notApplicable ? 'bounced' :
      index === active && (!completed || stage.accountingPending) ? 'active' : 'pending']));
}

export const pipelineStroke = (state: PipelineStageState) => ({
  completed: '#2fb36c', active: '#f59e0b', pending: '#7a7a7a', bounced: '#14532d', cancelled: '#dc2626'
})[state];
