import React, { useState, useEffect, useMemo } from 'react';
import { 
  ComprehensiveCompatibilityLogic, 
  ModelCctRule, 
  ModelDriverRule, 
  WattageCctRule, 
  CctDriverRule,
} from '../../types';
import { 
  UNIVERSAL_WATTAGES, 
  UNIVERSAL_CCTS, 
  UNIVERSAL_DRIVERS,
  UniversalWattage,
  UniversalCct,
  UniversalDriver
} from '../../constants/universalSpecs';
import { useCatalogue } from '../../context/CatalogueContext';
import { 
  Sliders, 
  Plus, 
  Trash2, 
  Edit3, 
  CheckCircle2, 
  AlertCircle, 
  Save, 
  X, 
  Zap, 
  Cpu, 
  Lightbulb,
  Info,
  RefreshCw,
  Layers,
  ArrowRight,
  Search,
  Check
} from 'lucide-react';

type LogicTab = 'model_cct' | 'model_driver' | 'wattage_cct' | 'cct_driver' | 'voltage_driver';

export const ProductCompatibilityLogicManager: React.FC = () => {
  const { products } = useCatalogue();
  const [activeTab, setActiveTab] = useState<LogicTab>('model_cct');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // 5-Tier Logic State
  const [logicData, setLogicData] = useState<ComprehensiveCompatibilityLogic>({
    modelCctRules: [],
    modelDriverRules: [],
    wattageCctRules: [],
    cctDriverRules: [],
    voltageDriverRules: []
  });

  // Form State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);

  // Deletion Modal State (zero window.confirm dependence)
  const [ruleToDelete, setRuleToDelete] = useState<{
    ruleId: string;
    fallbackKey?: string;
    label: string;
    tab: LogicTab;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Form Fields
  const [selectedModel, setSelectedModel] = useState('');
  const [customModelInput, setCustomModelInput] = useState('');
  const [selectedWattage, setSelectedWattage] = useState<UniversalWattage>('18W');
  const [selectedCct, setSelectedCct] = useState<UniversalCct>('3in1');
  const [selectedVoltage, setSelectedVoltage] = useState('');
  const [selectedAllowedCcts, setSelectedAllowedCcts] = useState<string[]>([]);
  const [selectedAllowedDrivers, setSelectedAllowedDrivers] = useState<string[]>([]);
  const [ruleNotes, setRuleNotes] = useState('');

  // Unique model numbers from existing catalogue
  const catalogueVoltages = useMemo(() => {
    const values = new Set<string>();
    products.forEach(product => {
      product.variants?.forEach(variant => variant.voltage?.split(/[\\/,;]+/).map(value => value.trim()).filter(Boolean).forEach(value => values.add(value)));
      product.specifications?.filter(spec => /voltage/i.test(spec.name.trim()))
        .forEach(spec => spec.value.split(/[\\/,;]+/).map(value => value.trim()).filter(Boolean).forEach(value => values.add(value)));
    });
    return Array.from(values).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [products]);

  const catalogueModelNumbers = useMemo(() => {
    const set = new Set<string>();
    products.forEach(p => {
      if (p.modelNumber?.trim()) set.add(p.modelNumber.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [products]);

  const loadLogicData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/products/compatibility-logic');
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = await res.json();
          setLogicData({
            modelCctRules: Array.isArray(data.modelCctRules) ? data.modelCctRules : [],
            modelDriverRules: Array.isArray(data.modelDriverRules) ? data.modelDriverRules : [],
            wattageCctRules: Array.isArray(data.wattageCctRules) ? data.wattageCctRules : [],
            cctDriverRules: Array.isArray(data.cctDriverRules) ? data.cctDriverRules : [],
            voltageDriverRules: Array.isArray(data.voltageDriverRules) ? data.voltageDriverRules : []
          });
        }
      }
    } catch (err) {
      console.warn('Could not load comprehensive compatibility logic:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogicData();
  }, []);

  const resetForm = () => {
    setIsFormOpen(false);
    setEditingRuleId(null);
    setSelectedModel(catalogueModelNumbers[0] || '');
    setCustomModelInput('');
    setSelectedWattage('18W');
    setSelectedCct('3in1');
    setSelectedVoltage(catalogueVoltages[0] || '');
    setSelectedAllowedCcts([]);
    setSelectedAllowedDrivers([]);
    setRuleNotes('');
    setErrorMessage('');
  };

  const handleStartAdd = () => {
    resetForm();
    setIsFormOpen(true);
    if (activeTab === 'model_cct') {
      setSelectedAllowedCcts(['3K', '4K', '6K']);
    } else if (activeTab === 'model_driver') {
      setSelectedAllowedDrivers(['HPF', 'LPF']);
    } else if (activeTab === 'wattage_cct') {
      setSelectedAllowedCcts(['3K', '4K', '6K']);
    } else if (activeTab === 'cct_driver' || activeTab === 'voltage_driver') {
      setSelectedAllowedDrivers(['HPF']);
    }
  };

  const handleStartEdit = (rule: any) => {
    resetForm();
    setEditingRuleId(rule.id);
    setRuleNotes(rule.notes || '');
    setIsFormOpen(true);

    if (activeTab === 'model_cct') {
      const m = rule.modelNumber || '';
      if (catalogueModelNumbers.includes(m)) {
        setSelectedModel(m);
      } else {
        setSelectedModel('__CUSTOM__');
        setCustomModelInput(m);
      }
      setSelectedAllowedCcts(rule.allowedCcts || []);
    } else if (activeTab === 'model_driver') {
      const m = rule.modelNumber || '';
      if (catalogueModelNumbers.includes(m)) {
        setSelectedModel(m);
      } else {
        setSelectedModel('__CUSTOM__');
        setCustomModelInput(m);
      }
      setSelectedAllowedDrivers(rule.allowedDrivers || []);
    } else if (activeTab === 'wattage_cct') {
      setSelectedWattage(rule.wattage || '18W');
      setSelectedAllowedCcts(rule.allowedCcts || []);
    } else if (activeTab === 'cct_driver') {
      setSelectedCct(rule.cct || '3in1');
      setSelectedAllowedDrivers(rule.allowedDrivers || []);
    } else if (activeTab === 'voltage_driver') {
      setSelectedVoltage(rule.voltage || '');
      setSelectedAllowedDrivers(rule.allowedDrivers || []);
    }
  };

  const toggleAllowedCct = (cct: string) => {
    setSelectedAllowedCcts(prev => 
      prev.includes(cct) ? prev.filter(c => c !== cct) : [...prev, cct]
    );
  };

  const toggleAllowedDriver = (drv: string) => {
    setSelectedAllowedDrivers(prev => 
      prev.includes(drv) ? prev.filter(d => d !== drv) : [...prev, drv]
    );
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    let effectiveModel = selectedModel === '__CUSTOM__' ? customModelInput.trim() : selectedModel.trim();
    if (!effectiveModel && (activeTab === 'model_cct' || activeTab === 'model_driver')) {
      effectiveModel = customModelInput.trim();
    }

    if (activeTab === 'voltage_driver' && !selectedVoltage.trim()) {
      setErrorMessage('Please enter a voltage value.');
      return;
    }

    if ((activeTab === 'model_cct' || activeTab === 'model_driver') && !effectiveModel) {
      setErrorMessage('Please specify or select a valid Model Number.');
      return;
    }

    setSubmitting(true);
    try {
      let payloadRule: any = {
        id: editingRuleId || undefined,
        notes: ruleNotes.trim() || undefined,
        isActive: true
      };

      if (activeTab === 'model_cct') {
        payloadRule.modelNumber = effectiveModel;
        payloadRule.allowedCcts = selectedAllowedCcts;
      } else if (activeTab === 'model_driver') {
        payloadRule.modelNumber = effectiveModel;
        payloadRule.allowedDrivers = selectedAllowedDrivers;
      } else if (activeTab === 'wattage_cct') {
        payloadRule.wattage = selectedWattage;
        payloadRule.allowedCcts = selectedAllowedCcts;
      } else if (activeTab === 'cct_driver') {
        payloadRule.cct = selectedCct;
        payloadRule.allowedDrivers = selectedAllowedDrivers;
      } else if (activeTab === 'voltage_driver') {
        payloadRule.voltage = selectedVoltage.trim();
        payloadRule.allowedDrivers = selectedAllowedDrivers;
      }

      const res = await fetch('/api/products/compatibility-logic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ruleType: activeTab,
          rule: payloadRule
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save compatibility rule.');
      }

      setToastMessage('Compatibility rule saved successfully!');
      setTimeout(() => setToastMessage(''), 3000);
      resetForm();
      loadLogicData();
    } catch (err: any) {
      setErrorMessage(err.message || 'Error saving rule.');
    } finally {
      setSubmitting(false);
    }
  };

  const requestDelete = (ruleId: string, fallbackKey: string | undefined, label: string, tab: LogicTab) => {
    setRuleToDelete({ ruleId, fallbackKey, label, tab });
  };

  const confirmAndExecuteDelete = async () => {
    if (!ruleToDelete) return;
    setIsDeleting(true);
    const { ruleId, fallbackKey, tab, label } = ruleToDelete;
    const targetId = ruleId || fallbackKey || '';

    // Optimistically update UI immediately for instantaneous user feedback
    if (tab === 'model_cct') {
      setLogicData(prev => ({
        ...prev,
        modelCctRules: prev.modelCctRules.filter(r => r.id !== ruleId && r.modelNumber !== fallbackKey)
      }));
    } else if (tab === 'model_driver') {
      setLogicData(prev => ({
        ...prev,
        modelDriverRules: prev.modelDriverRules.filter(r => r.id !== ruleId && r.modelNumber !== fallbackKey)
      }));
    } else if (tab === 'wattage_cct') {
      setLogicData(prev => ({
        ...prev,
        wattageCctRules: prev.wattageCctRules.filter(r => r.id !== ruleId && r.wattage !== fallbackKey)
      }));
    } else if (tab === 'cct_driver') {
      setLogicData(prev => ({
        ...prev,
        cctDriverRules: prev.cctDriverRules.filter(r => r.id !== ruleId && r.cct !== fallbackKey)
      }));
    } else if (tab === 'voltage_driver') {
      setLogicData(prev => ({
        ...prev,
        voltageDriverRules: prev.voltageDriverRules.filter(r => r.id !== ruleId && r.voltage !== fallbackKey)
      }));
    }

    try {
      let res;
      try {
        // Primary: Send DELETE request
        res = await fetch(`/api/products/compatibility-logic/${tab}/${encodeURIComponent(targetId)}`, {
          method: 'DELETE'
        });
      } catch (deleteErr) {
        console.warn('DELETE request method blocked by network or failed, falling back to POST:', deleteErr);
      }

      // Secondary Fallback: If DELETE was blocked by network or failed, send POST
      if (!res || !res.ok) {
        res = await fetch('/api/products/compatibility-logic/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ruleType: tab,
            id: ruleId,
            key: fallbackKey
          })
        });
      }

      const data = await res.json().catch(() => null);
      if (data && data.comprehensiveLogic) {
        setLogicData({
          modelCctRules: Array.isArray(data.comprehensiveLogic.modelCctRules) ? data.comprehensiveLogic.modelCctRules : [],
          modelDriverRules: Array.isArray(data.comprehensiveLogic.modelDriverRules) ? data.comprehensiveLogic.modelDriverRules : [],
          wattageCctRules: Array.isArray(data.comprehensiveLogic.wattageCctRules) ? data.comprehensiveLogic.wattageCctRules : [],
          cctDriverRules: Array.isArray(data.comprehensiveLogic.cctDriverRules) ? data.comprehensiveLogic.cctDriverRules : [],
          voltageDriverRules: Array.isArray(data.comprehensiveLogic.voltageDriverRules) ? data.comprehensiveLogic.voltageDriverRules : []
        });
      }

      setToastMessage(`Compatibility rule for ${label} deleted successfully!`);
      setTimeout(() => setToastMessage(''), 3500);
      setRuleToDelete(null);
      loadLogicData();
    } catch (err: any) {
      console.error('Failed to delete rule:', err);
      setErrorMessage(err.message || 'Error deleting rule.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteRule = (ruleId: string, fallbackKey?: string) => {
    requestDelete(ruleId, fallbackKey, fallbackKey || ruleId, activeTab);
  };

  // Filtered lists for current tab
  const filteredModelCct = useMemo(() => {
    return logicData.modelCctRules.filter(r => 
      !searchTerm || 
      r.modelNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.notes?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.allowedCcts.some(c => c.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [logicData.modelCctRules, searchTerm]);

  const filteredModelDriver = useMemo(() => {
    return logicData.modelDriverRules.filter(r => 
      !searchTerm || 
      r.modelNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.notes?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.allowedDrivers.some(d => d.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [logicData.modelDriverRules, searchTerm]);

  const filteredWattageCct = useMemo(() => {
    return logicData.wattageCctRules.filter(r => 
      !searchTerm || 
      r.wattage.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.notes?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.allowedCcts.some(c => c.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [logicData.wattageCctRules, searchTerm]);

  const filteredVoltageDriver = useMemo(() => {
    return logicData.voltageDriverRules.filter(rule =>
      !searchTerm || rule.voltage.toLowerCase().includes(searchTerm.toLowerCase()) ||
      rule.notes?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      rule.allowedDrivers.some(driver => driver.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [logicData.voltageDriverRules, searchTerm]);

  const filteredCctDriver = useMemo(() => {
    return logicData.cctDriverRules.filter(r => 
      !searchTerm || 
      r.cct.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.notes?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.allowedDrivers.some(d => d.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [logicData.cctDriverRules, searchTerm]);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl border border-emerald-500/50 flex items-center gap-2 text-xs font-bold animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Info */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-500/10 text-amber-600 rounded-xl">
            <Sliders className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              5-Tier Product Compatibility & Logic Engine
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Control fixture compatibility across Model Number, Wattage, Voltage, CCT colors, and Driver types.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleStartAdd}
          className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs flex items-center gap-2 transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>
            {activeTab === 'model_cct' && 'Add Model → CCT Rule'}
            {activeTab === 'model_driver' && 'Add Model → Driver Rule'}
            {activeTab === 'wattage_cct' && 'Add Wattage → CCT Rule'}
          {activeTab === 'cct_driver' && 'Add CCT → Driver Rule'}
            {activeTab === 'voltage_driver' && 'Add Voltage → Driver Rule'}
          </span>
        </button>
      </div>

      {/* 5 Tabs Bar */}
      <div data-theme-logic-tabs className="grid grid-cols-2 md:grid-cols-5 gap-2 p-1.5 bg-slate-100 rounded-2xl border border-slate-200">
        <button
          type="button"
          onClick={() => { setActiveTab('model_cct'); resetForm(); }}
          aria-pressed={activeTab === 'model_cct'} data-theme-logic-tab data-theme-selected={activeTab === 'model_cct' ? 'true' : 'false'}
          className={`px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${
            activeTab === 'model_cct'
              ? 'bg-slate-950 text-white font-extrabold shadow-sm'
              : 'bg-white hover:bg-slate-50 text-slate-700 font-bold border border-slate-200/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs">1. Model → CCT</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              activeTab === 'model_cct' ? 'bg-amber-400 text-slate-950' : 'bg-slate-100 text-slate-600'
            }`}>
              {logicData.modelCctRules.length}
            </span>
          </div>
          <p className={`text-[10px] mt-0.5 truncate ${activeTab === 'model_cct' ? 'text-slate-950' : 'text-slate-500'}`}>
            Fixture Board Limits
          </p>
        </button>

        <button
          type="button"
          onClick={() => { setActiveTab('model_driver'); resetForm(); }}
          aria-pressed={activeTab === 'model_driver'} data-theme-logic-tab data-theme-selected={activeTab === 'model_driver' ? 'true' : 'false'}
          className={`px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${
            activeTab === 'model_driver'
              ? 'bg-slate-950 text-white font-extrabold shadow-sm'
              : 'bg-white hover:bg-slate-50 text-slate-700 font-bold border border-slate-200/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs">2. Model → Driver</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              activeTab === 'model_driver' ? 'bg-amber-400 text-slate-950' : 'bg-slate-100 text-slate-600'
            }`}>
              {logicData.modelDriverRules.length}
            </span>
          </div>
          <p className={`text-[10px] mt-0.5 truncate ${activeTab === 'model_driver' ? 'text-slate-950' : 'text-slate-500'}`}>
            Chassis Size & Brand Fit
          </p>
        </button>

        <button
          type="button"
          onClick={() => { setActiveTab('wattage_cct'); resetForm(); }}
          aria-pressed={activeTab === 'wattage_cct'} data-theme-logic-tab data-theme-selected={activeTab === 'wattage_cct' ? 'true' : 'false'}
          className={`px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${
            activeTab === 'wattage_cct'
              ? 'bg-slate-950 text-white font-extrabold shadow-sm'
              : 'bg-white hover:bg-slate-50 text-slate-700 font-bold border border-slate-200/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs">3. Wattage → CCT</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              activeTab === 'wattage_cct' ? 'bg-amber-400 text-slate-950' : 'bg-slate-100 text-slate-600'
            }`}>
              {logicData.wattageCctRules.length}
            </span>
          </div>
          <p className={`text-[10px] mt-0.5 truncate ${activeTab === 'wattage_cct' ? 'text-slate-950' : 'text-slate-500'}`}>
            Wattage Color Limits
          </p>
        </button>

        <button
          type="button"
          onClick={() => { setActiveTab('cct_driver'); resetForm(); }}
          aria-pressed={activeTab === 'cct_driver'} data-theme-logic-tab data-theme-selected={activeTab === 'cct_driver' ? 'true' : 'false'}
          className={`px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${
            activeTab === 'cct_driver'
              ? 'bg-slate-950 text-white font-extrabold shadow-sm'
              : 'bg-white hover:bg-slate-50 text-slate-700 font-bold border border-slate-200/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs">4. CCT → Driver</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              activeTab === 'cct_driver' ? 'bg-amber-400 text-slate-950' : 'bg-slate-100 text-slate-600'
            }`}>
              {logicData.cctDriverRules.length}
            </span>
          </div>
          <p className={`text-[10px] mt-0.5 truncate ${activeTab === 'cct_driver' ? 'text-slate-950' : 'text-slate-500'}`}>
            Channel & Driver Pairing
          </p>
        </button>
        <button type="button" onClick={() => { setActiveTab('voltage_driver'); resetForm(); }} aria-pressed={activeTab === 'voltage_driver'} data-theme-logic-tab data-theme-selected={activeTab === 'voltage_driver' ? 'true' : 'false'} className={activeTab === "voltage_driver" ? "px-3 py-2.5 rounded-xl text-left bg-slate-950 text-white font-extrabold shadow-sm cursor-pointer" : "px-3 py-2.5 rounded-xl text-left bg-white hover:bg-slate-50 text-slate-700 font-bold border border-slate-200/60 cursor-pointer"}>
          <div className="flex items-center justify-between"><span className="text-xs">5. Voltage → Driver</span><span className={activeTab === "voltage_driver" ? "px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-400 text-slate-950" : "px-1.5 py-0.2 rounded-full text-[10px] font-black bg-slate-100 text-slate-600"}>{logicData.voltageDriverRules.length}</span></div>
          <p className={activeTab === "voltage_driver" ? "text-[10px] mt-0.5 truncate text-slate-300" : "text-[10px] mt-0.5 truncate text-slate-500"}>Driver limits by input voltage</p>
        </button>
      </div>

      {/* Description Info Banner for Current Tab */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2 text-xs text-amber-900">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          {activeTab === 'model_cct' && (
            <span>
              <strong>Model Number → CCT:</strong> Restrict which CCT colors are possible for specific fixture models (e.g. Model 101 cannot fit 3 in 1 or SMART TUNEABLE boards, even if high wattage).
            </span>
          )}
          {activeTab === 'model_driver' && (
            <span>
              <strong>Model Number → Driver:</strong> Restrict which drivers fit inside a model's housing (e.g. Model 105 has a compact body that cannot fit bulky Philips or EagleRise drivers).
            </span>
          )}
          {activeTab === 'wattage_cct' && (
            <span>
              <strong>Wattage → CCT:</strong> Control allowed CCT colors based on selected Wattage rating (e.g. 2W mini fixtures only support single colors like 3K and 4K).
            </span>
          )}
          {activeTab === 'cct_driver' && (
            <span>
              <strong>CCT → Driver:</strong> Enforce required driver pairing for specialized CCT types (e.g. 3 in 1 requires 3 In 1 DRIVER; SMART TUNEABLE requires SMART DRIVER).
            </span>
          )}
          {activeTab === 'voltage_driver' && <span><strong>Voltage → Driver:</strong> Restrict compatible drivers for each product input voltage.</span>}
        </div>
      </div>

      {/* Rule Creator / Editor Form Modal / Inline Card */}
      {isFormOpen && (
        <div className="bg-white p-5 sm:p-6 rounded-2xl border-2 border-amber-400 shadow-md space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500" />
              <span>
                {editingRuleId ? 'Edit Compatibility Rule' : 'Create New Compatibility Rule'}
              </span>
            </h3>
            <button
              type="button"
              onClick={resetForm}
              className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveRule} className="space-y-4">
            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* TAB 1 & 2: MODEL NUMBER SELECTOR */}
            {(activeTab === 'model_cct' || activeTab === 'model_driver') && (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Target Model Number
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:border-amber-500 focus:outline-hidden cursor-pointer"
                  >
                    <option value="">-- Select from Catalogue --</option>
                    {catalogueModelNumbers.map(m => (
                      <option key={m} value={m}>Model {m}</option>
                    ))}
                    <option value="__CUSTOM__">+ Custom Model Number...</option>
                  </select>

                  {selectedModel === '__CUSTOM__' && (
                    <input
                      type="text"
                      placeholder="Type custom model number (e.g. 101, 105, BL-30)..."
                      value={customModelInput}
                      onChange={(e) => setCustomModelInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-bold bg-white border border-amber-400 rounded-xl focus:outline-hidden"
                      autoFocus
                    />
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: WATTAGE SELECTOR */}
            {activeTab === 'wattage_cct' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Target Universal Wattage Rating
                </label>
                <select
                  value={selectedWattage}
                  onChange={(e) => setSelectedWattage(e.target.value as UniversalWattage)}
                  className="w-full sm:w-1/2 px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:border-amber-500 focus:outline-hidden cursor-pointer"
                >
                  {UNIVERSAL_WATTAGES.map(w => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
              </div>
            )}

            {/* TAB 4: CCT SELECTOR */}
            {activeTab === 'cct_driver' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Target Universal CCT Color
                </label>
                <select
                  value={selectedCct}
                  onChange={(e) => setSelectedCct(e.target.value as UniversalCct)}
                  className="w-full sm:w-1/2 px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:border-amber-500 focus:outline-hidden cursor-pointer"
                >
                  {UNIVERSAL_CCTS.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            )}

            {activeTab === 'voltage_driver' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">Target Voltage</label>
                <input type="text" list="catalogue-compatibility-voltages" value={selectedVoltage} onChange={event => setSelectedVoltage(event.target.value)} placeholder="e.g. 12V, 24V, 220V" className="w-full sm:w-1/2 px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:border-amber-500 focus:outline-hidden" required />
                <datalist id="catalogue-compatibility-voltages">{catalogueVoltages.map(voltage => <option key={voltage} value={voltage} />)}</datalist>
                <p className="text-[10px] text-slate-500">Values from product variants and voltage specifications are suggested.</p>
              </div>
            )}

            {/* ALLOWED CCTS CHECKBOXES (FOR TAB 1 & TAB 3) */}
            {(activeTab === 'model_cct' || activeTab === 'wattage_cct') && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">
                    Allowed CCT Color Options ({selectedAllowedCcts.length} selected)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedAllowedCcts([...UNIVERSAL_CCTS])}
                      className="text-[10px] text-amber-600 font-bold hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => setSelectedAllowedCcts([])}
                      className="text-[10px] text-slate-400 font-bold hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {UNIVERSAL_CCTS.map((cct) => {
                    const isSelected = selectedAllowedCcts.includes(cct);
                    return (
                      <button
                        key={cct}
                        type="button"
                        onClick={() => toggleAllowedCct(cct)}
                        className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-amber-50 border-amber-400 text-amber-950 shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <span>{cct}</span>
                        <div className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                          isSelected ? 'bg-amber-500 border-amber-500 text-slate-950' : 'border-slate-300 bg-white'
                        }`}>
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ALLOWED DRIVERS CHECKBOXES (FOR TAB 2 & TAB 4) */}
            {(activeTab === 'model_driver' || activeTab === 'cct_driver' || activeTab === 'voltage_driver') && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">
                    Allowed Driver Options ({selectedAllowedDrivers.length} selected)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedAllowedDrivers([...UNIVERSAL_DRIVERS])}
                      className="text-[10px] text-amber-600 font-bold hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => setSelectedAllowedDrivers([])}
                      className="text-[10px] text-slate-400 font-bold hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {UNIVERSAL_DRIVERS.map((drv) => {
                    const isSelected = selectedAllowedDrivers.includes(drv);
                    return (
                      <button
                        key={drv}
                        type="button"
                        onClick={() => toggleAllowedDriver(drv)}
                        className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-amber-50 border-amber-400 text-amber-950 shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <span className="truncate pr-1">{drv}</span>
                        <div className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-amber-500 border-amber-500 text-slate-950' : 'border-slate-300 bg-white'
                        }`}>
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </button>
                    );
                
  })}
                </div>
              </div>
            )}

            {/* Notes / Reason */}
            <div className="space-y-1 pt-1">
              <label className="block text-xs font-bold text-slate-700">
                Notes & Rationale (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Model 101 body cannot accommodate 3-in-1 PCB..."
                value={ruleNotes}
                onChange={(e) => setRuleNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:border-amber-500"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow-xs flex items-center gap-2 cursor-pointer transition-colors"
              >
                {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{editingRuleId ? 'Update Rule' : 'Save Rule'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rules Table Header / Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder={`Search ${activeTab.replace('_', ' ')} rules...`}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-amber-500"
          />
        </div>

        <span className="text-xs font-bold text-slate-500 shrink-0">
          {activeTab === 'model_cct' && `${filteredModelCct.length} Model CCT Rules`}
          {activeTab === 'model_driver' && `${filteredModelDriver.length} Model Driver Rules`}
          {activeTab === 'wattage_cct' && `${filteredWattageCct.length} Wattage CCT Rules`}
          {activeTab === 'voltage_driver' && filteredVoltageDriver.length + ' Voltage Driver Rules'}
          {activeTab === 'cct_driver' && `${filteredCctDriver.length} CCT Driver Rules`}
        </span>
      </div>

      {/* RULES LIST CONTAINER */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-500" />
            <p className="text-xs font-bold">Loading compatibility rules...</p>
          </div>
        ) : (
          <>
            {/* TAB 1: MODEL -> CCT */}
            {activeTab === 'model_cct' && (
              filteredModelCct.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-xs">
                  No Model → CCT rules defined yet. Click "Add Model → CCT Rule" to create one.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredModelCct.map((rule) => (
                    <div key={rule.id} className="p-4 hover:bg-slate-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-black">
                            Model {rule.modelNumber}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                          <span className="text-xs font-bold text-slate-600">Allowed CCTs:</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {rule.allowedCcts.map(c => (
                            <span key={c} className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[11px] font-bold">
                              {c}
                            </span>
                          ))}
                        </div>
                        {rule.notes && (
                          <p className="text-[11px] text-slate-500 italic">
                            Note: {rule.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(rule)}
                          className="p-2 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Rule"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(rule.id, rule.modelNumber, `Model ${rule.modelNumber}`, 'model_cct')}
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Delete Rule"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {/* TAB 2: MODEL -> DRIVER */}
            {activeTab === 'model_driver' && (
              filteredModelDriver.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-xs">
                  No Model → Driver rules defined yet. Click "Add Model → Driver Rule" to create one.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredModelDriver.map((rule) => (
                    <div key={rule.id} className="p-4 hover:bg-slate-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-black">
                            Model {rule.modelNumber}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                          <span className="text-xs font-bold text-slate-600">Allowed Drivers:</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {rule.allowedDrivers.map(d => (
                            <span key={d} className="px-2 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-md text-[11px] font-bold">
                              {d}
                            </span>
                          ))}
                        </div>
                        {rule.notes && (
                          <p className="text-[11px] text-slate-500 italic">
                            Note: {rule.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(rule)}
                          className="p-2 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Rule"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(rule.id, rule.modelNumber, `Model ${rule.modelNumber}`, 'model_driver')}
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Delete Rule"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {/* TAB 3: WATTAGE -> CCT */}
            {activeTab === 'wattage_cct' && (
              filteredWattageCct.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-xs">
                  No Wattage → CCT rules defined yet. Click "Add Wattage → CCT Rule" to create one.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredWattageCct.map((rule) => (
                    <div key={rule.id} className="p-4 hover:bg-slate-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg text-xs font-black">
                            {rule.wattage}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                          <span className="text-xs font-bold text-slate-600">Allowed CCTs:</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {rule.allowedCcts.map(c => (
                            <span key={c} className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[11px] font-bold">
                              {c}
                            </span>
                          ))}
                        </div>
                        {rule.notes && (
                          <p className="text-[11px] text-slate-500 italic">
                            Note: {rule.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(rule)}
                          className="p-2 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Rule"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(rule.id, rule.wattage, `Wattage ${rule.wattage}`, 'wattage_cct')}
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Delete Rule"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {/* TAB 4: CCT -> DRIVER */}
            {activeTab === 'cct_driver' && (
              filteredCctDriver.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-xs">
                  No CCT → Driver rules defined yet. Click "Add CCT → Driver Rule" to create one.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredCctDriver.map((rule) => (
                    <div key={rule.id} className="p-4 hover:bg-slate-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 bg-blue-100 text-blue-900 border border-blue-300 rounded-lg text-xs font-black">
                            {rule.cct}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                          <span className="text-xs font-bold text-slate-600">Required / Allowed Drivers:</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {rule.allowedDrivers.map(d => (
                            <span key={d} className="px-2 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-md text-[11px] font-bold">
                              {d}
                            </span>
                          ))}
                        </div>
                        {rule.notes && (
                          <p className="text-[11px] text-slate-500 italic">
                            Note: {rule.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(rule)}
                          className="p-2 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Rule"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(rule.id, rule.cct, `CCT ${rule.cct}`, 'cct_driver')}
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Delete Rule"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}
                    {activeTab === 'voltage_driver' && (
              filteredVoltageDriver.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-xs">No Voltage → Driver rules defined yet. Click "Add Voltage → Driver Rule" to create one.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredVoltageDriver.map(rule => (
                    <div key={rule.id} className="p-4 hover:bg-slate-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2"><span className="px-2.5 py-1 bg-cyan-100 text-cyan-900 border border-cyan-300 rounded-lg text-xs font-black">{rule.voltage}</span><ArrowRight className="w-3.5 h-3.5 text-slate-400" /><span className="text-xs font-bold text-slate-600">Allowed Drivers:</span></div>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">{rule.allowedDrivers.map(driver => <span key={driver} className="px-2 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-md text-[11px] font-bold">{driver}</span>)}</div>
                        {rule.notes && <p className="text-[11px] text-slate-500 italic">Note: {rule.notes}</p>}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button type="button" onClick={() => handleStartEdit(rule)} className="p-2 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer" title="Edit Rule"><Edit3 className="w-4 h-4" /></button>
                        <button type="button" onClick={() => requestDelete(rule.id, rule.voltage, 'Voltage ' + rule.voltage, 'voltage_driver')} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer" title="Delete Rule"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}
          </>
        )}
      </div>

      {/* In-App Confirmation Modal for Deleting Rules (Zero dependency on native window.confirm) */}
      {ruleToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4 border border-rose-100">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Delete Compatibility Rule?
            </h3>
            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              Are you sure you want to permanently delete the rule for <strong className="text-slate-900 font-bold">{ruleToDelete.label}</strong>? This action cannot be undone.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setRuleToDelete(null)}
                disabled={isDeleting}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmAndExecuteDelete}
                disabled={isDeleting}
                className="flex-1 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Rule</span>
          </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

