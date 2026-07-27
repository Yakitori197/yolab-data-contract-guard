/**
 * GitHub JavaScript Action bundle entry point (esbuild -> dist/index.cjs).
 * Thin: delegate to the testable `runAction`.
 */
import { runAction } from './run.js';

void runAction();
