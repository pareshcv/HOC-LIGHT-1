import { ComprehensiveCompatibilityLogic, ProductCompatibilityRule } from '../types';

/**
 * Utility functions for 5-Tier Product Compatibility & Logic Engine
 * Tier 1: Model Number -> CCT
 * Tier 2: Model Number -> Driver
 * Tier 3: Wattage -> CCT
 * Tier 4: CCT -> Driver
 * Tier 5: Wattage -> Driver
 */

/**
 * Calculates allowed CCTs based on Model Number and selected Wattage.
 */
export function getCompatibleCcts(
  baseCcts: string[],
  modelNumber?: string,
  selectedWattage?: string,
  comprehensiveLogic?: ComprehensiveCompatibilityLogic,
  legacyRules: ProductCompatibilityRule[] = []
): string[] {
  if (!baseCcts || baseCcts.length === 0) return [];
  let filtered = [...baseCcts];

  if (!comprehensiveLogic) return filtered;

  let isModelRuleApplied = false;
  let isWattRuleApplied = false;

  // 1. Tier 1: Model -> CCT Rule
  if (modelNumber && comprehensiveLogic.modelCctRules && comprehensiveLogic.modelCctRules.length > 0) {
    const cleanModel = modelNumber.trim().toLowerCase();
    const modelRule = comprehensiveLogic.modelCctRules.find(r => 
      r.isActive !== false && 
      r.modelNumber?.trim().toLowerCase() === cleanModel
    );
    if (modelRule) {
      isModelRuleApplied = true;
      const allowed = modelRule.allowedCcts || [];
      if (allowed.length === 0) {
        // Explicit rule setting 0 allowed options -> block dropdown
        return [];
      }
      filtered = filtered.filter(c => 
        allowed.some(a => 
          c.toLowerCase().trim() === a.toLowerCase().trim() ||
          c.toLowerCase().includes(a.toLowerCase().split(' ')[0]) || 
          a.toLowerCase().includes(c.toLowerCase().split(' ')[0])
        )
      );
    }
  }

  // 2. Tier 3: Wattage -> CCT Rule
  if (selectedWattage) {
    const cleanWatt = selectedWattage.replace(/[^0-9]/g, '');

    const wattRule = comprehensiveLogic.wattageCctRules?.find(r => 
      r.isActive !== false && 
      (r.wattage.replace(/[^0-9]/g, '') === cleanWatt || r.wattage.toLowerCase().trim() === selectedWattage.toLowerCase().trim())
    );

    const legacyWattRule = legacyRules.find(r => r.wattage.replace(/[^0-9]/g, '') === cleanWatt);

    if (wattRule) {
      isWattRuleApplied = true;
      const allowed = wattRule.allowedCcts || [];
      if (allowed.length === 0) {
        return [];
      }
      filtered = filtered.filter(c => 
        allowed.some(a => 
          c.toLowerCase().trim() === a.toLowerCase().trim() ||
          c.toLowerCase().includes(a.toLowerCase().split(' ')[0]) || 
          a.toLowerCase().includes(c.toLowerCase().split(' ')[0])
        )
      );
    } else if (legacyWattRule) {
      isWattRuleApplied = true;
      const allowed = legacyWattRule.allowedCCTs || [];
      if (allowed.length === 0) {
        return [];
      }
      filtered = filtered.filter(c => 
        allowed.some(a => 
          c.toLowerCase().trim() === a.toLowerCase().trim() ||
          c.toLowerCase().includes(a.toLowerCase().split(' ')[0]) || 
          a.toLowerCase().includes(c.toLowerCase().split(' ')[0])
        )
      );
    }
  }

  // If a rule was matched and applied, and filtered result has 0 options, return [] to block/disable dropdown
  if ((isModelRuleApplied || isWattRuleApplied) && filtered.length === 0) {
    return [];
  }

  return filtered;
}

/**
 * Calculates allowed Drivers by intersecting every applicable Model, CCT, and Wattage rule.
 */
export function getCompatibleDrivers(
  baseDrivers: string[],
  modelNumber?: string,
  selectedCct?: string,
  comprehensiveLogic?: ComprehensiveCompatibilityLogic,
  selectedVoltage?: string,
  selectedWattage?: string
): string[] {
  if (!baseDrivers || baseDrivers.length === 0) return [];
  let filtered = [...baseDrivers];

  if (!comprehensiveLogic) return filtered;

  let isModelDriverRuleApplied = false;
  let isCctDriverRuleApplied = false;
  let isWattageDriverRuleApplied = false;

  // 1. Tier 2: Model -> Driver Rule
  if (modelNumber && comprehensiveLogic.modelDriverRules && comprehensiveLogic.modelDriverRules.length > 0) {
    const cleanModel = modelNumber.trim().toLowerCase();
    const modelDriverRule = comprehensiveLogic.modelDriverRules.find(r => 
      r.isActive !== false && 
      r.modelNumber?.trim().toLowerCase() === cleanModel
    );
    if (modelDriverRule) {
      isModelDriverRuleApplied = true;
      const allowed = modelDriverRule.allowedDrivers || [];
      if (allowed.length === 0) {
        return [];
      }
      filtered = filtered.filter(d => 
        allowed.some(a => 
          d.toLowerCase().trim() === a.toLowerCase().trim() ||
          d.toLowerCase().includes(a.toLowerCase().split(' ')[0]) || 
          a.toLowerCase().includes(d.toLowerCase().split(' ')[0])
        )
      );
    }
  }

  // 2. Tier 4: CCT -> Driver Rule
  if (selectedCct && comprehensiveLogic.cctDriverRules && comprehensiveLogic.cctDriverRules.length > 0) {
    const cleanCct = selectedCct.toLowerCase().trim();
    const cctDriverRule = comprehensiveLogic.cctDriverRules.find(r => 
      r.isActive !== false && 
      (r.cct.toLowerCase().trim() === cleanCct || cleanCct.includes(r.cct.toLowerCase().trim()))
    );

    if (cctDriverRule) {
      isCctDriverRuleApplied = true;
      const allowed = cctDriverRule.allowedDrivers || [];
      if (allowed.length === 0) {
        return [];
      }
      filtered = filtered.filter(d => 
        allowed.some(a => 
          d.toLowerCase().trim() === a.toLowerCase().trim() ||
          d.toLowerCase().includes(a.toLowerCase().split(' ')[0]) || 
          a.toLowerCase().includes(d.toLowerCase().split(' ')[0])
        )
      );
    }
  }

  // 3. Tier 5: Wattage -> Driver Rule. Only standardized wattage options are
  // accepted so the rule selector and product selector share one vocabulary.
  if (selectedWattage && comprehensiveLogic.wattageDriverRules?.length) {
    const normalizeWattage = (value: string) => value.trim().toUpperCase().replace(/\s+/g, '');
    const cleanWattage = normalizeWattage(selectedWattage);
    const wattageRule = comprehensiveLogic.wattageDriverRules.find(rule =>
      rule.isActive !== false && normalizeWattage(rule.wattage || '') === cleanWattage
    );

    if (wattageRule) {
      isWattageDriverRuleApplied = true;
      const allowed = wattageRule.allowedDrivers || [];
      if (allowed.length === 0) return [];
      filtered = filtered.filter(driver =>
        allowed.some(value =>
          driver.toLowerCase().trim() === value.toLowerCase().trim() ||
          driver.toLowerCase().includes(value.toLowerCase().split(' ')[0]) ||
          value.toLowerCase().includes(driver.toLowerCase().split(' ')[0])
        )
      );
    }
  }

  if ((isModelDriverRuleApplied || isCctDriverRuleApplied || isWattageDriverRuleApplied) && filtered.length === 0) {
    return [];
  }

  return filtered;
}

/**
 * Ensures the currently selected value is still valid; if not, returns the first valid allowed option.
 */
export function getValidSelectionOrFirst(
  currentSelection: string,
  allowedOptions: string[]
): string {
  if (!allowedOptions || allowedOptions.length === 0) return '';
  if (!currentSelection) return allowedOptions[0];

  const cleanCurrent = currentSelection.toLowerCase().trim();
  const isValid = allowedOptions.some(a => 
    a.toLowerCase().trim() === cleanCurrent ||
    a.toLowerCase().includes(cleanCurrent.split(' ')[0]) ||
    cleanCurrent.includes(a.toLowerCase().split(' ')[0])
  );

  return isValid ? currentSelection : allowedOptions[0];
}
