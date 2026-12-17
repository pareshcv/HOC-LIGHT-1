import React from 'react';
import { Check, X } from 'lucide-react';
import { getPipelineStageStates, pipelineStroke, type PipelineMilestone, type PipelineStageState } from '../../utils/mixedPipelineProgress';

type Node = { x: number; y: number; key: string; label: string; state: PipelineStageState; caption?: string };

// Paths and milestones share coordinates. The track fills desktop space and
// scrolls at the normal stage spacing on narrow screens.
export function MixedPipelineTrack({ shared, partA, partB, cancelled, completed }: {
  shared: PipelineMilestone[]; partA: PipelineMilestone[]; partB: PipelineMilestone[];
  cancelled: boolean; completed: boolean;
}) {
  const common = getPipelineStageStates(shared, cancelled, completed);
  const a = getPipelineStageStates(partA, cancelled, completed);
  const b = getPipelineStageStates(partB, cancelled, completed);
  const nodes: Node[] = [];
  const add = (track: PipelineMilestone[], states: Record<string, PipelineStageState>, key: string,
    x: number, y: number, lane: string, caption?: string) => {
    const stage = track.find(item => item.key === key);
    if (stage) nodes.push({ x, y, key: lane + key, label: stage.label.replace(/^\d+\.\s*/, ''), state: states[key] || 'pending', caption });
  };
  add(shared, common, 'placed', 56, 52, 'shared-');
  add(shared, common, 'pi', 168, 52, 'shared-');
  add(shared, common, 'accepted', 280, 52, 'shared-');
  add(partA, a, 'material', 560, 20, 'a-', 'Part A · SKD');
  add(partB, b, 'material', 392, 84, 'b-');
  add(partB, b, 'jv', 504, 84, 'b-');
  add(partB, b, 'production', 616, 84, 'b-');
  add(partB, b, 'qc', 728, 84, 'b-');
  add(shared, common, 'billing', 840, 52, 'shared-');
  add(shared, common, 'packing', 952, 52, 'shared-');
  add(shared, common, 'dispatch', 1064, 52, 'shared-');
  const segments: Array<[string, PipelineStageState | undefined]> = [
    ['M56 52 H168', common.pi], ['M168 52 H280', common.accepted],
    ['M280 52 H300 L340 20 H780 L820 52 H840', a.material],
    ['M280 52 H300 L340 84 H392', b.material],
    ['M392 84 H504', b.jv], ['M504 84 H616', b.production],
    ['M616 84 H728', b.qc], ['M728 84 H780 L820 52', b.qc],
    ['M840 52 H952', common.packing], ['M952 52 H1064', common.dispatch]
  ];
  return <div data-mixed-pipeline data-mixed-pipeline-width="1120" className="relative h-[158px] w-full min-w-[1120px] lg:min-w-[920px]">
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 1120 158" preserveAspectRatio="none">
      {segments.map(([path, state], index) => <path key={index} d={path} fill="none"
        stroke={pipelineStroke(state || 'pending')} strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
        data-mixed-line-state={state || 'pending'} />)}
    </svg>
    {nodes.map(node => <div key={node.key} data-mixed-part={node.key.startsWith('a-') ? 'A' : node.key.startsWith('b-') ? 'B' : undefined}
      data-mixed-stage-key={node.key} className={`absolute flex -translate-x-1/2 flex-col items-center text-center ${node.key.startsWith('a-') ? 'w-[190px]' : 'w-[90px]'}`}
      style={{ left: (node.x / 1120 * 100) + '%', top: node.y - 20 }}>
      <span data-mixed-line-state={node.state} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
        style={{ backgroundColor: pipelineStroke(node.state) }} title={node.state}>
        {node.state === 'completed' ? <Check className="h-5 w-5 stroke-[3]" /> :
          node.state === 'bounced' || node.state === 'cancelled' ? <X className="h-4 w-4" /> :
            <span className="h-2 w-2 rounded-full bg-white/80" />}
      </span>
      <div className={`mt-0.5 text-[11px] leading-tight ${node.caption ? "whitespace-nowrap" : ""}`}>
        <span className="font-bold">{node.label}</span>
        {node.caption && <span className="font-semibold"> - {node.caption}</span>}
      </div>
    </div>)}
    {partB.some(stage => stage.key === 'material') && <div data-mixed-lane-caption="B"
      className="absolute whitespace-nowrap text-center text-[10px] font-semibold leading-none" style={{ left: '50%', top: 140, transform: 'translateX(-50%)' }}>
      Part B · Production Line
    </div>}
  </div>;
}
