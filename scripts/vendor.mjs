// Copy Three.js and the fonts into web/vendor so the site needs no third-party CDN.
import { copyFileSync, mkdirSync } from "node:fs";
const out = "web/vendor";
mkdirSync(`${out}/fonts`, { recursive: true });
copyFileSync("node_modules/three/build/three.module.min.js", `${out}/three.module.min.js`);
const fonts = {
  "anton-400.woff2": "@fontsource/anton/files/anton-latin-400-normal.woff2",
  "alfa-slab-one-400.woff2": "@fontsource/alfa-slab-one/files/alfa-slab-one-latin-400-normal.woff2",
  "poppins-500.woff2": "@fontsource/poppins/files/poppins-latin-500-normal.woff2",
  "poppins-600.woff2": "@fontsource/poppins/files/poppins-latin-600-normal.woff2",
  "poppins-800.woff2": "@fontsource/poppins/files/poppins-latin-800-normal.woff2",
};
for (const [name, src] of Object.entries(fonts)) copyFileSync(`node_modules/${src}`, `${out}/fonts/${name}`);
console.log("vendored three.js + fonts into", out);
