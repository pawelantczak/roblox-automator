# Changelog

Technical changelog for **Roblox Automator** maintainers and contributors.  
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).  
End-user release announcements are maintained in [RELEASE_NOTES.md](RELEASE_NOTES.md).

---

## [Unreleased]

---

## [0.8.1] - 2026-12-02

### Fixed
- `src/engine/constants.rs` (`SIDEBAR_OCR_WIDTH_RATIO`, `EVENT_MAX_NORMALIZED_X`): tightened left-sidebar event scanning from `0.35` / `0.40` to `0.22` / `0.24` so center-screen hover tooltips and item popups (e.g. `"Reward from Squishy Trading quests!"`) are excluded.
- `Classifier::find_event_target` & `joined_keyword_matches` (`src/engine/classifier.rs`): restricted sidebar event candidates to `0.22..=0.85` normalized Y (ignoring top-edge modal titles like `"Squishy Trading Pass!"` and bottom hotbars), stripped numeric tokens before joined fuzzy matching, and required 4-edit matches on `>=12`-char keywords to preserve length (`>= win_len - 1`) and ending character so `"Squishy Trac 2.52k/ 2.8k"` no longer false-positives as `"squishy trading"`.

---

## [0.8.0] - 2026-12-01

### Changed
- **Macro Box Controls (`resources/index.html`, `resources/app.js`, `resources/styles.css`)**: reordered `.macro-controls-row` to place a `Win:` label + `#macroWindowSelect` first followed by icon-only `#macroRecordBtn` (fixed `10x10px` CSS `.rec-dot` / `9x9px` stop square), `#macroPlayBtn`, and `#macroClearBtn` with uniform `24x24px` `.macro-btn` sizing.
- **Settings Modal Layout (`resources/index.html`, `resources/app.js`)**: grouped `#cfgMacroDelaySeconds` next to `#cfgCooldown` in the second `.form-grid-2` row (4 timing settings across the top two rows) and removed redundant `#cfgAntiAfkMinutes` / `#cfgAntiAfkEnabled` inputs from the modal (Anti-AFK remains controlled from the main ribbon).
- **Unified Macro Replay Delay (`Config.macro_delay_seconds`, `InstanceCard.pending_macro_secs`, `src/engine/monitor.rs`, `src/engine/snapshot.rs`, `resources/index.html`, `resources/app.js`)**: replaced separate `macro_replay_on_reconnect` / `macro_replay_on_event` flags and blocking `1500ms` sleep with a single configurable non-blocking **`macro_delay_seconds`** setting (default `30s`, range `0–120s`). When Smart Click is enabled, the macro schedules after the event icon click (skipping post-reconnect); when Smart Click is disabled, it schedules after the Reconnect click. Displays a live `Macro: Ns` countdown in each waiting window's `.card-footer` (temporarily replacing `Restarts: N`).

### Added
- `InstanceCard.macro_playing` & `EngineWorker::active_macro_instance_id` (`src/models/state.rs`, `src/engine/mod.rs`, `src/engine/macro_runner.rs`, `src/engine/snapshot.rs`, `resources/app.js`): displays **`Macro: playing...`** in green in the active window card's `.card-footer` while its post-event/post-reconnect macro is replaying.
- **Debug Mode** (`Config.debug_mode`, `ConfigLogSnapshot.debug_mode`, `#cfgDebugMode` in `resources/index.html` / `resources/app.js`, `src/engine/monitor.rs`): added a Settings toggle (disabled by default) that controls whether `"Event text not found on window #..."` logs include all recognized OCR strings (`sidebar=[...] | full=[...] | hc=[...]`) or the concise line count.

### Fixed
- `resources/index.html` & `resources/app.js`: showed `--` and disabled `#macroWindowSelect`, `#macroRecordBtn`, and `#macroPlayBtn` when zero Roblox windows are detected instead of defaulting the picker to `#1`.
- `EngineWorker::run_monitoring_cycle` (`src/engine/monitor.rs`): evaluated `pending_macro_replay_at` against `now.max(Instant::now())` per window so windows whose macro delay expires while earlier windows are scanning or replaying execute within the same cycle instead of waiting for the next loop.
- `EngineWorker::effective_scan_deadline` (`src/engine/mod.rs`): clamped `next_scan_deadline` to the earliest active `pending_macro_replay_at` across non-Keep-Alive trackers so delayed macros fire immediately when their countdown hits `0` instead of waiting up to `check_interval_seconds`.
- `resources/app.js` & `src/engine/snapshot.rs`: emitted `pending_macro_secs: Some(0)` once `due <= now`, rendered **`Macro: planned`** instead of `0s` until playback starts (`Macro: playing...`), and showed an amber **`PENDING MACRO`** `.badge-warn` pill in `.card-overlay-top` instead of `HEALTHY` while a macro replay is pending.
- `EngineWorker::replay_macro_for_window` (`src/engine/macro_runner.rs`): emitted an immediate `emit_snapshot` before `play_macro` starts (pushing the fresh Event World preview instead of leaving the stale Spawn thumbnail during playback) and refreshed `cached_thumbnail` + `emit_snapshot` right after `play_macro` finishes.
- `EngineWorker` (`src/engine/monitor.rs`): verified that the event icon is no longer visible on the left sidebar before running a delayed `"event"` macro; if the icon is still present after `macro_delay_seconds`, the macro is skipped and Smart Click retries instead of running event-area clicks in Spawn.
- `Win32InputService::play_macro` & `EngineWorker::replay_macro_for_window` (`src/input/mod.rs`, `src/engine/macro_runner.rs`): synced Roblox's Raw Input/DirectInput cursor via `move_mouse_to` + `WM_MOUSEMOVE` + dual-dispatched `PostMessageW` button events (`mouse_button_win32_spec`) in `MacroStep::MouseButton`, added a zero-delta `MOUSEEVENTF_MOVE` wake in `MacroStep::MouseMove`, and waited 80ms after `ensure_uniform_window_size` resizes so `GetClientRect` maps macro coordinates accurately.
- `Classifier::joined_keyword_matches` (`src/engine/classifier.rs`): fixed dropped-character rejections when `haystack.len() < joined_kw.len()` (checking `haystack.len() + max_dist >= win_len` and variable-length sliding windows `(win_len - max_dist)..=(win_len + max_dist)`) and scaled `max_dist` to `(win_len / 3).clamp(2, 4)` so 1-char-shorter OCR misreads from live logs (`"Squishy TrdlĂ¶g"`, `"Squishy TrĂ¶lĂ¶g"`, `"Squishy TrĂ¶lĂ„g"`) match reliably.

---

## [0.7.3] - 2026-12-01

### Fixed
- `Classifier` (`src/engine/classifier.rs`): added Latin diacritic/lookalike folding (`fold_ocr_char`, `normalize_alnum`, e.g. `Ĺ‚` â†’ `l`, `Ă˘` â†’ `a`) and length-scaled fuzzy matching (`joined_keyword_matches`, allowing `(len / 4).clamp(2, 4)` edit distance) so low-resolution multi-word event OCR misreads like `"Squishy Tridlhg"`, `"Ă˘Squishy TridĹ‚ng"`, and `"SquĹ‚shy Tridin,"` reliably match.

---

## [0.7.2] - 2026-12-01

### Fixed
- `WindowsMediaOcrService` (`src/ocr/mod.rs`): increased left-sidebar upscaling on small/low-resolution windows (`frame.height < 700`) up to `4.0x` (`scan_left_sidebar`) and `4.5x` (`scan_left_sidebar_high_contrast`), switched high-contrast upscaling to `FilterType::Triangle` to avoid `CatmullRom` ringing around dark `UIStroke` borders, and relaxed the white-text mask to `min_c >= 175 && sat <= 60` (`is_white_ui_text_pixel`) while extracting shared `prepare_sidebar_upscale` and `remap_sidebar_boxes` helpers.

---

## [0.7.1] - 2026-11-29

### Fixed
- `EngineWorker::discover_and_sync_windows` (`src/engine/snapshot.rs`): gated background `ensure_uniform_window_size` resizing on `running && self.config.macro_enabled && !self.config.macro_steps.is_empty() && !keep_alive_only` so Roblox windows are no longer resized when macros are disabled, empty, or bypassed by per-window Keep-Alive Only mode (while `StartMacroRecording` and `TestMacro` still normalize the target window on demand).

---

## [0.7.0] - 2026-11-28

### Changed
- **Unified Macro Replay Delay (`Config.macro_delay_seconds`, `InstanceCard.pending_macro_secs`, `src/engine/monitor.rs`, `src/engine/snapshot.rs`, `resources/index.html`, `resources/app.js`)**: replaced separate `macro_replay_on_reconnect` / `macro_replay_on_event` flags and blocking `1500ms` sleep with a single configurable non-blocking **`macro_delay_seconds`** setting (default `30s`, range `0–120s`). When Smart Click is enabled, the macro schedules after the event icon click (skipping post-reconnect); when Smart Click is disabled, it schedules after the Reconnect click. Displays a live `Macro: Ns` countdown in each waiting window's `.card-footer` (temporarily replacing `Restarts: N`).

### Added
- Per-window **Keep-Alive Only** mode (`InstanceTracker.keep_alive_only`, `InstanceCard.keep_alive_only`, `UiCommand::SetInstanceKeepAliveOnly`, `.card-mode-btn` in `resources/app.js` / `resources/styles.css`): allows individual Roblox windows (e.g. Trading Plaza accounts) to keep Anti-AFK and Auto-Reconnect active while skipping Smart Click and post-reconnect/post-event macro replay.

---

## [0.6.0] - 2026-11-28

### Changed
- **Unified Macro Replay Delay (`Config.macro_delay_seconds`, `InstanceCard.pending_macro_secs`, `src/engine/monitor.rs`, `src/engine/snapshot.rs`, `resources/index.html`, `resources/app.js`)**: replaced separate `macro_replay_on_reconnect` / `macro_replay_on_event` flags and blocking `1500ms` sleep with a single configurable non-blocking **`macro_delay_seconds`** setting (default `30s`, range `0–120s`). When Smart Click is enabled, the macro schedules after the event icon click (skipping post-reconnect); when Smart Click is disabled, it schedules after the Reconnect click. Displays a live `Macro: Ns` countdown in each waiting window's `.card-footer` (temporarily replacing `Restarts: N`).

### Added
- `StorageService::resolve_data_dir` & `StorageService::log_path` (`src/storage.rs`, `src/engine/mod.rs`): added `.portable` marker detection next to the executable (portable mode stores `config.json` and `roblox-automator.jsonl` beside the binary; installed mode without `.portable` stores them under `%LOCALAPPDATA%\RobloxAutomator\`).
- `installer/setup.iss` & `.github/workflows/build.yml`: added Inno Setup Windows installer (`Roblox-Automator-Setup-v<ver>.exe`, installing to `Program Files\Roblox Automator` with Start Menu & optional Desktop shortcuts) with SignPath signing + Authenticode verification when `SIGNPATH_ENABLED == 'true'`, alongside the `.portable`-enabled `Roblox-Automator-v<ver>.zip`.

### Fixed
- `StorageService` (`src/storage.rs`): removed stale `.json.tmp` before writing, included the target path in `Failed to write temp config` errors, and automatically fell back to `%LOCALAPPDATA%\RobloxAutomator\config.json` in `save_config`/`load_config` if the portable/executable directory is not writable (e.g. `Program Files`, unextracted zip temp paths, or Controlled Folder Access).

### Changed
- `.github/workflows/build.yml`: split pipeline into a least-privilege `build_and_test` job (`permissions: contents: read`) and a tag-gated `sign_and_release` job (`needs: build_and_test`, `permissions: contents: write`) for SignPath signing, Authenticode verification, zip packaging, and GitHub Release publishing.

---

## [0.5.0] - 2026-11-28

### Changed
- **Unified Macro Replay Delay (`Config.macro_delay_seconds`, `InstanceCard.pending_macro_secs`, `src/engine/monitor.rs`, `src/engine/snapshot.rs`, `resources/index.html`, `resources/app.js`)**: replaced separate `macro_replay_on_reconnect` / `macro_replay_on_event` flags and blocking `1500ms` sleep with a single configurable non-blocking **`macro_delay_seconds`** setting (default `30s`, range `0–120s`). When Smart Click is enabled, the macro schedules after the event icon click (skipping post-reconnect); when Smart Click is disabled, it schedules after the Reconnect click. Displays a live `Macro: Ns` countdown in each waiting window's `.card-footer` (temporarily replacing `Restarts: N`).

### Added
- Expanded unit & mock-integration test suite across `src/engine/tracer.rs`, `src/engine/mod.rs`, `src/capture/mod.rs`, `src/window/mod.rs`, `src/input/mod.rs`, `src/input/recorder.rs`, `src/models/vision.rs`, `src/models/macro_seq.rs`, `src/storage.rs`, and `src/ui/webview.rs` (40 tests total: 39 active + 1 ignored live test), extracting pure helper seams (`is_allowed_external_url`, `is_allowed_webview_uri`, `is_discoverable_rect`, `compute_instance_id`, `normalize_point_in_client_rect`, `should_record_mouse_move`, `pack_client_lparam`) for headless verification.

---

## [0.4.2] - 2026-11-28

### Fixed
- `EngineWorker` (`src/engine/mod.rs`) & `resources/app.js`: emitted `StateSnapshot` immediately on `StartAutomator` before entering the first multi-window scan, drained `UiCommand`s and throttled `emit_snapshot` between windows inside `run_monitoring_cycle` and `TriggerTestJump`, and added a 1s client-side countdown ticker in `app.js` so Start/Stop responds immediately and `Next Scan` / `Anti-AFK` timers no longer freeze or skip seconds across 8+ windows.

---

## [0.4.1] - 2026-11-28

### Fixed
- `WindowsMediaOcrService::scan_left_sidebar_high_contrast` (`src/ocr/mod.rs`): added a low-saturation filter (`lum >= 205 && max_rgb - min_rgb <= 55`) so bright colored game backgrounds (such as the light-blue spawn walkway) stay white paper instead of turning black alongside white UI captions.
- `IconTracer::trace_icon_bounds` & `Classifier::find_event_target` (`src/engine/tracer.rs`, `src/engine/classifier.rs`): added frame-relative minimum ROI dimensions (`roi_w`, `roi_h`) and a minimum `label_height` (`0.032`) fallback so tight single-line OCR text boxes (e.g. `8â€“9px` tall on `800Ă—600` windows) still trace and click the event icon above the label instead of clicking just above/on the text.

---

## [0.4.0] - 2026-11-27

### Changed
- **Unified Macro Replay Delay (`Config.macro_delay_seconds`, `InstanceCard.pending_macro_secs`, `src/engine/monitor.rs`, `src/engine/snapshot.rs`, `resources/index.html`, `resources/app.js`)**: replaced separate `macro_replay_on_reconnect` / `macro_replay_on_event` flags and blocking `1500ms` sleep with a single configurable non-blocking **`macro_delay_seconds`** setting (default `30s`, range `0–120s`). When Smart Click is enabled, the macro schedules after the event icon click (skipping post-reconnect); when Smart Click is disabled, it schedules after the Reconnect click. Displays a live `Macro: Ns` countdown in each waiting window's `.card-footer` (temporarily replacing `Restarts: N`).

### Added
- `.github/workflows/build.yml`: added optional SignPath code-signing pipeline (`signpath/github-action-submit-signing-request@v3`, gated by `refs/tags/v*` and `vars.SIGNPATH_ENABLED == 'true'`) plus `Get-AuthenticodeSignature` verification before packaging `Roblox-Automator-v<ver>.zip`.

### Fixed
- `StorageService` (`src/storage.rs`): removed stale `.json.tmp` before writing, included the target path in `Failed to write temp config` errors, and automatically fell back to `%LOCALAPPDATA%\RobloxAutomator\config.json` in `save_config`/`load_config` if the portable/executable directory is not writable (e.g. `Program Files`, unextracted zip temp paths, or Controlled Folder Access).
- `.github/workflows/build.yml`: packaged `roblox-automator.exe` directly at the root of `Roblox-Automator-v<ver>.zip` instead of nesting it inside a `Roblox-Automator-v<ver>/` subfolder.

---

## [0.3.0] - 2026-11-27

### Changed
- **Unified Macro Replay Delay (`Config.macro_delay_seconds`, `InstanceCard.pending_macro_secs`, `src/engine/monitor.rs`, `src/engine/snapshot.rs`, `resources/index.html`, `resources/app.js`)**: replaced separate `macro_replay_on_reconnect` / `macro_replay_on_event` flags and blocking `1500ms` sleep with a single configurable non-blocking **`macro_delay_seconds`** setting (default `30s`, range `0–120s`). When Smart Click is enabled, the macro schedules after the event icon click (skipping post-reconnect); when Smart Click is disabled, it schedules after the Reconnect click. Displays a live `Macro: Ns` countdown in each waiting window's `.card-footer` (temporarily replacing `Restarts: N`).

### Added
- `ConfigLogSnapshot` & `LogEntry.config` (`src/models/state.rs`, `src/engine/mod.rs`): logs a sanitized configuration snapshot (redacting `vip_server_url` and summarizing `macro_steps` count/duration) to JSONL on startup and on every config-mutating action without cluttering the UI console.

### Fixed
- `Classifier::word_matches` (`src/engine/classifier.rs`): used `target.chars().count()` instead of UTF-8 byte length (`target.len()`) when selecting the Levenshtein edit-distance threshold, preventing 2-character multi-byte tokens (such as `"ë‹¤ě‹ś"` / `"ě—°ę˛°"` in `"ë‹¤ě‹ś ě—°ę˛°"`) from receiving a `dist <= 2` budget and false-matching arbitrary 1â€“2 character in-game OCR fragments.

---

## [0.2.0] - 2026-11-27

### Changed
- **Unified Macro Replay Delay (`Config.macro_delay_seconds`, `InstanceCard.pending_macro_secs`, `src/engine/monitor.rs`, `src/engine/snapshot.rs`, `resources/index.html`, `resources/app.js`)**: replaced separate `macro_replay_on_reconnect` / `macro_replay_on_event` flags and blocking `1500ms` sleep with a single configurable non-blocking **`macro_delay_seconds`** setting (default `30s`, range `0–120s`). When Smart Click is enabled, the macro schedules after the event icon click (skipping post-reconnect); when Smart Click is disabled, it schedules after the Reconnect click. Displays a live `Macro: Ns` countdown in each waiting window's `.card-footer` (temporarily replacing `Restarts: N`).

### Added
- Added right-aligned Discord invite pill (`https://discord.gg/ce5yGvTf9`, `.footer-discord`) to `.app-footer` in `resources/index.html` & `resources/styles.css`, whitelisted for external browser launch in `src/ui/webview.rs`.
- `.github/ISSUE_TEMPLATE/bug_report.yml` & `feature_request.yml`: added GitHub Issue Form templates for bug reports and feature requests.
- `LogEntry.version` (`src/models/state.rs`): included `CARGO_PKG_VERSION` in every JSONL log record.
- Macro recording, playback & uniform window sizing:
  - `MacroStep` / `MouseBtn` (`src/models/macro_seq.rs`), `Config` persistence (`macro_enabled`, `macro_replay_on_reconnect`, `macro_replay_on_event`, `uniform_window_size`, `uniform_window_width` = `800`, `uniform_window_height` = `600`, `macro_steps`), `UiCommand` (`StartMacroRecording`, `StopMacroRecording`, `TestMacro`, `ClearMacro`, `SetMacroEnabled`), and `UIStateSnapshot` macro telemetry (`src/models/ipc.rs`, `src/models/state.rs`).
  - `src/input/recorder.rs`: Win32 `WH_KEYBOARD_LL` + `WH_MOUSE_LL` macro recorder with circular `3..2..1` click-through GDI countdown overlay and `"Move mouse outside window to stop"` hint pill (`WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE`), window focusing/cursor centering, normalized client coordinates, move throttling, and auto-stop when cursor leaves the target Roblox window.
  - `InputAutomation::play_macro` (`src/input/mod.rs`), async `TestMacro` / `StopMacroPlayback` playback (`src/models/ipc.rs`, `src/models/state.rs`, `src/engine/mod.rs`), `WindowDiscovery::resize_window_in_place` (`src/window/mod.rs`), and `EngineWorker` post-reconnect / post-event macro replay triggers (`src/engine/mod.rs`, `src/engine/scheduler.rs`), wired to `resources/app.js` (with `#macroClearBtn` switching to a red stop square `â– ` during playback).
- `UIStateSnapshot.app_version` (`src/models/state.rs`, `src/engine/mod.rs` via `CARGO_PKG_VERSION`), `.app-footer` (`resources/index.html`, `resources/styles.css`, `resources/app.js`), and `with_navigation_handler` browser launch for `https://ps99clan.xyz` (`src/ui/webview.rs`).

### Fixed
- `StorageService` (`src/storage.rs`): removed stale `.json.tmp` before writing, included the target path in `Failed to write temp config` errors, and automatically fell back to `%LOCALAPPDATA%\RobloxAutomator\config.json` in `save_config`/`load_config` if the portable/executable directory is not writable (e.g. `Program Files`, unextracted zip temp paths, or Controlled Folder Access).
- Replaced `resources/app_icon.png` (`256Ă—256` PNG) with a simplified, full-bleed **Roblox Automator** icon (bold cyan 8-tooth gear around the tilted Roblox square, no white outer border, sized well within WebView2's `NavigateToString` 2 MB HTML limit).
- Highlighted all user-initiated UI commands (`SaveConfig`, `SetAntiAfkInterval`, `SetScanInterval`, `SetEventTracking`, `ExportLogsJsonl`, `ClearMacro`, `SetMacroEnabled`) with `LogLevel::Action` in `src/engine/mod.rs`.
- Renamed application/package from `roblox-watcher` (`Roblox Watcher`) to `roblox-automator` (`Roblox Automator`) across `Cargo.toml`, `src/main.rs` (`Global\RobloxAutomator_Mutex`), `src/models/config.rs`, `src/models/ipc.rs` (`StartAutomator` / `StopAutomator`), `src/engine/mod.rs`, `src/input/recorder.rs`, `resources/`, `README.md`, `GEMINI.md`, and `.github/workflows/build.yml`.
- Updated `.github/workflows/build.yml` to emit only `Roblox-Automator-v<version>.zip` containing `Roblox-Automator-v<version>/roblox-automator.exe` (unversioned `.exe` filename).
- Redesigned `.stats-ribbon` (`resources/index.html`, `resources/styles.css`, `resources/app.js`) into `Automator` (displaying live uptime timer in `#pulseLabel` when running, plus window/rejoin counts) and `Next Scan` with muted `2px` top borders, plus 3 tiered integration cards: `Anti-AFK` (`.tier-1`), `Smart Click` (`.tier-2`), and `Macro` (`.tier-3` UI controls `#macroRecordBtn`, `#macroWindowSelect`, green `#macroPlayBtn`, `#macroClearBtn`).
- Enlarged `.brand-title` (`Roblox Watcher` next to header icon) to `20px`.
- Increased UI typography scale across `resources/styles.css`, `resources/index.html`, and `resources/app.js` (header, buttons, `.stats-ribbon`, `.card` overlays/footers, `.logs-console`, and settings modal).

### Removed
- Removed `Application Title` (`#cfgAppTitle`) input from the Global Settings modal (`resources/index.html`, `resources/app.js`).

---

## [0.1.0] - 2026-11-27

### Changed
- **Unified Macro Replay Delay (`Config.macro_delay_seconds`, `InstanceCard.pending_macro_secs`, `src/engine/monitor.rs`, `src/engine/snapshot.rs`, `resources/index.html`, `resources/app.js`)**: replaced separate `macro_replay_on_reconnect` / `macro_replay_on_event` flags and blocking `1500ms` sleep with a single configurable non-blocking **`macro_delay_seconds`** setting (default `30s`, range `0–120s`). When Smart Click is enabled, the macro schedules after the event icon click (skipping post-reconnect); when Smart Click is disabled, it schedules after the Reconnect click. Displays a live `Macro: Ns` countdown in each waiting window's `.card-footer` (temporarily replacing `Restarts: N`).

### Added
- Core modular architecture: `src/window/` (`Win32WindowService`), `src/capture/` (`Win32CaptureService` via `PrintWindow` `PW_RENDERFULLCONTENT`), `src/ocr/` (`WindowsMediaOcrService`), `src/input/` (`Win32InputService` with `INPUT_LOCK` and `ForegroundAndCursorGuard`), `src/engine/` (`EngineController`, `EngineWorker`, `InstanceTracker`, `Classifier`, `IconTracer`), `src/power.rs` (`SetThreadExecutionState`), `src/storage.rs`, and `src/ui/` (`tao` + `wry` WebView2).
- Single-instance Windows Named Mutex (`Global\RobloxWatcher_Mutex`) in `src/main.rs`.
- GitHub Actions CI/CD workflow (`.github/workflows/build.yml`) and version bump scripts (`bump.ps1`, `bump.sh`).
- `README.md` (`docs/images/dashboard.png` screenshot path): added end-user documentation covering auto-reconnect, 20-minute Anti-AFK kick prevention, TinyTask compatibility, and quick-start usage without mixing assets into `resources/`.
- `InstanceCard.reconnect_crop_base64` (`src/models/state.rs`) and `InstanceTracker.reconnect_crop_base64` (`src/engine/scheduler.rs`): captures `40px` radius JPEG crops via `encode_point_crop_base64` around `btn.click_point()`, logs via `BoundedLogQueue::push_with_icon`, and renders `.card-thumb .reconnect-crop-overlay` (`44Ă—44`, `--rose-500` border) in `resources/app.js` / `resources/styles.css`.
- `BoundedLogQueue::new_with_file` & `export_jsonl` (`src/models/state.rs`), `UiCommand::ExportLogsJsonl` / `UiEvent::LogsJsonlExported` (`src/models/ipc.rs`): persists structured JSONL logs (`timestamp`, `level`, `instanceId`, `message`, `iconBase64`) to `roblox-watcher.jsonl` and streams export to `#downloadLogsBtn` in `resources/app.js`.
- `InstanceCard.event_crop_base64` (`src/models/state.rs`) and `.card-thumb .event-crop-overlay` (`resources/styles.css`, `resources/app.js`): overlays a `44Ă—44` crop centered on the traced event target point.
- Console scroll-lock in `resources/app.js` (`logsPaused`, `#resumeLogsBtn` `.btn-resume`) to pause DOM updates when scrolled away from bottom.
- Single-row 5-box `.stats-ribbon` (`resources/index.html`, `resources/styles.css`, `resources/app.js`) combining `Session` (`#sessionUptime`, `#activeWinsCount`, `#activeWinsUnit`), `Next Scan` inline stepper (`#scanUpBtn`/`#scanDownBtn`), `Anti-AFK Keep-Alive` inline stepper (`#afkUpBtn`/`#afkDownBtn`), and `Event Icon Text` toggle/input (`#ribbonEventEnabled`, `#ribbonEventKeywords`).
- Externalized `Config` schema v2 (`src/models/config.rs`) with `target_process_names`, `fallback_window_title`, `ui_strings`, `disconnect_keywords`, `reconnect_button_phrases`, `ignore_phrases`, `event_target_keywords`, validation, and `schema_version` migration in `src/storage.rs`.
- WebView2 runtime check (`src/ui/webview.rs`), offline bundled assets (`resources/index.html`, `resources/styles.css`, `resources/app.js`) with strict CSP, and `OcrProvider` multi-language reconnect phrase matching (`src/engine/classifier.rs`, `src/models/config.rs`).
- `Win32InputService` (`src/input/mod.rs`) hardware scancode `0x0039` spacebar dispatch with `PostMessage` dual-dispatch, 140ms hold / 150ms post-jump dwell, and foreground verification.

### Fixed
- `StorageService` (`src/storage.rs`): removed stale `.json.tmp` before writing, included the target path in `Failed to write temp config` errors, and automatically fell back to `%LOCALAPPDATA%\RobloxAutomator\config.json` in `save_config`/`load_config` if the portable/executable directory is not writable (e.g. `Program Files`, unextracted zip temp paths, or Controlled Folder Access).
- `EngineWorker::capture_idle_thumbnails` (`src/engine/mod.rs`): captures initial thumbnails on startup (`force_refresh = false`) and refreshes changed frames every `10s` while idle (`force_refresh = true`, skipping unchanged `frame_hash`).
- Balanced preview grid & fixed window geometry (`resources/app.js`, `resources/styles.css`, `src/ui/mod.rs`):
  - Dynamic `--grid-cols` (`1â€“4` â†’ `N`, `5â€“6` or `9` â†’ `3`, `7â€“8`/`10+` â†’ `4`) and `data-rows` with row-aware `.card-thumb` `max-height` (`165px` / `120px` / `105px`).
  - Removed `.grid-scroll` `max-height` / `overflow-y: auto` so the preview grid stays visible at all times while `.logs-panel` (`min-height: 110px`) scrolls internally.
  - Locked `WindowBuilder` width to `1040.0` (`min_inner_size` `1040Ă—520`, `max_inner_size` `1040Ă—4096`).
- Config defaults (`src/models/config.rs`): `check_interval_seconds` = `15.0`, `ui_refresh_interval_ms` = `2000` (exposed in seconds in UI), removed PID/instanceId labels from preview cards and console output.
- Rebranded UI/assets (`Cargo.toml`, `resources/index.html`, `resources/app_icon.png`, `src/ui/mod.rs`) to `Roblox Watcher`, removed `Scan`, `Diagnostics`, `Target Place ID`, and `tray-icon` integration.

### Fixed
- `.card-error-line` overlay (`resources/app.js`, `resources/styles.css`): moved inside `.card-thumb` (`position: absolute; bottom: 0`) with `.card-thumb.has-error` shifting bottom overlays up to `24px`, keeping `.card` height invariant across states.
- `Classifier::find_reconnect_button` (`src/engine/classifier.rs`) & `OcrProvider::scan_region_upscaled` (`src/ocr/mod.rs`, `src/engine/mod.rs`):
  - Scores exact button-label matches and shorter lines above longer error body sentences, narrows `bounding_box` and `target_point` to the matched contiguous `word_boxes` span (preventing midpoint clicks on merged `"Cancel Retry"` / `"OpuĹ›Ä‡ PoĹ‚Ä…cz ponownie"` lines).
  - Runs a `1.5xâ€“2.5x` `CatmullRom` upscaled OCR pass on `NormalizedRect(0.15, 0.15, 0.85, 0.90)` when `disconnect_match.is_some()` and 1x `scan_frame` misses the button.
- `Classifier::find_event_target` & `IconTracer` (`src/engine/classifier.rs`, `src/engine/tracer.rs`, `src/ocr/mod.rs`):
  - Isolated matched keyword `word_boxes`, added bottom-up row-gap isolation in `IconTracer`, capped sidebar upscale at `2200px`, added luminance thresholding (`lum >= 180`) in `scan_left_sidebar_high_contrast`, and added fuzzy sliding-window matching (`edit_distance <= 2`).
- Coordinate mapping in `src/engine/mod.rs` and `Win32CaptureService` (`src/capture/mod.rs`) for window-relative click dispatch and aspect-ratio preserved thumbnails.













