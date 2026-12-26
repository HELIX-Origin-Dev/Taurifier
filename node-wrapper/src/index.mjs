/**
 * Thin Node wrapper around the native Taurifier 54.x Rust binary.
 * Zero heavy runtime dependencies: resolves the binary by env override,
 * bundled platform/arch binary path, or PATH, then invokes it directly.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function platformBinaryName() {
  return process.platform === 'win32' ? 'taurifier.exe' : 'taurifier';
}

export function resolveTaurifierBinary() {
  const override = process.env.TAURIFIER_BIN?.trim();
  if (override) {
    if (!fs.existsSync(override)) {
      throw new Error(`TAURIFIER_BIN does not exist: ${override}`);
    }
    return override;
  }

  const bundled = path.join(
    PACKAGE_ROOT,
    'bin',
    `${process.platform}-${process.arch}`,
    platformBinaryName(),
  );
  if (fs.existsSync(bundled)) {
    return bundled;
  }

  return platformBinaryName();
}

export function runTaurifier(args = [], options = {}) {
  const binary = resolveTaurifierBinary();
  const result = spawnSync(binary, args, {
    stdio: options.stdio ?? 'inherit',
    cwd: options.cwd,
    env: options.env ?? process.env,
    encoding: options.encoding,
    windowsHide: true,
  });
  if (result.error) {
    throw new Error(
      `Failed to invoke native Taurifier binary "${binary}": ${result.error.message}`,
    );
  }
  return result;
}
