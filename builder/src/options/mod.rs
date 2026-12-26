//! Builder option types, simplified CLI parsing, option resolution, URL
//! normalization, and filename sanitization.

pub mod cli;
pub mod model;
pub mod normalize_url;
pub mod resolve;
pub mod sanitize_filename;

pub use cli::parse_raw_options;
pub use model::*;
pub use normalize_url::normalize_url;
pub use resolve::{merge_raw_defaults, resolve_app_options};
pub use sanitize_filename::sanitize_filename;
