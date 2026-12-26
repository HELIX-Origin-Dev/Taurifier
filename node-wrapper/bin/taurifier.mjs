#!/usr/bin/env node
import { runTaurifier } from '../src/index.mjs';

try {
  const result = runTaurifier(process.argv.slice(2));
  process.exit(result.status ?? 1);
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
}
