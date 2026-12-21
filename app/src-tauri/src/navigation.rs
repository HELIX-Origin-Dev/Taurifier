//! URL routing rules shared by navigation and new-window handling:
//! login pages stay in-app, internal URLs stay in-app, everything
//! else opens externally (or is blocked), with the system-browser
//! auth hand-off for Google sign-in when enabled.

use regex::Regex;
use tauri::Url;

use crate::options::Options;

/// Login pages that must stay in-app (ported from the previous
/// template's `isInternalLoginPage` list; keep in sync with docs).
const LOGIN_PAGE_PATTERNS: &[&str] = &[
    r"amazon\.[a-zA-Z\.]*/[a-zA-Z\/]*signin",
    r"facebook\.[a-zA-Z\.]*/login",
    r"github\.[a-zA-Z\.]*/(?:login|session)",
    r"accounts\.google\.[a-zA-Z\.]*",
    r"mail\.google\.[a-zA-Z\.]*\/accounts/SetOSID",
    r"linkedin\.[a-zA-Z\.]*/uas/login",
    r"login\.live\.[a-zA-Z\.]*",
    r"login\.microsoftonline\.[a-zA-Z\.]*",
    r"okta\.[a-zA-Z\.]*",
    r"twitter\.[a-zA-Z\.]*/oauth/authenticate",
    r"appleid\.apple\.com/auth/authorize",
    r"(?:id|auth)\.atlassian\.[a-zA-Z]+",
    r".*\.workspaceair\.com",
    r".*\.securid\.com",
    r"challenges\.cloudflare\.com",
    r"/cdn-cgi/challenge-platform/",
];

#[derive(Clone)]
pub struct NavRules {
    login: Regex,
    internal: Option<Regex>,
    target: Url,
    strict: bool,
    pub block_external: bool,
    pub system_browser_auth: bool,
}

fn domainify(url: &Url) -> String {
    match url.host_str() {
        Some(host) => {
            let labels: Vec<&str> = host.split('.').collect();
            if labels.len() <= 2 {
                host.to_string()
            } else {
                labels[labels.len() - 2..].join(".")
            }
        }
        None => String::new(),
    }
}

pub fn is_google_auth_url(url: &Url) -> bool {
    let s = url.as_str();
    s.contains("accounts.google.")
        || s.contains("accounts.google.com")
        || s.contains("google.com/signin")
        || s.contains("ServiceLogin")
}

impl NavRules {
    pub fn from_options(options: &Options, target: &Url) -> Self {
        Self {
            login: Regex::new(&LOGIN_PAGE_PATTERNS.join("|"))
                .unwrap_or_else(|_| Regex::new("$^").unwrap()),
            internal: options
                .internal_urls
                .as_deref()
                .and_then(|pattern| Regex::new(pattern).ok()),
            target: target.clone(),
            strict: options.strict_internal_urls,
            block_external: options.block_external_urls,
            system_browser_auth: options.system_browser_auth,
        }
    }

    pub fn is_internal(&self, url: &Url) -> bool {
        let text = url.as_str();
        if text.split('#').next() == Some("about:blank") {
            return true;
        }
        if self.login.is_match(text) {
            return true;
        }
        if let Some(regex) = &self.internal {
            if regex.is_match(text) {
                return true;
            }
        }
        if self.strict {
            return url == &self.target;
        }
        domainify(url) == domainify(&self.target)
    }

    /// Where should a navigation/popup to `url` go?
    pub fn route(&self, url: &Url) -> Route {
        if self.system_browser_auth && is_google_auth_url(url) {
            return Route::External;
        }
        if self.is_internal(url) {
            return Route::InApp;
        }
        if self.block_external {
            Route::Blocked
        } else {
            Route::External
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Route {
    InApp,
    External,
    Blocked,
}
