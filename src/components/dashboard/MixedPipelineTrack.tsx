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
  add(shared, common, 'placed', 50, 140, 'shared-');
  add(shared, common, 'pi', 150, 140, 'shared-');
  add(shared, common, 'accepted', 250, 140, 'shared-');
  add(partA, a, 'material', 350, 42, 'a-', 'Part A · SKD');
  add(partB, b, 'material', 350, 238, 'b-', 'Part B · Production');
  add(partB, b, 'jv', 450, 238, 'b-');
  add(partB, b, 'production', 550, 238, 'b-');
  add(partB, b, 'qc', 650, 238, 'b-');
  add(shared, common, 'billing', 750, 140, 'shared-');
  add(shared, common, 'packing', 850, 140, 'shared-');
  add(shared, common, 'dispatch', 950, 140, 'shared-');
  line('M50 140 H150', common.pi);
  line('M150 140 H250', common.accepted);
  line('M250 140 H280 L350 42', a.material);
  line('M250 140 H280 L350 238', b.material);
  line('M350 42 H680 L710 140', a.material);
  line('M350 238 H450', b.jv);
  line('M450 238 H550', b.production);
  line('M550 238 H650', b.qc);
  line('M650 238 H680 L710 140', b.qc);
  line('M710 140 H750', common.billing);
  line('M750 140 H850', common.packing);
  line('M850 140 H950', common.dispatch);
  return <div data-mixed-pipeline className="relative h-[310px] min-w-[950px] w-full">
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 1000 310" preserveAspectRatio="none">
      {segments.map((segment, index) => <path key={index} d={segment.path} fill="none"
        stroke={pipelineStroke(segment.state)} strokeWidth="3" vectorEffect="non-scaling-stroke"
        data-mixed-line-state={segment.state} />)}
    </svg>
    {nodes.map(node => <div key={node.key} className="absolute flex w-[96px] -translate-x-1/2 flex-col items-center text-center"
      style={{ left: node.x / 10 + '%', top: node.y - 20 }}>
      <span data-mixed-line-state={node.state} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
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
