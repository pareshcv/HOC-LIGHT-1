import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  MountingPcbParty,
  MountingPcbSmdItem,
  MountingPcbStockItem,
  MountingPcbTransaction,
  groupMountingPcbTransactionsByVoucher,
  summarizeMountingPcbJobWork,
  summarizeMountingPcbSmdStock
} from '../../utils/mountingPcbUtils';

type ExplorerKind = 'BARE_ISSUED' | 'BARE_PENDING' | 'SMD_ISSUED' | 'SMD_PENDING';
type ModelKind = 'BARE' | 'SMD' | 'ASSEMBLY';
type ModelSelection = { kind: ModelKind; id: string; name: string };
type FixedMovement = 'BARE_ISSUE' | 'SMD_ISSUE' | null;

interface MountingPcbLedgerExplorerProps {
  transactions: MountingPcbTransaction[];
  items: MountingPcbStockItem[];
  smdItems: MountingPcbSmdItem[];
  parties: MountingPcbParty[];
  showSummaryCards?: boolean;
  showRecentHistory?: boolean;
  showStatisticsTriggers?: boolean;
  summaryBareBalances?: any[];
  summarySmdBalances?: any[];
  summaryAutomaticUsage?: any[];
  onHistoryFiltersChange?: (filters: Record<string, string>) => void;
  onLoadMore?: () => void;
  historyHasMore?: boolean;
  historyTotal?: number;
  loadingMore?: boolean;
}

const formatLedgerDate = (value: string) => {
  const parsed = new Date(String(value || '') + 'T00:00:00');
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const movementText = (type: MountingPcbTransaction['type']) => {
  if (type === 'BARE_ISSUE') return 'Bare PCB issued';
  if (type === 'BARE_RETURN') return 'Bare PCB returned';
  if (type === 'FINISHED_RETURN') return 'Assembly / Finish PCB received';
  if (type === 'SMD_ISSUE') return 'SMD issued';
  if (type === 'SMD_RETURN') return 'SMD returned';
  return 'Automatic SMD used';
};

export const MountingPcbLedgerExplorer: React.FC<MountingPcbLedgerExplorerProps> = ({
  transactions,
  items,
  smdItems,
  parties,
  showSummaryCards = false,
  showRecentHistory = true,
  showStatisticsTriggers = true,
  summaryBareBalances,
  summarySmdBalances,
  summaryAutomaticUsage,
  onHistoryFiltersChange,
  onLoadMore,
  historyHasMore = false,
  historyTotal = 0,
  loadingMore = false
}) => {
  const [activeView, setActiveView] = useState<ExplorerKind | 'ALL' | 'BARE_STATS' | 'SMD_STATS' | 'ASSEMBLY_STATS' | null>(null);
  const [selectedModel, setSelectedModel] = useState<ModelSelection | null>(null);
  const [selectedVoucherId, setSelectedVoucherId] = useState('');
  const [fixedMovement, setFixedMovement] = useState<FixedMovement>(null);
  const [dateFilter, setDateFilter] = useState('');
  const [searchText, setSearchText] = useState('');
  const [pcbFilter, setPcbFilter] = useState('');
  const [assemblyFilter, setAssemblyFilter] = useState('');
  const [partyScopeId, setPartyScopeId] = useState(parties.length === 1 ? parties[0].id : '');

  useEffect(() => {
    if (partyScopeId && !parties.some(party => party.id === partyScopeId)) setPartyScopeId('');
  }, [parties, partyScopeId]);

  useEffect(() => {
    if (!activeView || !onHistoryFiltersChange) return;
    const timer = window.setTimeout(() => {
      const filters: Record<string, string> = {};
      if (searchText.trim()) filters.q = searchText.trim();
      if (dateFilter) filters.date = dateFilter;
      if (partyScopeId) filters.partyId = partyScopeId;
      if (fixedMovement) filters.movement = fixedMovement;
      if (pcbFilter) filters.bareItemId = pcbFilter;
      if (assemblyFilter.startsWith('SMD:')) filters.smdItemId = assemblyFilter.slice(4);
      else if (assemblyFilter.startsWith('FINISH:')) filters.finishedItemId = assemblyFilter.slice(7);
      if (selectedVoucherId && activeView === 'ALL') filters.voucherId = selectedVoucherId;
      if (selectedModel) {
        if (selectedModel.kind === 'BARE') filters.bareItemId = selectedModel.id;
        else if (selectedModel.kind === 'SMD') filters.smdItemId = selectedModel.id;
        else filters.finishedItemId = selectedModel.id;
        filters.sort = 'oldest';
      } else if (activeView === 'BARE_ISSUED') filters.movement = 'BARE_ISSUE';
      else if (activeView === 'SMD_ISSUED') filters.movement = 'SMD_ISSUE';
      else if (activeView === 'BARE_STATS' || activeView === 'BARE_PENDING') filters.bareItemId = '';
      else if (activeView === 'SMD_STATS' || activeView === 'SMD_PENDING') filters.smdItemId = '';
      onHistoryFiltersChange(filters);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [activeView, searchText, dateFilter, pcbFilter, assemblyFilter, partyScopeId, fixedMovement, selectedVoucherId, selectedModel, onHistoryFiltersChange]);



  const activeTransactions = useMemo(
    () => transactions.filter(tx => !tx.deletedAt),
    [transactions]
  );
  const scopedParties = useMemo(
    () => partyScopeId ? parties.filter(party => party.id === partyScopeId) : parties,
    [parties, partyScopeId]
  );
  const scopedTransactions = useMemo(
    () => activeTransactions.filter(tx => !partyScopeId || tx.partyId === partyScopeId),
    [activeTransactions, partyScopeId]
  );
  const bareBalances = useMemo(
    () => summaryBareBalances
      ? summaryBareBalances.filter(row => !partyScopeId || row.partyId === partyScopeId)
      : summarizeMountingPcbJobWork(items, scopedParties, scopedTransactions),
    [items, scopedParties, scopedTransactions, partyScopeId, summaryBareBalances]
  );
  const smdBalances = useMemo(
    () => summarySmdBalances
      ? summarySmdBalances.filter(row => !partyScopeId || row.partyId === partyScopeId)
      : summarizeMountingPcbSmdStock(smdItems, scopedParties, scopedTransactions),
    [smdItems, scopedParties, scopedTransactions, partyScopeId, summarySmdBalances]
  );
  const movementVouchers = useMemo(
    () => groupMountingPcbTransactionsByVoucher(scopedTransactions),
    [scopedTransactions]
  );
  const partyNames = useMemo(
    () => new Map(parties.map(party => [party.id, party.name])),
    [parties]
  );
  const bareNames = useMemo(
    () => new Map(items.map(item => [item.id, item.name])),
    [items]
  );
  const smdNames = useMemo(
    () => new Map(smdItems.map(item => [item.id, item.name])),
    [smdItems]
  );
  const assemblyModels = useMemo(
    () => items.flatMap(item => (item.finishedItems || []).map(finish => ({
      id: finish.id,
      name: finish.name,
      bareItemId: item.id
    }))),
    [items]
  );
  const assemblyBareById = useMemo(
    () => new Map(assemblyModels.map(model => [model.id, model.bareItemId])),
    [assemblyModels]
  );

  const issuedBareIds = useMemo(() => new Set(summaryBareBalances
    ? summaryBareBalances.filter(row => (!partyScopeId || row.partyId === partyScopeId) && row.issued > 0).map(row => row.bareItemId)
    : scopedTransactions.filter(tx => tx.type === 'BARE_ISSUE' && Number(tx.quantity) > 0).map(tx => tx.bareItemId)),
  [summaryBareBalances, partyScopeId, scopedTransactions]);
  const issuedSmdIds = useMemo(() => new Set(summarySmdBalances
    ? summarySmdBalances.filter(row => (!partyScopeId || row.partyId === partyScopeId) && row.issued > 0).map(row => row.smdItemId)
    : scopedTransactions.filter(tx => tx.type === 'SMD_ISSUE' && Number(tx.quantity) > 0).map(tx => tx.smdItemId || '')),
  [summarySmdBalances, partyScopeId, scopedTransactions]);
  const bareModelOptions = useMemo(() => items.filter(item => issuedBareIds.has(item.id)), [items, issuedBareIds]);
  const smdModelOptions = useMemo(() => smdItems.filter(item => issuedSmdIds.has(item.id)), [smdItems, issuedSmdIds]);
  const assemblyModelOptions = useMemo(
    () => assemblyModels.filter(model => issuedBareIds.has(model.bareItemId)),
    [assemblyModels, issuedBareIds]
  );

  const bareStats = useMemo(() => bareModelOptions.map(item => {
    const rows = bareBalances.filter(row => row.bareItemId === item.id);
    return {
      id: item.id,
      name: item.name,
      issued: rows.reduce((sum, row) => sum + row.issued, 0),
      used: rows.reduce((sum, row) => sum + row.finishedReturned, 0),
      returned: rows.reduce((sum, row) => sum + row.bareReturned, 0),
      pending: rows.reduce((sum, row) => sum + row.pending, 0)
    };
  }), [bareModelOptions, bareBalances]);

  const smdStats = useMemo(() => smdModelOptions.map(item => {
    const rows = smdBalances.filter(row => row.smdItemId === item.id);
    return {
      id: item.id,
      name: item.name,
      issued: rows.reduce((sum, row) => sum + row.issued, 0),
      used: rows.reduce((sum, row) => sum + row.consumed, 0),
      returned: rows.reduce((sum, row) => sum + row.returned, 0),
      pending: rows.reduce((sum, row) => sum + row.pending, 0)
    };
  }), [smdModelOptions, smdBalances]);

  const assemblyStats = useMemo(() => assemblyModelOptions.map(model => {
    const returned = summaryAutomaticUsage
      ? summaryAutomaticUsage.filter(row => row.finishedItemId === model.id && (!partyScopeId || row.partyId === partyScopeId)).reduce((sum, row) => sum + Number(row.finishedQuantity || 0), 0)
      : scopedTransactions.filter(tx => tx.type === 'FINISHED_RETURN' && tx.finishedItemId === model.id).reduce((sum, tx) => sum + Number(tx.quantity || 0), 0);
    return { ...model, returned };
  }), [assemblyModelOptions, scopedTransactions, summaryAutomaticUsage, partyScopeId]);

  const bareIssuedTotal = bareStats.reduce((sum, row) => sum + row.issued, 0);
  const barePendingTotal = bareStats.reduce((sum, row) => sum + row.pending, 0);
  const smdIssuedTotal = smdStats.reduce((sum, row) => sum + row.issued, 0);
  const smdPendingTotal = smdStats.reduce((sum, row) => sum + row.pending, 0);

  const issueVoucherGroups = (kind: 'BARE_ISSUED' | 'SMD_ISSUED') => {
    const targetType = kind === 'BARE_ISSUED' ? 'BARE_ISSUE' : 'SMD_ISSUE';
    return groupMountingPcbTransactionsByVoucher(scopedTransactions.filter(tx => tx.type === targetType));
  };

  const filteredTransactions = useMemo(() => scopedTransactions.filter(tx => {
    if (fixedMovement && tx.type !== fixedMovement) return false;
    if (dateFilter && tx.date !== dateFilter) return false;
    if (pcbFilter) {
      const mappedBareItemId = tx.type === 'FINISHED_RETURN'
        ? assemblyBareById.get(tx.finishedItemId || '') || tx.bareItemId
        : tx.bareItemId;
      const matchesBare = mappedBareItemId === pcbFilter &&
        ['BARE_ISSUE', 'BARE_RETURN', 'FINISHED_RETURN', 'SMD_CONSUMED'].includes(tx.type);
      if (!matchesBare) return false;
    }
    if (assemblyFilter) {
      const isSmdModel = assemblyFilter.startsWith('SMD:');
      const selectedModelId = assemblyFilter.slice(isSmdModel ? 4 : 7);
      if (isSmdModel ? tx.smdItemId !== selectedModelId : tx.finishedItemId !== selectedModelId) return false;
    }
    return true;
  }), [scopedTransactions, assemblyBareById, fixedMovement, dateFilter, pcbFilter, assemblyFilter]);

  const filteredVouchers = useMemo(
    () => groupMountingPcbTransactionsByVoucher(filteredTransactions),
    [filteredTransactions]
  );

  const openAll = (movement: FixedMovement = null, voucherId = '') => {
    setDateFilter('');
    
    setPcbFilter('');
    setAssemblyFilter('');
    setSearchText('');
    setFixedMovement(movement);
    setSelectedVoucherId(voucherId);
    setSelectedModel(null);
    setActiveView('ALL');
  };

  const closeView = () => {
    setActiveView(null);
    setSelectedModel(null);
    setSelectedVoucherId('');
    setFixedMovement(null);
    setSearchText('');
    setDateFilter('');
    
    setPcbFilter('');
    setAssemblyFilter('');
    if (onHistoryFiltersChange) onHistoryFiltersChange({});
  };

  const selectedModelTransactions = (selection: ModelSelection) => {
    if (selection.kind === 'BARE') {
      return scopedTransactions.filter(tx => {
        const mappedBareItemId = tx.type === 'FINISHED_RETURN'
          ? assemblyBareById.get(tx.finishedItemId || '') || tx.bareItemId
          : tx.bareItemId;
        return mappedBareItemId === selection.id &&
          ['BARE_ISSUE', 'BARE_RETURN', 'FINISHED_RETURN'].includes(tx.type);
      });
    }
    if (selection.kind === 'SMD') {
      return scopedTransactions.filter(tx => tx.smdItemId === selection.id &&
        ['SMD_ISSUE', 'SMD_RETURN', 'SMD_CONSUMED'].includes(tx.type));
    }
    return scopedTransactions.filter(tx => tx.finishedItemId === selection.id && tx.type === 'FINISHED_RETURN');
  };

  const modelStatementRows = selectedModel ? selectedModelTransactions(selectedModel).slice().sort((a, b) =>
    String(a.date || '').localeCompare(String(b.date || '')) ||
    String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
    String(a.id || '').localeCompare(String(b.id || ''))
  ) : [];

  const renderModelName = (tx: MountingPcbTransaction) => {
    if (tx.type === 'SMD_ISSUE' || tx.type === 'SMD_RETURN' || tx.type === 'SMD_CONSUMED') {
      return smdNames.get(tx.smdItemId || '') || tx.smdItemId || 'SMD';
    }
    if (tx.type === 'FINISHED_RETURN' && tx.finishedItemId) {
      const model = assemblyModels.find(item => item.id === tx.finishedItemId);
      return model?.name || 'Assembly / Finish PCB';
    }
    return bareNames.get(tx.bareItemId) || tx.bareItemId || 'Bare PCB';
  };

  const voucherQuantities = (lines: MountingPcbTransaction[]) => ({
    pcb: lines.filter(tx => ['BARE_ISSUE', 'BARE_RETURN', 'FINISHED_RETURN'].includes(tx.type))
      .reduce((sum, tx) => sum + Number(tx.quantity || 0), 0),
    smd: lines.filter(tx => ['SMD_ISSUE', 'SMD_RETURN', 'SMD_CONSUMED'].includes(tx.type))
      .reduce((sum, tx) => sum + Number(tx.quantity || 0), 0)
  });

  const statementBalanceByParty = new Map<string, number>();
  const statementRows = modelStatementRows.map(tx => {
    const partyKey = tx.partyId;
    const prior = statementBalanceByParty.get(partyKey) || 0;
    let issued = 0;
    let used = 0;
    let returned = 0;
    let delta = 0;
    let movement = movementText(tx.type);
    if (selectedModel?.kind === 'BARE') {
      if (tx.type === 'BARE_ISSUE') { issued = Number(tx.quantity); delta = issued; }
      else if (tx.type === 'FINISHED_RETURN') { used = Number(tx.quantity); delta = -used; }
      else { returned = Number(tx.quantity); delta = -returned; }
    } else if (selectedModel?.kind === 'SMD') {
      if (tx.type === 'SMD_ISSUE') { issued = Number(tx.quantity); delta = issued; }
      else if (tx.type === 'SMD_CONSUMED') { used = Number(tx.quantity); delta = -used; }
      else { returned = Number(tx.quantity); delta = -returned; }
    } else {
      returned = Number(tx.quantity);
      movement = 'Assembly / Finish PCB received';
      delta = returned;
    }
    const balance = prior + delta;
    statementBalanceByParty.set(partyKey, balance);
    return { tx, issued, used, returned, balance: Math.max(0, balance), movement };
  });

  const showIssueView = (kind: 'BARE_ISSUED' | 'SMD_ISSUED') => {
    setSelectedModel(null);
    setActiveView(kind);
  };

  const showStatsView = (kind: 'BARE_STATS' | 'SMD_STATS' | 'ASSEMBLY_STATS' | 'BARE_PENDING' | 'SMD_PENDING') => {
    setSelectedModel(null);
    setActiveView(kind);
  };

  const modalTitle = activeView === 'ALL' ? 'PCB & Assembly movement history'
    : activeView === 'BARE_ISSUED' ? 'Bare PCB issue history'
    : activeView === 'SMD_ISSUED' ? 'SMD / Assembly issue history'
    : activeView === 'BARE_PENDING' || activeView === 'BARE_STATS' ? 'Bare PCB pending by model'
    : activeView === 'SMD_PENDING' || activeView === 'SMD_STATS' ? 'SMD pending by model'
    : 'Assembly / Finish PCB by model';

  const renderIssueVoucherRows = (kind: 'BARE_ISSUED' | 'SMD_ISSUED') => {
    const rows = issueVoucherGroups(kind).slice(0, 5);
    if (!rows.length) return <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No issue vouchers are recorded.</p>;
    return <div data-scroll-container="true" className="overflow-x-auto rounded-xl border border-slate-200"><table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[560px] text-left text-sm">
      <thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2.5 px-3">Date</th><th className="py-2.5 px-3">Voucher</th><th className="py-2.5 px-3">Model</th><th className="py-2.5 px-3 text-right">Quantity</th></tr></thead>
      <tbody>{rows.map(group => {
        const issueLines = group.lines.filter(tx => tx.type === (kind === 'BARE_ISSUED' ? 'BARE_ISSUE' : 'SMD_ISSUE'));
        return <tr key={group.voucherId} className="border-b last:border-0">
          <td className="py-2 pr-3 whitespace-nowrap">{formatLedgerDate(group.date)}</td>
          <td className="py-2 pr-3"><button type="button" data-theme-inline-link="true" onClick={() => openAll(kind === 'BARE_ISSUED' ? 'BARE_ISSUE' : 'SMD_ISSUE', group.voucherId)} className="font-semibold text-indigo-700 underline underline-offset-2">{group.voucherNo}</button></td>
          <td className="py-2 pr-3">{issueLines.map(tx => renderModelName(tx)).filter((name, index, all) => all.indexOf(name) === index).join(', ')}</td>
          <td className="py-2 text-right font-black">{issueLines.reduce((sum, tx) => sum + Number(tx.quantity || 0), 0).toLocaleString('en-IN')} pcs</td>
        </tr>;
      })}</tbody>
    </table></div>;
  };

  const renderFullHistory = () => <div className="space-y-3">
    <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
      <label className="text-[11px] font-bold text-slate-700">Search all ledger records<input type="search" value={searchText} onChange={event => setSearchText(event.target.value)} placeholder="Voucher, party, model, notes…" className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs" /></label>
      {parties.length > 1 && <label className="text-[11px] font-bold text-slate-700">Party<select value={partyScopeId} onChange={event => { setPartyScopeId(event.target.value); setPcbFilter(''); setAssemblyFilter(''); }} className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"><option value="">All parties</option>{parties.map(party => <option key={party.id} value={party.id}>{party.name}</option>)}</select></label>}
      <label className="text-[11px] font-bold text-slate-700">Date<input type="date" value={dateFilter} onChange={event => setDateFilter(event.target.value)} className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs" /></label>
      <label className="text-[11px] font-bold text-slate-700">PCB model<select value={pcbFilter} onChange={event => setPcbFilter(event.target.value)} className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"><option value="">All issued PCB models</option>{bareModelOptions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="text-[11px] font-bold text-slate-700">Assembly / SMD model<select value={assemblyFilter} onChange={event => setAssemblyFilter(event.target.value)} className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"><option value="">All issued Assembly / SMD models</option>{assemblyModelOptions.map(model => <option key={'FINISH:' + model.id} value={'FINISH:' + model.id}>Finish: {model.name}</option>)}{smdModelOptions.map(model => <option key={'SMD:' + model.id} value={'SMD:' + model.id}>SMD: {model.name}</option>)}</select></label>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
      <span>{filteredVouchers.length} voucher(s) loaded of {historyTotal} matching</span>
      {(dateFilter || pcbFilter || assemblyFilter || fixedMovement || partyScopeId) && <button type="button" data-theme-inline-link="true" onClick={() => { setSearchText(''); setDateFilter(''); setPcbFilter(''); setAssemblyFilter(''); setPartyScopeId(parties.length === 1 ? parties[0].id : ''); setFixedMovement(null); setSelectedVoucherId(''); }} className="font-bold text-indigo-700 underline">Clear filters</button>}
    </div>
    {!filteredVouchers.length ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No voucher entries match these filters.</p> : <div data-scroll-container="true" className="max-h-[56vh] overflow-auto rounded-xl border border-slate-200">
      <table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[650px] text-left text-sm">
        <thead className="sticky top-0 bg-slate-50"><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2.5 px-2.5">Date</th><th className="py-2.5 px-2.5">Voucher</th><th className="py-2.5 px-2.5">Party</th><th className="py-2.5 px-2.5">Movement</th><th className="py-2.5 px-2.5 text-right">PCB qty</th><th className="py-2.5 px-2.5 text-right">SMD qty</th></tr></thead>
        <tbody>{filteredVouchers.map(group => {
          const quantities = voucherQuantities(group.lines);
          const hasIssue = group.lines.some(tx => tx.type === 'BARE_ISSUE' || tx.type === 'SMD_ISSUE');
          const expanded = selectedVoucherId === group.voucherId;
          return <React.Fragment key={group.voucherId}>
            <tr className="border-b">
              <td className="py-2 px-2.5 whitespace-nowrap">{formatLedgerDate(group.date)}</td>
              <td className="py-2 px-2.5"><button type="button" data-theme-inline-link="true" onClick={() => setSelectedVoucherId(expanded ? '' : group.voucherId)} className="font-semibold text-indigo-700 underline underline-offset-2">{group.voucherNo}</button></td>
              <td className="py-2 px-2.5">{partyNames.get(group.partyId) || 'Party'}</td>
              <td className="py-2 px-2.5">{hasIssue ? 'Issue' : 'Return / usage'}</td>
              <td className="py-2 px-2.5 text-right">{quantities.pcb.toLocaleString('en-IN')}</td>
              <td className="py-2 px-2.5 text-right">{quantities.smd.toLocaleString('en-IN')}</td>
            </tr>
            {expanded && (
              <tr className="border-b bg-slate-50/90" data-pcb-voucher-expanded="true">
                <td colSpan={6} className="p-2.5 sm:p-3">
                  <div data-theme-surface-level="3" className="rounded-xl border border-slate-200/90 p-2.5 sm:p-3 space-y-2.5">
                    <div data-scroll-container="true" className="overflow-x-auto rounded-lg border border-slate-200/90">
                      <table className="pcb-ledger-table pcb-voucher-detail-table w-full min-w-[540px] text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b text-[11px] uppercase tracking-wide">
                            <th className="py-2 px-2.5 whitespace-nowrap">Type</th>
                            <th className="py-2 px-2.5">Model / Item</th>
                            <th className="py-2 px-2.5 text-right whitespace-nowrap">Qty</th>
                            <th className="py-2 px-2.5">Auto Bare PCB Used</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70">
                          {group.lines.map(tx => (
                            <tr key={tx.id}>
                              <td className="py-2 px-2.5 font-semibold whitespace-nowrap">{movementText(tx.type)}</td>
                              <td className="py-2 px-2.5 font-medium">{renderModelName(tx)}</td>
                              <td className="py-2 px-2.5 text-right font-black whitespace-nowrap">{Number(tx.quantity).toLocaleString('en-IN')} pcs</td>
                              <td className="py-2 px-2.5">
                                {tx.type === 'FINISHED_RETURN'
                                  ? `${bareNames.get(tx.bareItemId) || tx.bareItemId} (${Number(tx.quantity).toLocaleString('en-IN')} pcs)`
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-slate-200/80 pt-2 text-xs font-bold">
                      <span>Total PCB: {quantities.pcb.toLocaleString('en-IN')} pcs</span>
                      <span>Total SMD: {quantities.smd.toLocaleString('en-IN')} pcs</span>
                    </div>
                    {group.notes && <p className="border-t border-slate-200/80 pt-2 text-xs opacity-85">Notes: {group.notes}</p>}
                    <p className="border-t border-slate-200/80 pt-2 text-[11px] opacity-75">Created by {group.lines[0]?.createdByName || '—'} · {group.lines[0]?.createdAt ? new Date(group.lines[0].createdAt).toLocaleString('en-IN') : formatLedgerDate(group.date)}</p>
                  </div>
                </td>
              </tr>
            )}
          </React.Fragment>;
        })}</tbody>
      </table>
    </div>}
  </div>;

  const renderStatistics = () => {
    const rows: { id: string; name: string; issued: number; used: number; returned: number; pending: number }[] =
      activeView === 'BARE_STATS' || activeView === 'BARE_PENDING' ? bareStats
        : activeView === 'SMD_STATS' || activeView === 'SMD_PENDING' ? smdStats
          : assemblyStats.map(row => ({ id: row.id, name: row.name, issued: 0, used: 0, returned: row.returned, pending: 0 }));
    if (selectedModel) {
      return <div className="space-y-3">
        <button type="button" data-theme-inline-link="true" onClick={() => setSelectedModel(null)} className="rounded-lg border px-3 py-1.5 text-xs font-bold text-indigo-700">← Back to model list</button>
        <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs font-bold uppercase text-slate-500">{selectedModel.kind === 'BARE' ? 'Bare PCB model' : selectedModel.kind === 'SMD' ? 'SMD model' : 'Assembly / Finish PCB model'}</div><h3 className="mt-1 break-words text-base font-black text-slate-900">{selectedModel.name}</h3>
          {selectedModel.kind === 'BARE' && <p className="mt-1 text-xs text-slate-600">Issued {bareStats.find(row => row.id === selectedModel.id)?.issued.toLocaleString('en-IN') || '0'} · Used in accepted Finish PCB {bareStats.find(row => row.id === selectedModel.id)?.used.toLocaleString('en-IN') || '0'} · Returned {bareStats.find(row => row.id === selectedModel.id)?.returned.toLocaleString('en-IN') || '0'} · Pending {bareStats.find(row => row.id === selectedModel.id)?.pending.toLocaleString('en-IN') || '0'} pcs</p>}
          {selectedModel.kind === 'SMD' && <p className="mt-1 text-xs text-slate-600">Issued {smdStats.find(row => row.id === selectedModel.id)?.issued.toLocaleString('en-IN') || '0'} · Used in accepted Finish PCB {smdStats.find(row => row.id === selectedModel.id)?.used.toLocaleString('en-IN') || '0'} · Returned {smdStats.find(row => row.id === selectedModel.id)?.returned.toLocaleString('en-IN') || '0'} · Pending {smdStats.find(row => row.id === selectedModel.id)?.pending.toLocaleString('en-IN') || '0'} pcs</p>}
          {selectedModel.kind === 'ASSEMBLY' && <p className="mt-1 text-xs text-slate-600">Accepted returns: {assemblyStats.find(row => row.id === selectedModel.id)?.returned.toLocaleString('en-IN') || '0'} pcs</p>}
        </div>
        {!statementRows.length ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No statement entries are recorded for this model.</p> : <div data-scroll-container="true" className="max-h-[52vh] overflow-auto rounded-xl border border-slate-200"><table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[640px] text-left text-sm">
          <thead className="sticky top-0 bg-slate-50"><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2.5 px-2.5">Date</th><th className="py-2.5 px-2.5">Voucher</th><th className="py-2.5 px-2.5">Party</th><th className="py-2.5 px-2.5">Movement</th>{selectedModel.kind === 'ASSEMBLY' ? <><th className="py-2.5 px-2.5 text-right">Received</th><th className="py-2.5 px-2.5 text-right">Cumulative received</th></> : <><th className="py-2.5 px-2.5 text-right">Issued</th><th className="py-2.5 px-2.5 text-right">Used</th><th className="py-2.5 px-2.5 text-right">Returned</th><th className="py-2.5 px-2.5 text-right">Pending balance</th></>}</tr></thead>
          <tbody>{statementRows.map(({ tx, issued, used, returned, balance, movement }) => <tr key={tx.id} className="border-b last:border-0"><td className="py-2 px-2.5 whitespace-nowrap">{formatLedgerDate(tx.date)}</td><td className="py-2 px-2.5">{tx.voucherNo}</td><td className="py-2 px-2.5">{partyNames.get(tx.partyId) || 'Party'}</td><td className="py-2 px-2.5">{movement}</td>{selectedModel.kind === 'ASSEMBLY' ? <><td className="py-2 px-2.5 text-right">{returned.toLocaleString('en-IN')}</td><td className="py-2 px-2.5 text-right font-bold">{balance.toLocaleString('en-IN')}</td></> : <><td className="py-2 px-2.5 text-right">{issued ? issued.toLocaleString('en-IN') : '—'}</td><td className="py-2 px-2.5 text-right">{used ? used.toLocaleString('en-IN') : '—'}</td><td className="py-2 px-2.5 text-right">{returned ? returned.toLocaleString('en-IN') : '—'}</td><td className="py-2 px-2.5 text-right font-bold">{balance.toLocaleString('en-IN')}</td></>}</tr>)}</tbody>
        </table></div>}
      </div>;
    }

    return !rows.length ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No model movement entries are recorded yet.</p> : <div data-scroll-container="true" className="max-h-[58vh] overflow-auto rounded-xl border border-slate-200"><table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[620px] text-left text-sm">
      <thead className="sticky top-0 bg-slate-50"><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2.5 px-2.5">Model</th>{activeView === 'ASSEMBLY_STATS' ? <th className="py-2.5 px-2.5 text-right">Accepted returns</th> : <><th className="py-2.5 px-2.5 text-right">Issued</th><th className="py-2.5 px-2.5 text-right">Used</th><th className="py-2.5 px-2.5 text-right">Returned</th><th className="py-2.5 px-2.5 text-right">Pending</th></>}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.id} className="border-b last:border-0"><td className="py-2 px-2.5"><button type="button" data-theme-inline-link="true" onClick={() => setSelectedModel({ kind: activeView === 'BARE_STATS' || activeView === 'BARE_PENDING' ? 'BARE' : activeView === 'SMD_STATS' || activeView === 'SMD_PENDING' ? 'SMD' : 'ASSEMBLY', id: row.id, name: row.name })} className="font-semibold text-indigo-700 underline underline-offset-2">{row.name}</button></td>{activeView === 'ASSEMBLY_STATS' ? <td className="py-2 px-2.5 text-right">{row.returned.toLocaleString('en-IN')}</td> : <><td className="py-2 px-2.5 text-right">{row.issued.toLocaleString('en-IN')}</td><td className="py-2 px-2.5 text-right">{row.used.toLocaleString('en-IN')}</td><td className="py-2 px-2.5 text-right">{row.returned.toLocaleString('en-IN')}</td><td className="py-2 px-2.5 text-right font-black">{row.pending.toLocaleString('en-IN')} pcs</td></>}</tr>)}</tbody>
    </table></div>;
  };

  return <div className="space-y-4">
    {showSummaryCards && <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <button type="button" onClick={() => showIssueView('BARE_ISSUED')} data-pcb-summary-card="true" className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm sm:p-4"><span className="text-xs font-bold uppercase text-slate-500">Bare PCB issued</span><span className="mt-1 block text-xl font-black text-blue-800 sm:text-2xl">{bareIssuedTotal.toLocaleString('en-IN')} pcs</span><span className="mt-1 block text-xs text-slate-500">Tap for issue history</span></button>
      <button type="button" onClick={() => showStatsView('BARE_PENDING')} data-pcb-summary-card="true" className="min-w-0 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left shadow-sm sm:p-4"><span className="text-xs font-bold uppercase text-amber-800">Bare PCB pending</span><span className="mt-1 block text-xl font-black text-amber-900 sm:text-2xl">{barePendingTotal.toLocaleString('en-IN')} pcs</span><span className="mt-1 block text-xs text-amber-800">View Statistics</span></button>
      <button type="button" onClick={() => showIssueView('SMD_ISSUED')} data-pcb-summary-card="true" className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm sm:p-4"><span className="text-xs font-bold uppercase text-slate-500">SMD / Assembly issued</span><span className="mt-1 block text-xl font-black text-blue-800 sm:text-2xl">{smdIssuedTotal.toLocaleString('en-IN')} pcs</span><span className="mt-1 block text-xs text-slate-500">Tap for issue history</span></button>
      <button type="button" onClick={() => showStatsView('SMD_PENDING')} data-pcb-summary-card="true" className="min-w-0 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left shadow-sm sm:p-4"><span className="text-xs font-bold uppercase text-amber-800">SMD / Assembly pending</span><span className="mt-1 block text-xl font-black text-amber-900 sm:text-2xl">{smdPendingTotal.toLocaleString('en-IN')} pcs</span><span className="mt-1 block text-xs text-amber-800">View Statistics</span></button>
    </section>}

    {showRecentHistory && <section className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-black">PCB & SMD movement history</h2><p className="text-sm text-slate-500">Latest five vouchers. Select a voucher number to open its full history details.</p></div><button type="button" onClick={() => openAll()} className="shrink-0 rounded-lg bg-indigo-700 px-3 py-2 text-sm font-bold text-white">View All</button></div>
      {!movementVouchers.length ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No PCB or SMD movement records are available yet.</p> : <div data-scroll-container="true" className="overflow-x-auto rounded-xl border border-slate-200"><table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[420px] sm:min-w-[560px] text-left text-sm">
        <thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2.5 px-3">Date</th><th className="py-2.5 px-3">Voucher</th><th className="py-2.5 px-3">Party</th><th className="py-2.5 px-3 text-right">PCB qty</th><th className="py-2.5 px-3 text-right">SMD qty</th></tr></thead>
        <tbody>{movementVouchers.slice(0, 5).map(group => { const quantities = voucherQuantities(group.lines); return <tr key={group.voucherId} className="border-b last:border-0"><td className="py-2 px-3 whitespace-nowrap">{formatLedgerDate(group.date)}</td><td className="py-2 px-3"><button type="button" data-theme-inline-link="true" onClick={() => openAll(null, group.voucherId)} className="font-semibold text-indigo-700 underline underline-offset-2">{group.voucherNo}</button></td><td className="py-2 px-3">{partyNames.get(group.partyId) || 'Party'}</td><td className="py-2 px-3 text-right">{quantities.pcb.toLocaleString('en-IN')}</td><td className="py-2 px-3 text-right">{quantities.smd.toLocaleString('en-IN')}</td></tr>; })}</tbody>
      </table></div>}
    </section>}

    {!showSummaryCards && showStatisticsTriggers && <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex flex-wrap gap-2">
        <button type="button" data-pcb-stat-trigger="true" onClick={() => openAll()} className="rounded-lg border px-3 py-2 text-xs font-bold text-indigo-700">View all movement</button>
        <button type="button" data-pcb-stat-trigger="true" onClick={() => showStatsView('BARE_STATS')} className="rounded-lg border px-3 py-2 text-xs font-bold text-indigo-700">View PCB Statistics</button>
        <button type="button" data-pcb-stat-trigger="true" onClick={() => showStatsView('SMD_STATS')} className="rounded-lg border px-3 py-2 text-xs font-bold text-indigo-700">View SMD Statistics</button>
        <button type="button" data-pcb-stat-trigger="true" onClick={() => showStatsView('ASSEMBLY_STATS')} className="rounded-lg border px-3 py-2 text-xs font-bold text-indigo-700">View Assembly Statistics</button>
      </div>
    </section>}

    {activeView && <div data-theme-overlay="true" className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-2.5 sm:p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeView(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="pcb-ledger-modal-title" data-theme-surface-level="2" className="my-auto flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white p-0 shadow-2xl">
        <div data-theme-navigation data-pcb-ledger-modal-header="true" className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
          <h2 id="pcb-ledger-modal-title" className="min-w-0 truncate text-base sm:text-lg font-black">{selectedModel ? selectedModel.name : modalTitle}</h2>
          <button type="button" data-theme-button="close" onClick={closeView} aria-label="Close history" title="Close" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3">
          <p className="text-xs sm:text-sm text-slate-500">
            {selectedModel
              ? 'Complete model-wise voucher statement with running balance.'
              : activeView === 'ALL'
              ? 'Filter voucher history by date, month, PCB model, and Assembly model.'
              : activeView.endsWith('ISSUED')
              ? 'Most recent five issue vouchers; open View All for the complete filtered ledger.'
              : activeView === 'ASSEMBLY_STATS'
              ? 'Accepted Assembly / Finish PCB quantities by model.'
              : 'Model-wise issued, used, returned, and pending quantities.'}
          </p>
          {activeView === 'ALL' ? renderFullHistory() :
            selectedModel !== null || activeView === 'BARE_STATS' || activeView === 'SMD_STATS' || activeView === 'ASSEMBLY_STATS' || activeView === 'BARE_PENDING' || activeView === 'SMD_PENDING' ? renderStatistics() :
            activeView === 'BARE_ISSUED' || activeView === 'SMD_ISSUED' ? <div className="space-y-3"><div className="flex justify-end"><button type="button" data-theme-button="primary" onClick={() => openAll(activeView === 'BARE_ISSUED' ? 'BARE_ISSUE' : 'SMD_ISSUE')} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white cursor-pointer">View All vouchers</button></div>{renderIssueVoucherRows(activeView)}</div> : null}
          {historyHasMore && <div className="mt-3 flex justify-center"><button type="button" data-theme-button="primary" onClick={onLoadMore} disabled={loadingMore} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50 cursor-pointer">{loadingMore ? 'Loading…' : 'Load next 50 records'}</button></div>}
        </div>
      </section>
    </div>}
  </div>;
};
