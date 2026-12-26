//! Raster icon normalization into PNG masters (WebP/JPEG/GIF/ICO/PNG -> PNG).

use std::io::Cursor;

use image::imageops::FilterType;
use image::{ImageFormat, RgbaImage};

use super::decode::decode_ico_bmp_frame;

/// Converts raster image bytes (PNG, JPEG, WebP, GIF, ICO) into a PNG byte buffer.
/// Optionally scales down images larger than `max_px` (or upscales square icons if needed).
pub fn convert_raster_to_png(bytes: &[u8], target_px: Option<u32>) -> Result<(Vec<u8>, u32, u32), String> {
    let img = if let Ok(decoded) = image::load_from_memory(bytes) {
        decoded
    } else if let Some(frame) = decode_ico_bmp_frame(bytes) {
        let rgba = RgbaImage::from_raw(frame.width, frame.height, frame.rgba)
            .ok_or_else(|| "Invalid RGBA buffer dimensions from ICO BMP frame".to_string())?;
        image::DynamicImage::ImageRgba8(rgba)
    } else {
        return Err("Unsupported or corrupted raster icon bytes".to_string());
    };

    let resized = match target_px {
        Some(size) if size > 0 && (img.width() != size || img.height() != size) => {
            img.resize_exact(size, size, FilterType::Lanczos3)
        }
        _ => img,
    };

    let (w, h) = (resized.width(), resized.height());
    let mut out = Cursor::new(Vec::new());
    resized
        .write_to(&mut out, ImageFormat::Png)
        .map_err(|err| format!("Failed encoding icon as PNG: {err}"))?;
    Ok((out.into_inner(), w, h))
}

#[cfg(test)]
mod tests {
    use super::*;
    use super::super::decode::png_dims;

    #[test]
    fn converts_and_resizes_in_memory_rgba_to_png() {
        let src = RgbaImage::from_pixel(64, 64, image::Rgba([56, 189, 248, 255]));
        let mut encoded = Cursor::new(Vec::new());
        image::DynamicImage::ImageRgba8(src)
            .write_to(&mut encoded, ImageFormat::Png)
            .expect("encode seed png");

        let (png_bytes, w, h) =
            convert_raster_to_png(&encoded.into_inner(), Some(256)).expect("convert");
        assert_eq!((w, h), (256, 256));
        assert_eq!(png_dims(&png_bytes), Some((256, 256)));
    }
}
