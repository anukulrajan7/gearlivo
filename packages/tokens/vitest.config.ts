import { defineConfig, mergeConfig } from 'vitest/config';
import { baseConfig } from '@gearlivo/config/vitest';

export default mergeConfig(baseConfig, defineConfig({}));
