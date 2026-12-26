//! Pure image-header decoding and anti-impostor domain checks matching
//! `src/infer/iconEngine.ts` and `Taurifier-Icons/scripts/verify-definitions.mjs`.

const MULTI_PART_SUFFIXES: &[&str] = &[
    "co.uk", "org.uk", "com.au", "net.au", "org.au", "co.jp", "or.jp", "com.br", "com.cn",
    "co.nz", "co.za", "com.mx", "co.kr",
];

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RgbaFrame {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

fn read_u16_le(bytes: &[u8], offset: usize) -> Option<u16> {
    let slice = bytes.get(offset..offset + 2)?;
    Some(u16::from_le_bytes([slice[0], slice[1]]))
}

fn read_u32_le(bytes: &[u8], offset: usize) -> Option<u32> {
    let slice = bytes.get(offset..offset + 4)?;
    Some(u32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

fn read_i32_le(bytes: &[u8], offset: usize) -> Option<i32> {
    let slice = bytes.get(offset..offset + 4)?;
    Some(i32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

fn read_u32_be(bytes: &[u8], offset: usize) -> Option<u32> {
    let slice = bytes.get(offset..offset + 4)?;
    Some(u32::from_be_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

/// Extracts `(width, height)` from a PNG header, or `None` if not a valid PNG.
pub fn png_dims(buf: &[u8]) -> Option<(u32, u32)> {
    if buf.len() <= 24 || &buf[0..4] != b"\x89PNG" {
        return None;
    }
    Some((read_u32_be(buf, 16)?, read_u32_be(buf, 20)?))
}

/// Extracts the largest embedded PNG frame from an ICO buffer.
pub fn largest_ico_png(buf: &[u8]) -> Option<Vec<u8>> {
    if buf.len() < 22 || read_u16_le(buf, 0)? != 0 || read_u16_le(buf, 2)? != 1 {
        return None;
    }
    let count = usize::from(read_u16_le(buf, 4)?);
    let mut best: Option<Vec<u8>> = None;
    let mut best_area: u64 = 0;

    for i in 0..count {
        let entry_off = 6 + i * 16;
        if entry_off + 16 > buf.len() {
            break;
        }
        let size = usize::try_from(read_u32_le(buf, entry_off + 8)?).ok()?;
        let data_off = usize::try_from(read_u32_le(buf, entry_off + 12)?).ok()?;
        let Some(frame) = buf.get(data_off..data_off.checked_add(size)?) else {
            continue;
        };
        if let Some((w, h)) = png_dims(frame) {
            let area = u64::from(w) * u64::from(h);
            if area > best_area {
                best_area = area;
                best = Some(frame.to_vec());
            }
        }
    }

    best
}

/// Decodes a 32bpp uncompressed BMP/DIB ICO frame (XOR + AND mask) to RGBA.
pub fn decode_ico_bmp_frame(frame: &[u8]) -> Option<RgbaFrame> {
    if frame.len() < 40 {
        return None;
    }
    let width_i32 = read_i32_le(frame, 12)?;
    let height_raw = read_i32_le(frame, 16)?;
    let planes = read_u16_le(frame, 20)?;
    let bpp = read_u16_le(frame, 22)?;
    let compression = read_u32_le(frame, 24)?;
    if width_i32 <= 0 || height_raw <= 0 || planes != 1 || bpp != 32 || compression != 0 {
        return None;
    }
    let width = usize::try_from(width_i32).ok()?;
    let height = usize::try_from(height_raw / 2).ok()?;
    let xor_bytes = width.checked_mul(height)?.checked_mul(4)?;
    let mask_row_bytes = width.div_ceil(32).checked_mul(4)?;
    let mask_bytes = mask_row_bytes.checked_mul(height)?;
    if frame.len() < 40usize.checked_add(xor_bytes)?.checked_add(mask_bytes)? {
        return None;
    }

    let mut rgba = vec![0u8; xor_bytes];
    for y in 0..height {
        let src_row = height - 1 - y;
        for x in 0..width {
            let si = 40 + (src_row * width + x) * 4;
            let di = (y * width + x) * 4;
            let mask_byte = frame[40 + xor_bytes + src_row * mask_row_bytes + (x / 8)];
            let masked_out = ((mask_byte >> (7 - (x % 8))) & 1) == 1;
            rgba[di] = frame[si + 2];
            rgba[di + 1] = frame[si + 1];
            rgba[di + 2] = frame[si];
            let alpha = frame[si + 3];
            rgba[di + 3] = if masked_out {
                0
            } else if alpha == 0 {
                255
            } else {
                alpha
            };
        }
    }

    Some(RgbaFrame {
        width: u32::try_from(width).ok()?,
        height: u32::try_from(height).ok()?,
        rgba,
    })
}

/// Detects WebP, JPEG, GIF, or AVIF raster magic headers.
pub fn detect_convertible_raster(buf: &[u8]) -> Option<&'static str> {
    if buf.len() >= 12 && &buf[0..4] == b"RIFF" && &buf[8..12] == b"WEBP" {
        return Some("webp");
    }
    if buf.len() >= 3 && buf[0] == 0xff && buf[1] == 0xd8 && buf[2] == 0xff {
        return Some("jpeg");
    }
    if buf.len() >= 6 && (&buf[0..6] == b"GIF87a" || &buf[0..6] == b"GIF89a") {
        return Some("gif");
    }
    if buf.len() >= 12 && &buf[4..8] == b"ftyp" && (&buf[8..12] == b"avif" || &buf[8..12] == b"avis")
    {
        return Some("avif");
    }
    None
}

/// Returns `true` when the buffer head begins with an SVG document.
pub fn is_svg(buf: &[u8]) -> bool {
    let head = &buf[..buf.len().min(512)];
    let text = String::from_utf8_lossy(head);
    let trimmed = text.trim_start();
    trimmed.starts_with("<svg") || (trimmed.starts_with("<?xml") && trimmed.contains("<svg"))
}

/// Extracts the registrable domain, accounting for common multi-part ccTLDs.
pub fn registrable_domain(host: &str) -> String {
    let labels: Vec<String> = host
        .to_ascii_lowercase()
        .split('.')
        .filter(|part| !part.is_empty())
        .map(str::to_string)
        .collect();
    if labels.len() <= 2 {
        return labels.join(".");
    }
    let last2 = labels[labels.len() - 2..].join(".");
    if MULTI_PART_SUFFIXES.contains(&last2.as_str()) {
        labels[labels.len() - 3..].join(".")
    } else {
        last2
    }
}

pub fn is_parked_host(host: &str) -> bool {
    let lower = host.to_ascii_lowercase();
    ["forsale", "parked", "domain-sale", "buydomain"]
        .iter()
        .any(|needle| lower.contains(needle))
}

pub fn is_parked_body(body: &str) -> bool {
    let lower = body.to_ascii_lowercase();
    [
        "domain is for sale",
        "domain for sale",
        "domain is parked",
        "domain parked",
        "this domain may be for sale",
        "buy this domain",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
}
