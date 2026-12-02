import assert from 'node:assert/strict';
import {
  isFactoryCompletedQueueOrder,
  isFactoryNewQueueOrder,
  isFactoryRunningQueueOrder,
  normalizeOrderStage
} from '../src/utils/orderQueuePredicates';

const orderLineCounts = [2, 5, 10];
for (const itemCount of orderLineCounts) {
  const orders = [
    { id: 'legacy-new', division: 'PRODUCTION_LINE', factoryStage: 'new_order', orderStatus: 'pending', items: Array(itemCount).fill({}) },
    { id: 'legacy-running', division: 'PRODUCTION_LINE', factoryStage: 'in_production', orderStatus: 'in_progress', items: Array(itemCount).fill({}) },
    { id: 'current-running', factoryDivision: 'RAW_MATERIAL', factoryStage: 'MATERIAL_ISSUED', orderStatus: 'IN_PROGRESS', items: Array(itemCount).fill({}) },
    { id: 'finished', division: 'PRODUCTION_LINE', factoryStage: 'completed', orderStatus: 'completed', items: Array(itemCount).fill({}) },
    { id: 'finished-uppercase-stage', division: 'PRODUCTION_LINE', factoryStage: 'COMPLETED', orderStatus: 'pending', items: Array(itemCount).fill({}) },
    { id: 'legacy-whitespace-division', division: ' ', factoryStage: 'in_production', orderStatus: 'in_progress', items: Array(itemCount).fill({}) },
    { id: 'unassigned', factoryStage: 'new_order', orderStatus: 'pending', items: Array(itemCount).fill({}) }
  ];

  const countedNew = orders.filter(order =>
    (!(order.factoryDivision || order.division) || normalizeOrderStage(order.factoryStage) === 'new_order')
  );
  const listedNew = orders.filter(isFactoryNewQueueOrder);
  assert.deepEqual(listedNew.map(order => order.id), countedNew.map(order => order.id),
    `new queue count/list membership matches for ${itemCount}-line orders`);

  const countedRunning = orders.filter(order =>
    Boolean(order.factoryDivision || order.division) &&
    normalizeOrderStage(order.factoryStage) !== 'completed' &&
    normalizeOrderStage(order.orderStatus || order.status) !== 'completed' &&
    normalizeOrderStage(order.orderStatus || order.status) !== 'cancelled'
  );
  const listedRunning = orders.filter(isFactoryRunningQueueOrder);
  assert.deepEqual(listedRunning.map(order => order.id), countedRunning.map(order => order.id),
    `running queue count/list membership matches for ${itemCount}-line orders`);

  const countedCompleted = orders.filter(order =>
    normalizeOrderStage(order.factoryStage) === 'completed' ||
    normalizeOrderStage(order.orderStatus || order.status) === 'completed'
  );
  const listedCompleted = orders.filter(isFactoryCompletedQueueOrder);
  assert.deepEqual(listedCompleted.map(order => order.id), countedCompleted.map(order => order.id),
    `completed queue count/list membership matches for ${itemCount}-line orders`);
}
console.log('Factory queue predicate checks passed for 2, 5 and 10 item orders.');
