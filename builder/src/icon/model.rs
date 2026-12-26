//! Serde models mirroring `Taurifier-Icons` `index.json` format v2.

use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IconStatus {
    pub last_verified: String,
    pub ok: bool,
    pub detail: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IconDefinition {
    pub slug: String,
    pub domains: Vec<String>,
    pub paths: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub cdn_domains: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<IconStatus>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IconEngineConfig {
    pub min_px: u32,
    pub formats: Vec<String>,
    pub generic_paths: Vec<String>,
    pub providers: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IconsIndex {
    pub version: u32,
    pub kind: String,
    pub generated: String,
    #[serde(default)]
    pub count: usize,
    pub engine: IconEngineConfig,
    pub definitions: Vec<IconDefinition>,
    #[serde(default)]
    pub entries: Vec<Value>,
}
