import React from 'react';
import { Check, X } from 'lucide-react';
import { getPipelineStageStates, pipelineStroke, type PipelineMilestone, type PipelineStageState } from '../../utils/mixedPipelineProgress';

type Node = { x: number; y: number; key: string; label: string; state: PipelineStageState; caption?: string };

// All paths and milestones share one coordinate system. A fixed drawing width
// keeps the fork symmetrical on narrow screens inside the scrolling container.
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
  add(shared, common, 'placed', 40, 82, 'shared-');
  add(shared, common, 'pi', 130, 82, 'shared-');
  add(shared, common, 'accepted', 220, 82, 'shared-');
  add(partA, a, 'material', 460, 50, 'a-', 'Part A · SKD');
  add(partB, b, 'material', 340, 114, 'b-');
  add(partB, b, 'jv', 420, 114, 'b-');
  add(partB, b, 'production', 500, 114, 'b-');
  add(partB, b, 'qc', 580, 114, 'b-');
  add(shared, common, 'billing', 680, 82, 'shared-');
  add(shared, common, 'packing', 770, 82, 'shared-');
  add(shared, common, 'dispatch', 860, 82, 'shared-');
  const segments: Array<[string, PipelineStageState | undefined]> = [
    ['M40 82 H130', common.pi], ['M130 82 H220', common.accepted],
    ['M220 82 H260 L310 50 H610 L660 82 H680', a.material],
    ['M220 82 H260 L310 114 H340', b.material],
    ['M340 114 H420', b.jv], ['M420 114 H500', b.production],
    ['M500 114 H580', b.qc], ['M580 114 H610 L660 82', b.qc],
    ['M680 82 H770', common.packing], ['M770 82 H860', common.dispatch]
  ];
  return <div data-mixed-pipeline data-mixed-pipeline-width="900" className="relative h-[200px] w-[900px] shrink-0">
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 900 200" preserveAspectRatio="xMinYMin meet">
      {segments.map(([path, state], index) => <path key={index} d={path} fill="none"
        stroke={pipelineStroke(state || 'pending')} strokeWidth="3" strokeLinejoin="round"
        data-mixed-line-state={state || 'pending'} />)}
    </svg>
    {nodes.map(node => <div key={node.key} data-mixed-part={node.key.startsWith('a-') ? 'A' : node.key.startsWith('b-') ? 'B' : undefined}
      data-mixed-stage-key={node.key} className={`absolute flex -translate-x-1/2 flex-col items-center text-center ${node.key.startsWith('a-') ? 'w-[150px]' : 'w-[80px]'}`}
      style={{ left: node.x, top: node.y - 16 }}>
      <span data-mixed-line-state={node.state} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
        style={{ backgroundColor: pipelineStroke(node.state) }} title={node.state}>
        {node.state === 'completed' ? <Check className="h-5 w-5 stroke-[3]" /> :
          node.state === 'bounced' || node.state === 'cancelled' ? <X className="h-4 w-4" /> :
            <span className="h-2 w-2 rounded-full bg-white/80" />}
      </span>
      <div className="mt-1">
        <span className="block text-[11px] font-bold leading-tight">{node.label}</span>
        {node.caption && <span className="block text-[10px] font-semibold leading-tight">{node.caption}</span>}
      </div>
    </div>)}
    {partB.some(stage => stage.key === 'material') && <div data-mixed-lane-caption="B"
      className="absolute text-center text-[10px] font-semibold" style={{ left: 460, top: 176, transform: 'translateX(-50%)' }}>
      Part B · Production Line
    </div>}
  </div>;
}
