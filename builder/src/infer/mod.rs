//! Platform and architecture inference matching `src/infer/inferOs.ts`.

pub mod infer_os;

pub use infer_os::{infer_arch, infer_platform, SUPPORTED_ARCHS, SUPPORTED_PLATFORMS};
