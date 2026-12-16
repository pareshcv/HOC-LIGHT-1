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
  add(shared, common, 'placed', 50, 80, 'shared-');
  add(shared, common, 'pi', 150, 80, 'shared-');
  add(shared, common, 'accepted', 250, 80, 'shared-');
  add(partA, a, 'material', 500, 28, 'a-', 'Part A · SKD');
  add(partB, b, 'material', 350, 132, 'b-', 'Part B · Production');
  add(partB, b, 'jv', 450, 132, 'b-');
  add(partB, b, 'production', 550, 132, 'b-');
  add(partB, b, 'qc', 650, 132, 'b-');
  add(shared, common, 'billing', 750, 80, 'shared-');
  add(shared, common, 'packing', 850, 80, 'shared-');
  add(shared, common, 'dispatch', 950, 80, 'shared-');
  line('M50 80 H150', common.pi);
  line('M150 80 H250', common.accepted);
  line('M250 80 H280 L350 28', a.material);
  line('M250 80 H280 L350 132', b.material);
  line('M350 28 H680 L710 80', a.material);
  line('M350 132 H450', b.jv);
  line('M450 132 H550', b.production);
  line('M550 132 H650', b.qc);
  line('M650 132 H680 L710 80', b.qc);
  line('M710 80 H750', common.billing);
  line('M750 80 H850', common.packing);
  line('M850 80 H950', common.dispatch);
  return <div data-mixed-pipeline className="relative h-[198px] min-w-[950px] w-full">
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 1000 198" preserveAspectRatio="none">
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
