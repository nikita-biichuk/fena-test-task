// SWC compiler settings shared by the production build (backend.mjs) and the Vitest
// configs of the backend workspaces. One object, so the compile that ships and the compile
// that the tests prove cannot drift apart (decorator metadata is what Nest injects by).
import swc from 'unplugin-swc';

export const swcJsc = {
  target: 'es2023',
  keepClassNames: true,
  parser: { syntax: 'typescript', decorators: true },
  transform: { legacyDecorator: true, decoratorMetadata: true, useDefineForClassFields: false },
};

// The Vitest plugin the backend workspaces share: SWC with the same settings, as ES modules.
export const swcVitePlugin = () => swc.vite({ module: { type: 'es6' }, jsc: swcJsc });
