//! Icon normalization into PNG masters (PNG/JPEG/WebP/GIF/ICO + SVG -> PNG).

use std::io::Cursor;

use image::imageops::FilterType;
use image::{ImageFormat, RgbaImage};
use resvg::tiny_skia::{Pixmap, Transform};
use resvg::usvg::{Options as UsvgOptions, Tree};

use super::decode::decode_ico_bmp_frame;

/// Converts raster image bytes (PNG, JPEG, WebP, GIF, ICO) into a PNG byte buffer.
pub fn convert_raster_to_png(
    bytes: &[u8],
    target_px: Option<u32>,
) -> Result<(Vec<u8>, u32, u32), String> {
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

/// Rasterizes SVG bytes into a square PNG master of `target_px x target_px`.
pub fn convert_svg_to_png(svg_bytes: &[u8], target_px: u32) -> Result<(Vec<u8>, u32, u32), String> {
    if target_px == 0 {
        return Err("SVG target size must be greater than 0".to_string());
    }
    let options = UsvgOptions::default();
    let tree = Tree::from_data(svg_bytes, &options)
        .map_err(|err| format!("Failed parsing SVG icon: {err}"))?;
    let size = tree.size();
    if size.width() <= 0.0 || size.height() <= 0.0 {
        return Err("SVG icon has zero dimensions".to_string());
    }
    let mut pixmap = Pixmap::new(target_px, target_px)
        .ok_or_else(|| format!("Failed allocating {target_px}x{target_px} pixmap"))?;
    let scale_x = target_px as f32 / size.width();
    let scale_y = target_px as f32 / size.height();
    let scale = scale_x.min(scale_y);
    let tx = (target_px as f32 - size.width() * scale) / 2.0;
    let ty = (target_px as f32 - size.height() * scale) / 2.0;
    let transform = Transform::from_scale(scale, scale).post_translate(tx, ty);
    resvg::render(&tree, transform, &mut pixmap.as_mut());

    let png = pixmap
        .encode_png()
        .map_err(|err| format!("Failed encoding rasterized SVG as PNG: {err}"))?;
    Ok((png, target_px, target_px))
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

    #[test]
    fn rasterizes_svg_to_png_master() {
        let svg = br##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="#38bdf8"/></svg>"##;
        let (png_bytes, w, h) = convert_svg_to_png(svg, 256).expect("rasterize svg");
        assert_eq!((w, h), (256, 256));
        assert_eq!(png_dims(&png_bytes), Some((256, 256)));
    }
}
