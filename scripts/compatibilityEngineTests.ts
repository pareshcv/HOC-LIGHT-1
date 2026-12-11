import assert from 'node:assert/strict';
import { getCompatibleDrivers } from '../src/utils/compatibilityEngineUtils';
import type { ComprehensiveCompatibilityLogic } from '../src/types';

const baseDrivers = ['HPF', 'LPF', 'Philips'];
const makeLogic = (voltageDriverRules: ComprehensiveCompatibilityLogic['voltageDriverRules']): ComprehensiveCompatibilityLogic => ({
  modelCctRules: [],
  modelDriverRules: [{ id: 'model-101', modelNumber: '101', allowedDrivers: ['HPF', 'LPF'] }],
  wattageCctRules: [],
  cctDriverRules: [{ id: 'cct-3k', cct: '3K', allowedDrivers: ['HPF', 'Philips'] }],
  voltageDriverRules
});

assert.deepEqual(
  getCompatibleDrivers(baseDrivers, '101', '3K', makeLogic([
    { id: '12v', voltage: '12V', allowedDrivers: ['HPF'] }
  ]), '12 V'),
  ['HPF'],
  'Model, CCT, and normalized voltage rules should intersect'
);

assert.deepEqual(
  getCompatibleDrivers(baseDrivers, '101', '3K', makeLogic([
    { id: '120v', voltage: '120V', allowedDrivers: ['LPF'] }
  ]), '12V'),
  ['HPF'],
  'Voltage matching must be exact and must not match a different numeric voltage'
);

assert.deepEqual(
  getCompatibleDrivers(baseDrivers, undefined, undefined, makeLogic([
    { id: 'inactive', voltage: '12V', allowedDrivers: ['LPF'], isActive: false }
  ]), '12V'),
  baseDrivers,
  'Inactive voltage rules should be ignored'
);

assert.deepEqual(
  getCompatibleDrivers(baseDrivers, undefined, undefined, makeLogic([
    { id: 'empty', voltage: '12V', allowedDrivers: [] }
  ]), '12V'),
  [],
  'An active voltage rule with no allowed drivers should block all drivers'
);

assert.deepEqual(
  getCompatibleDrivers(baseDrivers, undefined, undefined, makeLogic([
    { id: '24v', voltage: '24V', allowedDrivers: ['LPF'] }
  ]), '12V'),
  baseDrivers,
  'A rule for another voltage should not change the available drivers'
);

console.log('Compatibility engine tests passed.');
