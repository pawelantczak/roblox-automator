pub mod classifier;
pub mod constants;
pub mod scheduler;
pub mod tracer;

mod commands;
mod controller;
mod macro_runner;
mod monitor;
mod snapshot;

pub use controller::{EngineController, EngineHandle, UiEventSink};

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::Receiver;
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

use crate::capture::ScreenCapture;
use crate::engine::scheduler::InstanceTracker;
use crate::input::InputAutomation;
use crate::models::{BoundedLogQueue, Config, EngineMetrics, InstanceId, LogLevel, UiCommand};
use crate::ocr::OcrProvider;
use crate::power::PowerService;
use crate::window::WindowDiscovery;

pub(super) struct EngineWorker {
    pub(super) config: Config,
    pub(super) window_svc: Arc<dyn WindowDiscovery>,
    pub(super) capture_svc: Arc<dyn ScreenCapture>,
    pub(super) ocr_svc: Arc<dyn OcrProvider>,
    pub(super) input_svc: Arc<dyn InputAutomation>,
    pub(super) ui_sink: Arc<dyn UiEventSink>,
    pub(super) is_running_flag: Arc<AtomicBool>,
    pub(super) shutdown_flag: Arc<AtomicBool>,
    pub(super) cmd_rx: Receiver<UiCommand>,
    pub(super) trackers: HashMap<InstanceId, InstanceTracker>,
    pub(super) ordered_ids: Vec<InstanceId>,
    pub(super) logs: BoundedLogQueue,
    pub(super) metrics: EngineMetrics,
    pub(super) global_afk_deadline: Option<Instant>,
    pub(super) next_scan_deadline: Option<Instant>,
    pub(super) session_started_at: Option<Instant>,
    pub(super) macro_recorder: Option<crate::input::recorder::MacroRecorderHandle>,
    pub(super) macro_player: Option<(Arc<AtomicBool>, thread::JoinHandle<()>)>,
    pub(super) active_macro_instance_id: Option<InstanceId>,
    pub(super) ui_dirty: bool,
}

impl EngineWorker {
    #[allow(clippy::too_many_arguments)]
    pub(super) fn new(
        config: Config,
        window_svc: Arc<dyn WindowDiscovery>,
        capture_svc: Arc<dyn ScreenCapture>,
        ocr_svc: Arc<dyn OcrProvider>,
        input_svc: Arc<dyn InputAutomation>,
        ui_sink: Arc<dyn UiEventSink>,
        is_running_flag: Arc<AtomicBool>,
        shutdown_flag: Arc<AtomicBool>,
        cmd_rx: Receiver<UiCommand>,
    ) -> Self {
        #[cfg(not(test))]
        let mut logs = BoundedLogQueue::new_with_file(
            200,
            crate::storage::StorageService::log_path(),
        );
        #[cfg(test)]
        let mut logs = BoundedLogQueue::new(200);
        logs.push_with_config(
            LogLevel::Info,
            None,
            "Initialized Roblox Automator worker engine.",
            &config,
        );
        Self {
            config,
            window_svc,
            capture_svc,
            ocr_svc,
            input_svc,
            ui_sink,
            is_running_flag,
            shutdown_flag,
            cmd_rx,
            trackers: HashMap::new(),
            ordered_ids: Vec::new(),
            logs,
            metrics: EngineMetrics::default(),
            global_afk_deadline: None,
            next_scan_deadline: None,
            session_started_at: None,
            macro_recorder: None,
            macro_player: None,
            active_macro_instance_id: None,
            ui_dirty: true,
        }
    }

    pub(super) fn run(&mut self) {
        let now = Instant::now();
        // Perform initial passive discovery and thumbnail capture on startup so UI shows previews immediately.
        let initial_windows = self.discover_and_sync_windows(now, false);
        self.capture_idle_thumbnails(&initial_windows, false);
        self.emit_snapshot(now);

        let mut next_idle_discovery_deadline = now + Duration::from_secs(3);
        let mut next_idle_thumb_refresh_deadline = now + Duration::from_secs(10);
        let mut next_ui_deadline = now + Duration::from_millis(self.config.ui_refresh_interval_ms);

        while !self.shutdown_flag.load(Ordering::Relaxed) {
            self.drain_commands();
            if self.shutdown_flag.load(Ordering::Relaxed) {
                break;
            }

            let now = Instant::now();
            self.poll_macro_recorder(now);
            self.poll_macro_player(now);
            let running = self.is_running_flag.load(Ordering::SeqCst);

            if running {
                let scan_due = Self::effective_scan_deadline(self.next_scan_deadline, &self.trackers)
                    .map(|d| now >= d)
                    .unwrap_or(true);
                if scan_due {
                    self.run_monitoring_cycle(now);
                    self.next_scan_deadline = Some(
                        Instant::now()
                            + Duration::from_secs_f64(self.config.check_interval_seconds),
                    );
                    self.ui_dirty = true;
                }
            } else if now >= next_idle_discovery_deadline {
                // While stopped, skip OCR/automation completely; keep window list fresh and occasionally refresh thumbnails.
                let windows = self.discover_and_sync_windows(now, false);
                let refresh_thumbs = now >= next_idle_thumb_refresh_deadline;
                self.capture_idle_thumbnails(&windows, refresh_thumbs);
                next_idle_discovery_deadline = Instant::now() + Duration::from_secs(3);
                if refresh_thumbs {
                    next_idle_thumb_refresh_deadline = Instant::now() + Duration::from_secs(10);
                }
            }

            if now >= next_ui_deadline {
                if self.ui_dirty || running {
                    self.emit_snapshot(now);
                    self.ui_dirty = false;
                }
                next_ui_deadline =
                    Instant::now() + Duration::from_millis(self.config.ui_refresh_interval_ms);
            }

            thread::sleep(Duration::from_millis(50));
        }

        if self.is_running_flag.swap(false, Ordering::SeqCst) {
            PowerService::disable_sleep_prevention();
        }
    }

    pub(super) fn effective_scan_deadline(
        next_scan: Option<Instant>,
        trackers: &HashMap<InstanceId, InstanceTracker>,
    ) -> Option<Instant> {
        let earliest_macro = trackers
            .values()
            .filter(|t| !t.keep_alive_only)
            .filter_map(|t| t.pending_macro_replay_at)
            .min();
        match (next_scan, earliest_macro) {
            (Some(s), Some(m)) => Some(s.min(m)),
            (s, m) => s.or(m),
        }
    }
}

#[cfg(test)]
mod tests;
