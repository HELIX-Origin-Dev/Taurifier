import * as path from 'path';

import { npmCliCandidates, targetTriple } from './buildTaurifierApp';

describe('targetTriple', () => {
  test('desktop platforms', () => {
    expect(targetTriple('win32', 'x64')).toBe('x86_64-pc-windows-msvc');
    expect(targetTriple('win32', 'arm64')).toBe('aarch64-pc-windows-msvc');
    expect(targetTriple('darwin', 'arm64')).toBe('aarch64-apple-darwin');
    expect(targetTriple('darwin', 'x64')).toBe('x86_64-apple-darwin');
    expect(targetTriple('linux', 'arm64')).toBe('aarch64-unknown-linux-gnu');
    expect(targetTriple('linux', 'x64')).toBe('x86_64-unknown-linux-gnu');
  });

  test('android targets', () => {
    expect(targetTriple('android', 'arm64')).toBe('aarch64-linux-android');
    expect(targetTriple('android', 'universal')).toBe('aarch64-linux-android');
    expect(targetTriple('android', 'x64')).toBe('x86_64-linux-android');
    expect(targetTriple('android', 'armv7l')).toBe('armv7-linux-androideabi');
    expect(targetTriple('android', 'ia32')).toBe('i686-linux-android');
  });

  test('ios targets', () => {
    expect(targetTriple('ios', 'arm64')).toBe('aarch64-apple-ios');
    expect(targetTriple('ios', 'universal')).toBe('aarch64-apple-ios');
    expect(targetTriple('ios', 'x64')).toBe('x86_64-apple-ios');
  });

  test('ios rejects unsupported arch', () => {
    expect(() => targetTriple('ios', 'ia32')).toThrow(/Unsupported arch/);
  });

  test('unknown platform throws', () => {
    expect(() => targetTriple('plan9', 'x64')).toThrow(/Unsupported platform/);
  });
});

describe('npmCliCandidates', () => {
  test('windows layout: node_modules beside node.exe', () => {
    const execDir = path.join('C:', 'Program Files', 'nodejs');
    expect(npmCliCandidates(execDir, true)).toEqual([
      path.join(execDir, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    ]);
  });

  test('posix layout: npm under <prefix>/lib/node_modules, not <prefix>/bin', () => {
    const execDir = path.join(
      '/',
      'opt',
      'hostedtoolcache',
      'node',
      '26.15.0',
      'x64',
      'bin',
    );
    const candidates = npmCliCandidates(execDir, false);
    expect(candidates[0]).toBe(
      path.join(
        '/',
        'opt',
        'hostedtoolcache',
        'node',
        '26.15.0',
        'x64',
        'lib',
        'node_modules',
        'npm',
        'bin',
        'npm-cli.js',
      ),
    );
    expect(candidates).toHaveLength(2);
  });
});
