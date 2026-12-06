import assert from 'node:assert/strict';
import type { Product } from '../src/types';
import { mapProductToCatalogue } from '../src/utils/catalogueStudio';

const source = {
  id: 'catalogue-test',
  name: 'COB Downlight',
  modelNumber: 'DLC-12',
  categoryName: 'Downlights',
  mainImage: '/media/main.jpg',
  images: ['/media/detail-a.jpg', '/media/detail-b.jpg'],
  wattage: '12W',
  cct: '3000K / 4000K',
  availableCcts: ['3000K', '4000K'],
  specifications: [{ name: 'CRI', value: '≥ 90' }, { name: 'MRP', value: '₹999' }],
  features: ['High efficiency', 'Discount available: ₹100'],
  variantColumns: [{ key: 'watt', label: 'Wattage' }, { key: 'price', label: 'MRP' }],
  variants: [{ watt: '12W', price: '₹999', purchaseCost: '₹400' }],
  price: 999,
  mrp: 1200,
  cost: 400
} as unknown as Product;

const result = mapProductToCatalogue(source);
const serialized = JSON.stringify(result);
const shorthandCct = mapProductToCatalogue({ ...source, cct: '3K, 4K, 6K, 3in1', availableCcts: [] } as unknown as Product);
assert.deepEqual(shorthandCct.cctOptions, ['3000K', '4000K', '6000K']);
const mixedCct = mapProductToCatalogue({ ...source, availableCcts: ['3000K', 'D&T Eco', '6500K'] } as unknown as Product);
assert.deepEqual(mixedCct.cctOptions, ['3000K', '6500K']);
assert.deepEqual(result.specifications.map(row => row.name), ['CRI', 'Wattage', 'CCT (Light Colour)']);
assert.deepEqual(result.variantColumns.map(column => column.key), ['watt']);
assert.deepEqual(result.variants, [{ watt: '12W' }]);
assert.equal(result.additionalImages.length, 2);
assert.equal(serialized.includes('₹999'), false);
assert.equal(serialized.includes('₹400'), false);
assert.equal(serialized.toLowerCase().includes('"price"'), false);
assert.equal(serialized.toLowerCase().includes('"mrp"'), false);
console.log('Catalogue Studio mapping tests passed.');
