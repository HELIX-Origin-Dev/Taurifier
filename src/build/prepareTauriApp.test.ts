import {
  normalizeAppName,
  rustRawStringLiteral,
  slugifyBinaryName,
} from './prepareTauriApp';

describe('normalizeAppName', () => {
  test('it is stable', () => {
    // Non-determinism / unstability would cause using a different appName
    // at each app regen, thus a different appData folder, which would cause
    // losing user state, including login state through cookies.
    const normalizedTrello = normalizeAppName('Trello', 'https://trello.com');
    expect(normalizedTrello).toBe('trello-nativefier-679e8e');
  });
});

describe('slugifyBinaryName', () => {
  test('slugifies display names', () => {
    expect(slugifyBinaryName('YouTube')).toBe('youtube');
    expect(slugifyBinaryName('My Cool App!')).toBe('my-cool-app');
    expect(slugifyBinaryName('123 App')).toBe('app-123-app');
    expect(slugifyBinaryName('!!!')).toBe('nativefier-app');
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
