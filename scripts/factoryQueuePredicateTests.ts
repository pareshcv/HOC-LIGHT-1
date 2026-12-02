import assert from 'node:assert/strict';
import {
  isFactoryCompletedQueueOrder,
  isFactoryNewQueueOrder,
  isFactoryRunningQueueOrder
} from '../src/utils/orderQueuePredicates';

const orderLineCounts = [2, 5, 10];
for (const itemCount of orderLineCounts) {
  const orders = [
    { id: 'legacy-new', division: 'PRODUCTION_LINE', factoryStage: 'new_order', orderStatus: 'pending', items: Array(itemCount).fill({}) },
    { id: 'legacy-running', division: 'PRODUCTION_LINE', factoryStage: 'in_production', orderStatus: 'in_progress', items: Array(itemCount).fill({}) },
    { id: 'current-running', factoryDivision: 'RAW_MATERIAL', factoryStage: 'MATERIAL_ISSUED', orderStatus: 'IN_PROGRESS', items: Array(itemCount).fill({}) },
    { id: 'finished', division: 'PRODUCTION_LINE', factoryStage: 'completed', orderStatus: 'completed', items: Array(itemCount).fill({}) },
    { id: 'unassigned', factoryStage: 'new_order', orderStatus: 'pending', items: Array(itemCount).fill({}) }
  ];

  const countedNew = orders.filter(order =>
    (!(order.factoryDivision || order.division) || String(order.factoryStage || '').trim().toLowerCase() === 'new_order')
  );
  const listedNew = orders.filter(isFactoryNewQueueOrder);
  assert.deepEqual(listedNew.map(order => order.id), countedNew.map(order => order.id),
    `new queue count/list membership matches for ${itemCount}-line orders`);

  const countedRunning = orders.filter(order =>
    Boolean(order.factoryDivision || order.division) &&
    String(order.factoryStage || '').trim().toLowerCase() !== 'completed' &&
    String(order.orderStatus || order.status || '').trim().toLowerCase() !== 'completed' &&
    String(order.orderStatus || order.status || '').trim().toLowerCase() !== 'cancelled'
  );
  const listedRunning = orders.filter(isFactoryRunningQueueOrder);
  assert.deepEqual(listedRunning.map(order => order.id), countedRunning.map(order => order.id),
    `running queue count/list membership matches for ${itemCount}-line orders`);

  const listedCompleted = orders.filter(isFactoryCompletedQueueOrder);
  assert.deepEqual(listedCompleted.map(order => order.id), ['finished'],
    `completed queue handles normalized legacy fields for ${itemCount}-line orders`);
}
console.log('Factory queue predicate checks passed for 2, 5 and 10 item orders.');
