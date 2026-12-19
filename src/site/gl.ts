/**
 * The site's three.js code, in one lazy chunk: the Parts Cabinet's 3D cabinet
 * and the take-apart model viewer (Parts' Info, Projects' hero). Both apps load
 * it with `import('@site/gl')` the first time they draw in 3D, so three.js
 * (~150 KB gzip) comes once, with whichever opens first, and stays out of the
 * initial load. One entry keeps it a site chunk for the budget report
 * (src/os/scripts/size.mjs), which flags site code without failing the build.
 */
export { createCabinet } from './apps/parts/cabinet'
export { createViewer } from './models/viewer'
