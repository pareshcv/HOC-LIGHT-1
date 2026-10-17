import assert from 'node:assert/strict';
import { getLightingSceneNumber, isSixteenByNine, LIGHTING_SCENES } from '../src/utils/lightingSimulator';
import { hasEightValidSimulatorScenes, validateSceneImageDataUrl } from '../server/lightingSimulatorUtils';

const expected = [
  [true, true, true], [false, false, false], [true, false, false], [false, true, false],
  [false, false, true], [true, true, false], [true, false, true], [false, true, true],
] as const;

assert.equal(LIGHTING_SCENES.length, 8, 'exactly eight scenes are configured');
for (const [index, [track, cob, strip]] of expected.entries()) {
  const sceneNumber = index + 1;
  assert.equal(getLightingSceneNumber(track, cob, strip), sceneNumber, `button combination maps to scene ${sceneNumber}`);
  const mapping = LIGHTING_SCENES.find(scene => scene.sceneNumber === sceneNumber);
  assert.deepEqual([mapping?.trackOn, mapping?.cobOn, mapping?.stripOn], [track, cob, strip]);
}
assert.equal(new Set(expected.map(bits => bits.join(','))).size, 8, 'each combination is independent');

const pngHeader = (width: number, height: number) => {
  const bytes = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return `data:image/png;base64,${bytes.toString('base64')}`;
};

const accepted = validateSceneImageDataUrl(pngHeader(1920, 1080));
assert.equal(accepted.mime, 'image/png');
assert.equal(accepted.width, 1920);
assert.equal(accepted.height, 1080);
assert.equal(validateSceneImageDataUrl(pngHeader(320, 180)).width, 320, 'small 16:9 images have no minimum pixel barrier');
assert.equal(validateSceneImageDataUrl(pngHeader(7680, 4320)).width, 7680, '8K 16:9 images have no maximum pixel barrier');
assert.equal(validateSceneImageDataUrl(pngHeader(2752, 1536)).width, 2752, 'camera dimensions within 1% ratio tolerance are accepted');
assert.equal(isSixteenByNine(440, 240), false, 'clearly non-16:9 images remain rejected');
const validDbScenes = LIGHTING_SCENES.map(scene => ({
  scene_number: scene.sceneNumber,
  track_on: Number(scene.trackOn),
  cob_on: Number(scene.cobOn),
  strip_on: Number(scene.stripOn),
  image_url: `/uploads/scene-${scene.sceneNumber}.png`,
  image_mime: 'image/png',
  image_width: 320,
  image_height: 180,
}));
assert.equal(hasEightValidSimulatorScenes(validDbScenes), true, 'homepage visibility accepts complete scenes at low 16:9 resolutions');
assert.equal(hasEightValidSimulatorScenes(validDbScenes.map((scene, index) => index === 0 ? { ...scene, image_width: 7680, image_height: 4320 } : scene)), true, 'homepage visibility accepts 8K scenes');
assert.equal(hasEightValidSimulatorScenes(validDbScenes.map((scene, index) => index === 0 ? { ...scene, image_width: 440, image_height: 240 } : scene)), false, 'homepage visibility rejects scenes with an incorrect ratio');
assert.throws(() => validateSceneImageDataUrl(pngHeader(2400, 1792)), /16:9/);
assert.throws(() => validateSceneImageDataUrl(pngHeader(640, 360).replace('image/png', 'image/jpeg')), /format/);
assert.throws(() => validateSceneImageDataUrl('data:image/gif;base64,AAAA'), /Only JPG/);

console.log('HOC Lighting Simulator mapping and upload validation tests passed.');
