// Types the values that `packages/server-core/test/helpers/global-setup.ts` provides to the tests.
import 'vitest';

declare module 'vitest' {
  export interface ProvidedContext {
    infra: { appEnv: { api: Record<string, string>; worker: Record<string, string> } };
  }
}
