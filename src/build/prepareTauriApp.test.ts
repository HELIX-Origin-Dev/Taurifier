import {
  normalizeAppName,
  parseAdguardRules,
  rustRawStringLiteral,
  slugifyBinaryName,
} from './prepareTauriApp';

describe('normalizeAppName', () => {
  test('it is stable', () => {
    // Non-determinism / unstability would cause using a different appName
    // at each app regen, thus a different appData folder, which would cause
    // losing user state, including login state through cookies.
    const normalizedTrello = normalizeAppName('Trello', 'https://trello.com');
    expect(normalizedTrello).toBe('trello-app-679e8e');
  });
});

describe('slugifyBinaryName', () => {
  test('slugifies display names', () => {
    expect(slugifyBinaryName('YouTube')).toBe('youtube');
    expect(slugifyBinaryName('My Cool App!')).toBe('my-cool-app');
    expect(slugifyBinaryName('123 App')).toBe('app-123-app');
    expect(slugifyBinaryName('!!!')).toBe('app');
  });
});

describe('parseAdguardRules', () => {
  const rules = [
    '! comment',
    '##.ad-banner',
    'example.com##.site-ad',
    'other.com##.foreign-ad',
    'example.com#@#.keep-me',
    '||ads.example.net^',
    '@@||good.example.net^',
    'example.com##+js(hide)',
  ].join('\n');

  test('cosmetic rules become hide CSS, domain-scoped to target host', () => {
    const { css } = parseAdguardRules([rules], 'https://example.com/page');
    expect(css).toContain('.ad-banner{display:none!important}');
    expect(css).toContain('.site-ad{display:none!important}');
    expect(css).not.toContain('.foreign-ad');
    expect(css).not.toContain('.keep-me');
  });

  test('network rules pass through untouched', () => {
    const { networkRules } = parseAdguardRules([rules], 'https://example.com');
    expect(networkRules).toEqual([
      '||ads.example.net^',
      '@@||good.example.net^',
    ]);
  });
});

describe('rustRawStringLiteral', () => {
  test('wraps plain content', () => {
    expect(rustRawStringLiteral('hello')).toBe('r#"hello"#');
  });

  test('adds hashes when content contains a quote-hash sequence', () => {
    const content = 'a "# b';
    const literal = rustRawStringLiteral(content);
    expect(literal.startsWith('r##"')).toBe(true);
    expect(literal.endsWith('"##')).toBe(true);
    expect(literal).toContain(content);
  });
});
