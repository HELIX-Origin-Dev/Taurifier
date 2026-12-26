//! Builder option types, simplified CLI parsing, URL normalization, and filename sanitization.

pub mod cli;
pub mod model;
pub mod normalize_url;
pub mod sanitize_filename;

pub use cli::parse_raw_options;
pub use model::*;
pub use normalize_url::normalize_url;
pub use sanitize_filename::sanitize_filename;
