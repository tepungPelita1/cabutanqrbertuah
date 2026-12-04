import { initUI } from './ui.js';
import { startScene } from './scene.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let stage = null;
try {
  stage = startScene(document.getElementById('stage3d'), { reducedMotion });
  if (stage) document.documentElement.classList.add('webgl');
} catch (e) {
  console.warn('WebGL tidak tersedia, guna latar SVG.', e);
}
initUI({ reducedMotion, onOverlay: open => stage?.focus(open) });
