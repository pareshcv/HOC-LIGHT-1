import React from 'react';
import { useHorizontalScrollRetention } from '../../hooks/useHorizontalScrollRetention';
import { RefreshCw } from 'lucide-react';

export interface PipelineStageTabItem {
  id: string;
  label: string;
  count: number;
  color?: string;
  compactLabel?: string;
}

export interface PipelineStageTabsProps {
  title: string;
  totalCount: number;
  stages: PipelineStageTabItem[];
  activeStageId: string;
  onSelectStage: (stageId: string) => void;
  countSuffix?: string;
  onSyncData?: () => void;
  headerExtra?: React.ReactNode;
  syncing?: boolean;
  compactDesktop?: boolean;
  mobileFixed?: boolean;
}

export const PipelineStageTabs: React.FC<PipelineStageTabsProps> = ({
  title,
  totalCount,
  stages,
  activeStageId,
  onSelectStage,
  countSuffix = 'Orders',
  onSyncData,
  headerExtra,
  syncing = false,
  compactDesktop = false,
  mobileFixed = false
}) => {
  const {
    scrollRef: stageTabsRef,
    rememberScroll: rememberStageTabsScroll,
    preserveScrollOnChange: preserveStageTabScroll
  } = useHorizontalScrollRetention<HTMLDivElement>(`pipeline-stage-tabs:${title}`, activeStageId);

  return (
    <div className="space-y-2 sm:space-y-3">
      {/* Title & Count Row with Live Sync Button */}
      <div className="flex items-center justify-between border-b border-slate-200/80 pb-2 sm:pb-2.5 px-0.5 gap-2 flex-wrap">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <h3 className="text-sm sm:text-lg font-bold text-slate-900 tracking-tight font-sans">
            {title}
          </h3>
          <span className="text-[11px] sm:text-xs font-semibold text-slate-500">
            Total: <strong className="text-slate-900 font-mono">{totalCount}</strong> {countSuffix}
          </span>
        </div>

        <div className="ml-auto flex max-w-full min-w-0 items-center gap-2">
          {headerExtra}
          {onSyncData && (
          <button
            type="button"
            onClick={onSyncData}
            disabled={syncing}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50 shrink-0"
            title="Synchronize Live Orders & CRM Data"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-950 ${syncing ? 'animate-spin' : ''}`} />
            <span className="whitespace-nowrap">Sync Live<span className="hidden sm:inline"> Data</span></span>
          </button>
          )}
        </div>
      </div>

      {/* Horizontal Scrollable Tabs */}
      <div
        ref={stageTabsRef}
        onScroll={rememberStageTabsScroll}
        className={`${mobileFixed ? 'flex flex-nowrap gap-1 overflow-x-auto pb-1.5 w-full max-w-full touch-auto overscroll-x-contain overscroll-y-auto scrollbar-thin scrollbar-thumb-slate-300 sm:gap-2 sm:pb-2' : 'flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1.5 sm:pb-2 scrollbar-thin scrollbar-thumb-slate-300 w-full max-w-full touch-auto overscroll-x-contain overscroll-y-auto'} ${compactDesktop ? 'xl:overflow-x-hidden xl:gap-1' : ''}`}
      >
        {stages.map((stage) => {
          const isActive = activeStageId === stage.id;
          return (
            <button
              key={stage.id}
              data-theme-stage-tab="true"
              data-theme-surface-level={isActive ? "4" : "3"}
              role="tab"
              aria-selected={isActive}
              onClick={() => preserveStageTabScroll(() => onSelectStage(stage.id))}
              title={stage.label}
              className={`flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg sm:rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer border ${compactDesktop ? 'xl:flex-1 xl:min-w-0 xl:justify-center xl:gap-1 xl:px-1.5 xl:py-1 xl:text-[10px]' : ''} ${mobileFixed ? 'min-w-[20%] max-w-[20%] shrink-0 flex-col justify-center gap-0.5 whitespace-normal px-1 py-1.5 sm:min-w-0 sm:max-w-none sm:flex-row sm:gap-1.5 sm:px-3 sm:py-2' : ''} ${
                isActive
                  ? 'font-black shadow-xs'
                  : 'shadow-2xs'
              }`}
            >
              <span className={`min-w-0 ${mobileFixed ? 'whitespace-normal break-words text-center text-[9px] leading-tight sm:text-xs' : 'truncate'} ${compactDesktop ? 'xl:min-w-0' : ''}`} title={stage.label}>{mobileFixed && stage.compactLabel ? <><span className="sm:hidden">{stage.compactLabel}</span><span className="hidden sm:inline">{stage.label}</span></> : stage.label}</span>
              <span className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 rounded-full flex items-center justify-center px-0.5 text-[9px] sm:text-[10px] font-black ${compactDesktop ? 'xl:w-4 xl:h-4 xl:shrink-0' : ''} pipeline-stage-tab-count`}>
                {stage.count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
