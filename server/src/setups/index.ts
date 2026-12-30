// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { dental } from './dental.ts';
import { general } from './general.ts';
import { physiotherapy } from './physiotherapy.ts';
import type { SpecialtySetup } from './setup.ts';

/** Every specialty that ships with the app, by its key. */
export const SETUPS: Readonly<Record<string, SpecialtySetup>> = { general, dental, physiotherapy };

export { installSetup } from './setup.ts';
