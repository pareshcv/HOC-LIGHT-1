import assert from 'node:assert/strict';
import { getCompatibleDrivers } from '../src/utils/compatibilityEngineUtils';
import { UNIVERSAL_WATTAGES } from '../src/constants/universalSpecs';
import type { ComprehensiveCompatibilityLogic } from '../src/types';

const baseDrivers = ['HPF', 'LPF', 'Philips'];
const makeLogic = (wattageDriverRules: ComprehensiveCompatibilityLogic['wattageDriverRules']): ComprehensiveCompatibilityLogic => ({
  modelCctRules: [],
  modelDriverRules: [{ id: 'model-101', modelNumber: '101', allowedDrivers: ['HPF', 'LPF'] }],
  wattageCctRules: [],
  cctDriverRules: [{ id: 'cct-3k', cct: '3K', allowedDrivers: ['HPF', 'Philips'] }],
  wattageDriverRules
});

assert.deepEqual(UNIVERSAL_WATTAGES, ['1W','2W','3W','4W','6W','7W','8W','10W','12W','15W','18W','20W','22W','24W','30W','36W','40W','50W']);
assert.deepEqual(
  getCompatibleDrivers(baseDrivers, '101', '3K', makeLogic([{ id: '12w', wattage: '12W', allowedDrivers: ['HPF'] }]), undefined, '12 W'),
  ['HPF'],
  'Model, CCT, and normalized wattage rules should intersect'
);
assert.deepEqual(
  getCompatibleDrivers(baseDrivers, undefined, undefined, makeLogic([{ id: '18w', wattage: '18W', allowedDrivers: ['LPF'] }]), undefined, '12W'),
  baseDrivers,
  'A different wattage should not match'
);
assert.deepEqual(
  getCompatibleDrivers(baseDrivers, undefined, undefined, makeLogic([{ id: 'inactive', wattage: '12W', allowedDrivers: ['LPF'], isActive: false }]), undefined, '12W'),
  baseDrivers,
  'Inactive wattage rules should be ignored'
);
assert.deepEqual(
  getCompatibleDrivers(baseDrivers, undefined, undefined, makeLogic([{ id: 'empty', wattage: '12W', allowedDrivers: [] }]), undefined, '12W'),
  [],
  'An active rule with no allowed drivers should block all drivers'
);
assert.deepEqual(
  getCompatibleDrivers(baseDrivers, undefined, undefined, makeLogic([{ id: '12w', wattage: '12W', allowedDrivers: ['LPF'] }]), '12V', '12W'),
  ['LPF'],
  'The fifth rule is driven by wattage even if product voltage is set'
);

console.log('Compatibility engine tests passed.');
