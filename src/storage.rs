use std::fs;
use std::path::{Path, PathBuf};

use crate::models::Config;

pub struct StorageService;

impl StorageService {
    pub fn resolve_data_dir(exe_dir: Option<&Path>, local_app_data: Option<&str>) -> PathBuf {
        if let Some(dir) = exe_dir {
            if dir.join(".portable").exists() {
                return dir.to_path_buf();
            }
        }
        if let Some(app_data) = local_app_data {
            let trimmed = app_data.trim();
            if !trimmed.is_empty() {
                return PathBuf::from(trimmed).join("RobloxAutomator");
            }
        }
        exe_dir
            .map(|d| d.to_path_buf())
            .unwrap_or_else(|| PathBuf::from("."))
    }

    pub fn app_data_dir() -> Option<PathBuf> {
        std::env::var("LOCALAPPDATA")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .map(|s| PathBuf::from(s).join("RobloxAutomator"))
    }

    pub fn data_dir() -> PathBuf {
        let exe_dir = std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|d| d.to_path_buf()));
        let local_app_data = std::env::var("LOCALAPPDATA").ok();
        let dir = Self::resolve_data_dir(exe_dir.as_deref(), local_app_data.as_deref());
        let _ = fs::create_dir_all(&dir);
        dir
    }

    pub fn config_path() -> PathBuf {
        Self::data_dir().join("config.json")
    }

    #[cfg_attr(test, allow(dead_code))]
    pub fn log_path() -> PathBuf {
        Self::data_dir().join("roblox-automator.jsonl")
    }

    pub fn load_config() -> Config {
        let primary = Self::config_path();
        if primary.exists() {
            return Self::load_from_path(&primary);
        }
        if let Some(fallback_dir) = Self::app_data_dir() {
            let fallback = fallback_dir.join("config.json");
            if fallback != primary && fallback.exists() {
                return Self::load_from_path(&fallback);
            }
        }
        Self::load_from_path(&primary)
    }

    pub fn load_from_path(path: &Path) -> Config {
        if path.exists() {
            if let Ok(content) = fs::read_to_string(path) {
                if let Ok((cfg, migrated)) = Config::from_json_with_migration(&content) {
                    if migrated {
                        let _ = Self::save_to_path(path, &cfg);
                    }
                    return cfg;
                }
            }
        }
        let default_cfg = Config::default();
        let _ = Self::save_to_path(path, &default_cfg);
        default_cfg
    }

    pub fn save_config(config: &Config) -> Result<(), String> {
        let primary = Self::config_path();
        match Self::save_to_path(&primary, config) {
            Ok(()) => Ok(()),
            Err(primary_err) => {
                if let Some(fallback_dir) = Self::app_data_dir() {
                    let fallback = fallback_dir.join("config.json");
                    if fallback != primary {
                        return Self::save_to_path(&fallback, config);
                    }
                }
                Err(primary_err)
            }
        }
    }

    /// Writes configuration atomically via a temporary file + rename.
    pub fn save_to_path(path: &Path, config: &Config) -> Result<(), String> {
        if let Some(parent) = path.parent() {
            if !parent.as_os_str().is_empty() {
                fs::create_dir_all(parent)
                    .map_err(|e| format!("Failed to create config directory ({}): {}", parent.display(), e))?;
            }
        }
        let json = serde_json::to_string_pretty(config)
            .map_err(|e| format!("Failed to serialize config: {}", e))?;

        let tmp_path = path.with_extension("json.tmp");
        let _ = fs::remove_file(&tmp_path);
        fs::write(&tmp_path, json)
            .map_err(|e| format!("Failed to write temp config ({}): {}", tmp_path.display(), e))?;

        if path.exists() {
            // On Windows, fs::rename can fail if destination exists on older filesystems; remove first or replace
            let _ = fs::remove_file(path);
        }
        fs::rename(&tmp_path, path)
            .map_err(|e| format!("Failed to finalize atomic config write: {}", e))?;

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_atomic_save_and_migration() {
        let dir = std::env::temp_dir().join("roblox_watcher_storage_test");
        let _ = fs::create_dir_all(&dir);
        let cfg_path = dir.join("config.json");
        let _ = fs::remove_file(&cfg_path);

        // Write legacy v0 file
        let legacy = r#"{"checkIntervalSeconds": 6.0, "reconnectButtonText": "Reconnect"}"#;
        fs::write(&cfg_path, legacy).unwrap();

        let loaded = StorageService::load_from_path(&cfg_path);
        assert_eq!(loaded.schema_version, crate::models::CURRENT_CONFIG_SCHEMA_VERSION);
        assert_eq!(loaded.check_interval_seconds, 6.0);
        assert_eq!(loaded.reconnect_button_phrases, vec!["Reconnect".to_string()]);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_corrupt_json_falls_back_to_default_and_leaves_no_tmp() {
        let dir = std::env::temp_dir().join("roblox_watcher_storage_corrupt_test");
        let _ = fs::create_dir_all(&dir);
        let cfg_path = dir.join("config.json");
        let tmp_path = cfg_path.with_extension("json.tmp");
        let _ = fs::remove_file(&cfg_path);

        fs::write(&cfg_path, "{ not valid json !!!").unwrap();
        let loaded = StorageService::load_from_path(&cfg_path);
        assert_eq!(loaded, Config::default());
        assert!(cfg_path.exists());
        assert!(!tmp_path.exists(), "temp file should be renamed away");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_resolve_data_dir_portable_vs_installed() {
        let dir = std::env::temp_dir().join("roblox_watcher_portable_mode_test");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();

        // Without .portable marker -> uses LOCALAPPDATA\RobloxAutomator
        let installed = StorageService::resolve_data_dir(
            Some(&dir),
            Some(r"C:\Users\Test\AppData\Local"),
        );
        assert_eq!(
            installed,
            PathBuf::from(r"C:\Users\Test\AppData\Local").join("RobloxAutomator")
        );

        // With .portable marker -> uses exe directory
        fs::write(dir.join(".portable"), b"").unwrap();
        let portable = StorageService::resolve_data_dir(
            Some(&dir),
            Some(r"C:\Users\Test\AppData\Local"),
        );
        assert_eq!(portable, dir);

        // Without LOCALAPPDATA and without .portable -> falls back to exe dir
        let _ = fs::remove_file(dir.join(".portable"));
        let fallback = StorageService::resolve_data_dir(Some(&dir), None);
        assert_eq!(fallback, dir);

        let _ = fs::remove_dir_all(&dir);
    }
}
