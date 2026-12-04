// lint-as: packages/server-core/src/roots/extra.module.ts
// expect: boundaries/dependencies
import { createApp } from '../../../../apps/api/src/app';
export const used = createApp;
