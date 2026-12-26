//! Icon discovery engine matching `Taurifier-Icons` `index.json` format v2.

pub mod convert;
pub mod decode;
pub mod engine;
pub mod fetch;
pub mod model;
pub mod pipeline;

pub use convert::{convert_raster_to_png, convert_svg_to_png};
pub use decode::{
    decode_ico_bmp_frame, detect_convertible_raster, is_parked_body, is_parked_host, is_svg,
    largest_ico_png, png_dims, registrable_domain, RgbaFrame,
};
pub use engine::{
    build_candidate_urls, fetch_icons_index, is_allowed_final_host, load_icons_index_from_file,
    match_definition,
};
pub use fetch::{resolve_live_icon, validate_icon_candidate, IconFormat, ResolvedIcon};
pub use model::{IconDefinition, IconEngineConfig, IconStatus, IconsIndex};
pub use pipeline::{
    plan_tauri_icon_command, resolve_and_write_icon_master, run_tauri_icon, IconSource,
    MaterializedIcon,
};
