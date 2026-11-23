import { useEffect, useState } from 'react';
import { ORDER_SUPPLY_TYPES } from './universalOrderItemUtils';

let cachedSupplyTypes: string[] | null = null;
let request: Promise<string[]> | null = null;

export async function refreshOrderSupplyTypes(): Promise<string[]> {
  if (!request) {
    request = fetch('/api/crm/order-item-suggestion-types')
      .then(async response => {
        if (!response.ok) throw new Error('Could not load supply types.');
        const data = await response.json();
        if (!Array.isArray(data.supplyTypes)) throw new Error('Invalid supply type response.');
        return data.supplyTypes.map((value: unknown) => String(value).trim()).filter(Boolean);
      })
      .then(values => {
        cachedSupplyTypes = values.length ? values : [...ORDER_SUPPLY_TYPES];
        return cachedSupplyTypes;
      })
      .catch(() => {
        cachedSupplyTypes = [...ORDER_SUPPLY_TYPES];
        return cachedSupplyTypes;
      })
      .finally(() => { request = null; });
  }
  return request;
}

export function useOrderSupplyTypes(): string[] {
  const [supplyTypes, setSupplyTypes] = useState<string[]>(() => cachedSupplyTypes || [...ORDER_SUPPLY_TYPES]);
  useEffect(() => {
    let active = true;
    refreshOrderSupplyTypes().then(values => { if (active) setSupplyTypes(values); });
    return () => { active = false; };
  }, []);
  return supplyTypes;
}
