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
  add(shared, common, 'placed', 40, 38, 'shared-');
  add(shared, common, 'pi', 130, 38, 'shared-');
  add(shared, common, 'accepted', 220, 38, 'shared-');
  add(partA, a, 'material', 460, 15, 'a-', 'Part A · SKD');
  add(partB, b, 'material', 340, 61, 'b-');
  add(partB, b, 'jv', 420, 61, 'b-');
  add(partB, b, 'production', 500, 61, 'b-');
  add(partB, b, 'qc', 580, 61, 'b-');
  add(shared, common, 'billing', 680, 38, 'shared-');
  add(shared, common, 'packing', 770, 38, 'shared-');
  add(shared, common, 'dispatch', 860, 38, 'shared-');
  const segments: Array<[string, PipelineStageState | undefined]> = [
    ['M40 38 H130', common.pi], ['M130 38 H220', common.accepted],
    ['M220 38 H260 L310 15 H610 L660 38 H680', a.material],
    ['M220 38 H260 L310 61 H340', b.material],
    ['M340 61 H420', b.jv], ['M420 61 H500', b.production],
    ['M500 61 H580', b.qc], ['M580 61 H610 L660 38', b.qc],
    ['M680 38 H770', common.packing], ['M770 38 H860', common.dispatch]
  ];
  return <div data-mixed-pipeline data-mixed-pipeline-width="900" className="relative h-[110px] w-[900px] shrink-0">
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 900 110" preserveAspectRatio="xMinYMin meet">
      {segments.map(([path, state], index) => <path key={index} d={path} fill="none"
        stroke={pipelineStroke(state || 'pending')} strokeWidth="3" strokeLinejoin="round"
        data-mixed-line-state={state || 'pending'} />)}
    </svg>
    {nodes.map(node => <div key={node.key} data-mixed-part={node.key.startsWith('a-') ? 'A' : node.key.startsWith('b-') ? 'B' : undefined}
      data-mixed-stage-key={node.key} className={`absolute flex -translate-x-1/2 flex-col items-center text-center ${node.key.startsWith('a-') ? 'w-[150px]' : 'w-[80px]'}`}
      style={{ left: node.x, top: node.y - 12 }}>
      <span data-mixed-line-state={node.state} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white"
        style={{ backgroundColor: pipelineStroke(node.state) }} title={node.state}>
        {node.state === 'completed' ? <Check className="h-5 w-5 stroke-[3]" /> :
          node.state === 'bounced' || node.state === 'cancelled' ? <X className="h-4 w-4" /> :
            <span className="h-2 w-2 rounded-full bg-white/80" />}
      </span>
      <div className="mt-0.5 whitespace-nowrap text-[10px] leading-none">
        <span className="font-bold">{node.label}</span>
        {node.caption && <span className="font-semibold"> - {node.caption}</span>}
      </div>
    </div>)}
    {partB.some(stage => stage.key === 'material') && <div data-mixed-lane-caption="B"
      className="absolute whitespace-nowrap text-center text-[10px] font-semibold leading-none" style={{ left: 460, top: 94, transform: 'translateX(-50%)' }}>
      Part B · Production Line
    </div>}
  </div>;
}
