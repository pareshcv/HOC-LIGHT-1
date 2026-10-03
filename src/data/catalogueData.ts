import { Product } from '../types';
import { productsChunk1 } from './productsChunk1';
import { productsChunk2 } from './productsChunk2';
import { productsChunk3 } from './productsChunk3';

export const initialProducts: Product[] = [
  ...productsChunk1,
  ...productsChunk2,
  ...productsChunk3,
];

export { initialCategories } from './categoriesData';
export { initialSettings } from './defaultSettings';
