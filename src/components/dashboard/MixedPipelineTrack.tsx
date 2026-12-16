import React from 'react';
import { Check, X } from 'lucide-react';
import { getPipelineStageStates, pipelineStroke, type PipelineMilestone, type PipelineStageState } from '../../utils/mixedPipelineProgress';

type Point = { x: number; y: number };
type Node = Point & { key: string; label: string; state: PipelineStageState; caption?: string };
type Segment = { path: string; state: PipelineStageState };

export function MixedPipelineTrack({ shared, partA, partB, cancelled, completed }: {
  shared: PipelineMilestone[]; partA: PipelineMilestone[]; partB: PipelineMilestone[];
  cancelled: boolean; completed: boolean;
}) {
  const common = getPipelineStageStates(shared.filter(stage => ['placed', 'pi', 'accepted', 'billing', 'packing', 'dispatch'].includes(stage.key)), cancelled, completed);
  const a = getPipelineStageStates(partA.filter(stage => stage.key === 'material'), cancelled, completed);
  const b = getPipelineStageStates(partB.filter(stage => ['material', 'jv', 'production', 'qc'].includes(stage.key)), cancelled, completed);
  const nodes: Node[] = [];
  const segments: Segment[] = [];
  const add = (track: PipelineMilestone[], states: Record<string, PipelineStageState>, key: string,
    x: number, y: number, lane: string, caption?: string) => {
    const stage = track.find(item => item.key === key);
    if (stage) nodes.push({ x, y, key: lane + key, label: stage.label.replace(/^\d+\.\s*/, ''), state: states[key] || 'pending', caption });
  };
  const line = (path: string, state: PipelineStageState | undefined) => segments.push({ path, state: state || 'pending' });
  add(shared, common, 'placed', 40, 72, 'shared-');
  add(shared, common, 'pi', 130, 72, 'shared-');
  add(shared, common, 'accepted', 220, 72, 'shared-');
  // Center the single SKD milestone between the fork and the join.
  add(partA, a, 'material', 437.5, 20, 'a-', 'Part A · SKD');
  add(partB, b, 'material', 340, 104, 'b-', 'Part B · Production');
  add(partB, b, 'jv', 420, 104, 'b-');
  add(partB, b, 'production', 500, 104, 'b-');
  add(partB, b, 'qc', 580, 104, 'b-');
  add(shared, common, 'billing', 650, 72, 'shared-');
  add(shared, common, 'packing', 740, 72, 'shared-');
  add(shared, common, 'dispatch', 830, 72, 'shared-');
  line('M40 72 H130', common.pi);
  line('M130 72 H220', common.accepted);
  line('M220 72 H255 L340 20 H590 L620 72', a.material);
  line('M220 72 H255 L340 104', b.material);
  line('M340 104 H420', b.jv);
  line('M420 104 H500', b.production);
  line('M500 104 H580', b.qc);
  line('M580 104 H600 L620 72', b.qc);
  line('M620 72 H650', common.billing);
  line('M650 72 H740', common.packing);
  line('M740 72 H830', common.dispatch);
  return <div data-mixed-pipeline data-mixed-pipeline-width="880" className="relative h-[180px] min-w-[880px] w-full">
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 900 180" preserveAspectRatio="none">
      {segments.map((segment, index) => <path key={index} d={segment.path} fill="none"
        stroke={pipelineStroke(segment.state)} strokeWidth="3" vectorEffect="non-scaling-stroke"
        data-mixed-line-state={segment.state} />)}
    </svg>
    {nodes.map(node => <div key={node.key} data-mixed-part={node.key.startsWith('a-') ? 'A' : node.key.startsWith('b-') ? 'B' : undefined}
      data-mixed-stage-key={node.key} className="absolute flex w-[80px] -translate-x-1/2 flex-col items-center text-center"
      style={{ left: `${node.x / 900 * 100}%`, top: node.y - 16 }}>
      <span data-mixed-line-state={node.state} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
        style={{ backgroundColor: pipelineStroke(node.state) }} title={node.state}>
        {node.state === 'completed' ? <Check className="h-5 w-5 stroke-[3]" /> :
          node.state === 'bounced' || node.state === 'cancelled' ? <X className="h-4 w-4" /> :
            <span className="h-2 w-2 rounded-full bg-white/80" />}
      </span>
      <span className="mt-1.5 text-[11px] font-bold leading-tight">{node.label}</span>
      {node.caption && <span className="mt-0.5 text-[10px] font-semibold leading-tight">{node.caption}</span>}
    </div>)}
  </div>;
}
