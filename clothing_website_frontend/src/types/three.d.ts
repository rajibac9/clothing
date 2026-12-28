// three ships JS only; treat it as untyped (jsconfig maxNodeModuleJsDepth 0
// keeps tsc out of its build). @types/three was not adopted: it pulls
// physics and tween runtimes in as dependencies (research/deps/three.md).
// Imported only under src/scenes/ (gallery, studio).
declare module "three";
declare module "three/examples/jsm/environments/RoomEnvironment.js";
