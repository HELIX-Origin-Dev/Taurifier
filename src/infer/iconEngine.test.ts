import {
  decodeIcoBmpFrame,
  largestIcoPng,
  matchDefinition,
} from './iconEngine';

function pngHeader(w: number, h: number): Buffer {
  const buf = Buffer.alloc(32);
  buf[0] = 0x89;
  buf[1] = 0x50;
  buf[2] = 0x4e;
  buf[3] = 0x47;
  buf.writeUInt32BE(w, 16);
  buf.writeUInt32BE(h, 20);
  return buf;
}

function ico(frames: Buffer[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  let offset = 6 + frames.length * 16;
  const dirs: Buffer[] = [];
  for (const f of frames) {
    const entry = Buffer.alloc(16);
    entry.writeUInt32LE(f.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += f.length;
    dirs.push(entry);
  }
  return Buffer.concat([header, ...dirs, ...frames]);
}

describe('largestIcoPng', () => {
  test('returns the largest PNG frame', () => {
    const small = pngHeader(16, 16);
    const large = pngHeader(256, 256);
    const out = largestIcoPng(ico([small, large]));
    expect(out).not.toBeNull();
    expect(out?.readUInt32BE(16)).toBe(256);
  });

  test('returns null for non-ICO data', () => {
    expect(largestIcoPng(Buffer.from('not an icon'))).toBeNull();
  });
});

describe('decodeIcoBmpFrame', () => {
  test('decodes a 2x2 32bpp DIB frame (bottom-up BGRA + AND mask)', () => {
    const frame = Buffer.alloc(40 + 2 * 2 * 4 + 2 * 4);
    frame.writeInt32LE(40, 0); // biSize (unused by decoder, realism)
    frame.writeInt32LE(2, 12); // width
    frame.writeInt32LE(4, 16); // height doubled (XOR+AND)
    frame.writeUInt16LE(1, 20); // planes
    frame.writeUInt16LE(32, 22); // bpp
    // XOR rows bottom-up: bottom row = red,green; top row = blue,white(alpha 0)
    const xor = 40;
    frame.set([0, 0, 255, 255, 0, 255, 0, 255], xor); // bottom: red, green (BGRA)
    frame.set([255, 0, 0, 255, 255, 255, 255, 0], xor + 8); // top: blue, white
    const decoded = decodeIcoBmpFrame(frame);
    expect(decoded).not.toBeNull();
    expect(decoded?.width).toBe(2);
    expect(decoded?.height).toBe(2);
    // Top-left should be blue in RGBA.
    expect([...(decoded?.rgba.subarray(0, 4) ?? [])]).toEqual([0, 0, 255, 255]);
    // Bottom-left should be red in RGBA.
    expect([...(decoded?.rgba.subarray(8, 12) ?? [])]).toEqual([
      255, 0, 0, 255,
    ]);
  });
});

describe('matchDefinition', () => {
  const defs = [
    {
      slug: 'lewdzone',
      domains: ['lewdzone.com'],
      paths: ['/branding/lewdzone/android-chrome-512x512.png'],
    },
    { slug: 'nhentai', domains: ['nhentai.net'], paths: ['/favicon.png'] },
  ];

  test('matches by domain suffix', () => {
    const hit = matchDefinition(
      defs,
      'https://www.lewdzone.com/games',
      'www.lewdzone.com',
    );
    expect(hit?.slug).toBe('lewdzone');
  });

  test('matches by slug substring', () => {
    const hit = matchDefinition(
      defs,
      'https://nhentai.net/g/123',
      'nhentai.net',
    );
    expect(hit?.slug).toBe('nhentai');
  });

  test('returns undefined when nothing matches', () => {
    expect(
      matchDefinition(defs, 'https://example.com', 'example.com'),
    ).toBeUndefined();
  });
});
