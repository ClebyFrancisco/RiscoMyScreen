use serde::Serialize;
use xcap::Monitor;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub id: String,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
    pub is_primary: bool,
}

pub fn list_monitors() -> Vec<MonitorInfo> {
    match Monitor::all() {
        Ok(monitors) => monitors
            .iter()
            .enumerate()
            .map(|(index, monitor)| to_info(index, monitor))
            .collect(),
        Err(err) => {
            tracing::warn!("falha ao enumerar monitores: {err}");
            Vec::new()
        }
    }
}

pub fn find_monitor(id: &str) -> Option<Monitor> {
    let monitors = Monitor::all().ok()?;
    monitors.into_iter().enumerate().find_map(|(index, monitor)| {
        let info = to_info(index, &monitor);
        if info.id == id {
            Some(monitor)
        } else {
            None
        }
    })
}

fn to_info(index: usize, monitor: &Monitor) -> MonitorInfo {
    let name = monitor_name(monitor, index);
    let x = monitor.x().unwrap_or(0);
    let y = monitor.y().unwrap_or(0);
    let width = monitor.width().unwrap_or(0);
    let height = monitor.height().unwrap_or(0);
    let is_primary = monitor.is_primary().unwrap_or(false);
    MonitorInfo {
        id: format!("{name}:{x}:{y}"),
        name,
        width,
        height,
        x,
        y,
        is_primary,
    }
}

fn monitor_name(monitor: &Monitor, index: usize) -> String {
    monitor
        .name()
        .ok()
        .filter(|n| !n.trim().is_empty())
        .unwrap_or_else(|| format!("Monitor {}", index + 1))
}
