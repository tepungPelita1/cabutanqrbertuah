import { initUI } from './ui.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
initUI({ reducedMotion });
