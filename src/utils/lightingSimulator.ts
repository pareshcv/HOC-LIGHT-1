export interface LightingSceneDefinition {
  sceneNumber: number;
  trackOn: boolean;
  cobOn: boolean;
  stripOn: boolean;
}

export interface LightingSimulatorScene extends LightingSceneDefinition {
  imageUrl: string;
  imageMime?: string;
  imageWidth?: number;
  imageHeight?: number;
}

export interface LightingSimulatorRecord {
  id: string;
  name: string;
  description: string;
  buttonNames: { track: string; cob: string; strip: string };
  clickSound: boolean;
  isPublished: boolean;
  isArchived: boolean;
  displayOrder: number;
  createdAt?: string | Date;
  updatedAt?: string | Date;
  scenes: LightingSimulatorScene[];
}

export const LIGHTING_SCENES: readonly LightingSceneDefinition[] = [
  { sceneNumber: 1, trackOn: true, cobOn: true, stripOn: true },
  { sceneNumber: 2, trackOn: false, cobOn: false, stripOn: false },
  { sceneNumber: 3, trackOn: true, cobOn: false, stripOn: false },
  { sceneNumber: 4, trackOn: false, cobOn: true, stripOn: false },
  { sceneNumber: 5, trackOn: false, cobOn: false, stripOn: true },
  { sceneNumber: 6, trackOn: true, cobOn: true, stripOn: false },
  { sceneNumber: 7, trackOn: true, cobOn: false, stripOn: true },
  { sceneNumber: 8, trackOn: false, cobOn: true, stripOn: true },
] as const;

export function getLightingSceneNumber(trackOn: boolean, cobOn: boolean, stripOn: boolean): number {
  const scene = LIGHTING_SCENES.find(item =>
    item.trackOn === trackOn && item.cobOn === cobOn && item.stripOn === stripOn
  );
  if (!scene) throw new Error('The light combination does not map to a scene.');
  return scene.sceneNumber;
}

/** Accept camera/export pixel rounding up to 1% while requiring a landscape 16:9 image. */
export function isSixteenByNine(width: number, height: number): boolean {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return false;
  const targetRatio = 16 / 9;
  return Math.abs(width / height - targetRatio) / targetRatio <= 0.01;
}

export function isCompleteLightingSimulator(simulator: Pick<LightingSimulatorRecord, 'scenes'>): boolean {
  if (!Array.isArray(simulator.scenes) || simulator.scenes.length !== 8) return false;
  return LIGHTING_SCENES.every(definition => {
    const scene = simulator.scenes.find(item => item.sceneNumber === definition.sceneNumber);
    return Boolean(
      scene && scene.trackOn === definition.trackOn && scene.cobOn === definition.cobOn &&
      scene.stripOn === definition.stripOn && scene.imageUrl && scene.imageMime &&
      scene.imageWidth && scene.imageHeight && isSixteenByNine(scene.imageWidth, scene.imageHeight)
    );
  });
}

