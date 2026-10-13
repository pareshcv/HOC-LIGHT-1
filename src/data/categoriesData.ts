import { Category } from '../types';

export const initialCategories: Category[] = [
  { id: 'cat-panels', name: 'LED Panels', slug: 'led-panels', description: 'Slim & surface architectural LED ceiling panels with die-cast aluminium housing.', displayOrder: 1, iconName: 'LayoutGrid' },
  { id: 'cat-downlights', name: 'Downlights', slug: 'downlights', description: 'Deep and low deep architectural recessed downlights with high lumens.', displayOrder: 2, iconName: 'CircleDot' },
  { id: 'cat-surface', name: 'Surface Lights', slug: 'surface-lights', description: 'Eco, premium and striker surface mounted fixtures.', displayOrder: 3, iconName: 'Layers' },
  { id: 'cat-cob', name: 'COB Lights', slug: 'cob-lights', description: 'High performance COB architectural spots with multiple reflector finishes.', displayOrder: 4, iconName: 'Focus' },
  { id: 'cat-laser', name: 'Laser Lights', slug: 'laser-lights', description: 'Precision linear and multi-cell dark-light architectural laser fittings.', displayOrder: 5, iconName: 'Grid' },
  { id: 'cat-cylinder', name: 'Cylinder Lights', slug: 'cylinder-lights', description: 'Surface mounted architectural cylinders, IP-65 outdoor and high-watt options.', displayOrder: 6, iconName: 'Cylinder' },
  { id: 'cat-track', name: 'Track Lights', slug: 'track-lights', description: 'Adjustable lens track spotlights for retail and gallery spaces.', displayOrder: 7, iconName: 'Sliders' },
  { id: 'cat-drivers', name: 'COB Drivers', slug: 'cob-drivers', description: 'Flicker-free isolated, non-isolated and multi-phase LED power drivers.', displayOrder: 8, iconName: 'Cpu' },
  { id: 'cat-smart-drivers', name: 'Smart Drivers', slug: 'smart-drivers', description: 'Bluetooth & RF enabled tunable white and dimmable smart drivers with app control.', displayOrder: 9, iconName: 'Radio' },
  { id: 'cat-strips', name: 'LED Strip Lights', slug: 'led-strip-lights', description: 'Premium copper PCB flexible LED strips in 12V and 24V.', displayOrder: 10, iconName: 'Activity' },
  { id: 'cat-power-supplies', name: 'Power Supplies', slug: 'power-supplies', description: 'Slim industrial SMPS power supplies with OVP and short circuit protection.', displayOrder: 11, iconName: 'Zap' }
];
