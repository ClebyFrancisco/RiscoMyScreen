use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tauri::Emitter;
use tokio::sync::broadcast;

use crate::drawing::DrawingState;
use crate::monitors::{self, MonitorInfo};
use crate::overlay::OverlayHandle;
use crate::protocol::{
    DiscoverPayload, HelloPayload, ScreenInfoPayload, APP_VERSION, PROTOCOL_ID, SERVICE_NAME,
    WS_PORT,
};
use crate::sessions::Session;

#[derive(Clone)]
pub struct AppState {
    pub inner: Arc<Inner>,
}

pub struct Inner {
    pub device_name: String,
    pub os_name: String,
    pub drawing: Mutex<DrawingState>,
    #[allow(dead_code)]
    pub session: Mutex<Session>,
    pub connection: Mutex<ConnectionInfo>,
    pub selected_monitor_id: Mutex<String>,
    pub overlay: Mutex<Option<OverlayHandle>>,
    pub frame_tx: broadcast::Sender<String>,
    pub epoch: AtomicU64,
    pub running: AtomicBool,
    pub save_path: Mutex<PathBuf>,
    pub app_handle: Mutex<Option<tauri::AppHandle>>,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionInfo {
    pub status: String,
    pub tablet_name: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSnapshot {
    pub device_name: String,
    pub os_name: String,
    pub status: String,
    pub tablet_name: Option<String>,
    pub ip: Option<String>,
    pub port: u16,
    pub monitors: Vec<MonitorInfo>,
    pub selected_monitor_id: String,
    pub save_path: String,
}

impl AppState {
    pub fn new() -> Self {
        let (frame_tx, _) = broadcast::channel(4);
        let device_name = hostname::get()
            .map(|h| h.to_string_lossy().into_owned())
            .unwrap_or_else(|_| "PC".into());

        let save_path = dirs_save_path();

        Self {
            inner: Arc::new(Inner {
                device_name,
                os_name: os_label(),
                drawing: Mutex::new(DrawingState::default()),
                session: Mutex::new(Session::new()),
                connection: Mutex::new(ConnectionInfo {
                    status: "disconnected".into(),
                    tablet_name: None,
                }),
                selected_monitor_id: Mutex::new(String::new()),
                overlay: Mutex::new(None),
                frame_tx,
                epoch: AtomicU64::new(0),
                running: AtomicBool::new(true),
                save_path: Mutex::new(save_path),
                app_handle: Mutex::new(None),
            }),
        }
    }

    pub fn set_handle(&self, handle: tauri::AppHandle) {
        *self.inner.app_handle.lock().expect("handle") = Some(handle);
    }

    pub fn ensure_monitor_selection(&self) {
        let monitors = monitors::list_monitors();
        let mut selected = self.inner.selected_monitor_id.lock().expect("monitor id");
        if selected.is_empty()
            || !monitors.iter().any(|m| m.id == *selected)
        {
            if let Some(primary) = monitors.iter().find(|m| m.is_primary).or(monitors.first()) {
                *selected = primary.id.clone();
            }
        }
    }

    pub fn selected_monitor(&self) -> Option<MonitorInfo> {
        self.ensure_monitor_selection();
        let id = self.inner.selected_monitor_id.lock().expect("monitor id").clone();
        monitors::list_monitors().into_iter().find(|m| m.id == id)
    }

    pub fn set_monitor(&self, id: String) {
        *self.inner.selected_monitor_id.lock().expect("monitor id") = id;
        self.request_overlay_reposition();
        self.emit_snapshot();
    }

    pub fn lan_ip(&self) -> Option<String> {
        lan_ipv4()
    }

    pub fn hello_payload(&self) -> HelloPayload {
        HelloPayload {
            kind: "hello".into(),
            protocol: PROTOCOL_ID.into(),
            device_name: self.inner.device_name.clone(),
            device_type: "desktop".into(),
            app_version: APP_VERSION.into(),
            port: WS_PORT,
            os: Some(self.inner.os_name.clone()),
        }
    }

    pub fn discover_payload(&self) -> DiscoverPayload {
        DiscoverPayload {
            kind: "discover".into(),
            protocol: PROTOCOL_ID.into(),
            device_name: self.inner.device_name.clone(),
            service: SERVICE_NAME.into(),
            port: WS_PORT,
            version: APP_VERSION.into(),
            ip: self.lan_ip(),
            os: Some(self.inner.os_name.clone()),
        }
    }

    pub fn screen_info_payload(&self) -> Option<ScreenInfoPayload> {
        self.selected_monitor().map(|m| ScreenInfoPayload {
            kind: "screen_info",
            monitor_id: m.id,
            width: m.width,
            height: m.height,
            aspect_ratio: m.width as f64 / m.height.max(1) as f64,
        })
    }

    pub fn snapshot(&self) -> AppSnapshot {
        self.ensure_monitor_selection();
        let connection = self.inner.connection.lock().expect("connection").clone();
        AppSnapshot {
            device_name: self.inner.device_name.clone(),
            os_name: self.inner.os_name.clone(),
            status: connection.status,
            tablet_name: connection.tablet_name,
            ip: self.lan_ip(),
            port: WS_PORT,
            monitors: monitors::list_monitors(),
            selected_monitor_id: self.inner.selected_monitor_id.lock().expect("id").clone(),
            save_path: self
                .inner
                .save_path
                .lock()
                .expect("path")
                .to_string_lossy()
                .into_owned(),
        }
    }

    pub fn set_connected(&self, tablet_name: Option<String>) {
        {
            let mut conn = self.inner.connection.lock().expect("connection");
            conn.status = "connected".into();
            conn.tablet_name = tablet_name;
        }
        self.emit_snapshot();
        crate::tray::refresh(self);
    }

    pub fn set_disconnected(&self) {
        {
            let mut conn = self.inner.connection.lock().expect("connection");
            conn.status = "disconnected".into();
            conn.tablet_name = None;
        }
        self.emit_snapshot();
        crate::tray::refresh(self);
    }

    pub fn is_connected(&self) -> bool {
        self.inner
            .connection
            .lock()
            .expect("connection")
            .status
            == "connected"
    }

    pub fn next_epoch(&self) -> u64 {
        self.inner.epoch.fetch_add(1, Ordering::SeqCst) + 1
    }

    pub fn current_epoch(&self) -> u64 {
        self.inner.epoch.load(Ordering::SeqCst)
    }

    pub fn request_overlay_redraw(&self) {
        if let Some(handle) = self.inner.overlay.lock().expect("overlay").clone() {
            handle.request_redraw();
        }
    }

    pub fn request_overlay_reposition(&self) {
        if let Some(handle) = self.inner.overlay.lock().expect("overlay").clone() {
            handle.request_reposition();
        }
    }

    pub fn emit_snapshot(&self) {
        if let Some(handle) = self.inner.app_handle.lock().expect("handle").clone() {
            let _ = handle.emit("status-changed", self.snapshot());
        }
    }
}

fn os_label() -> String {
    let version = os_info_fallback();
    format!("Windows {version}")
}

fn os_info_fallback() -> &'static str {
    // Enough for the tray/settings label in the MVP.
    if cfg!(target_os = "windows") {
        "10+"
    } else {
        ""
    }
}

fn dirs_save_path() -> PathBuf {
    let mut path = std::env::var_os("USERPROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    path.push("Documents");
    path.push("RiscoMyScreen");
    path
}

pub fn lan_ipv4() -> Option<String> {
    let Ok(ifaces) = local_ip_address::list_afinet_netifas() else {
        return local_ip_address::local_ip().ok().map(|ip| ip.to_string());
    };

    let mut fallback = None;
    for (name, ip) in ifaces {
        let std::net::IpAddr::V4(v4) = ip else {
            continue;
        };
        let o = v4.octets();
        let private = o[0] == 10
            || (o[0] == 172 && (16..=31).contains(&o[1]))
            || (o[0] == 192 && o[1] == 168);
        if !private {
            continue;
        }
        let lower = name.to_lowercase();
        let virtual_adapter = lower.contains("virtual")
            || lower.contains("vbox")
            || lower.contains("vmware")
            || lower.contains("vethernet")
            || lower.contains("hyper-v")
            || lower.contains("loopback");
        if virtual_adapter {
            fallback.get_or_insert(v4.to_string());
            continue;
        }
        return Some(v4.to_string());
    }
    fallback.or_else(|| local_ip_address::local_ip().ok().map(|ip| ip.to_string()))
}
