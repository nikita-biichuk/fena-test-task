import type { JscConfig } from '@swc/core';
import type swc from 'unplugin-swc';

export const swcJsc: JscConfig;

export function swcVitePlugin(): ReturnType<typeof swc.vite>;
