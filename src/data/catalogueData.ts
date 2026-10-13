import { Product } from '../types';
import { productsChunk1 } from './productsChunk1';
import { productsChunk2 } from './productsChunk2';
import { productsChunk3 } from './productsChunk3';

export const initialProducts: Product[] = [
  ...productsChunk1,
  ...productsChunk2,
  ...productsChunk3,
].map(p => ({
  ...p,
  showShapeOption: true,
  shape: '',
  availableShapes: []
}));

export { initialCategories } from './categoriesData';
export { initialSettings } from './defaultSettings';
