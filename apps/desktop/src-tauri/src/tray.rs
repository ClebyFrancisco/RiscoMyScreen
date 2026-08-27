use std::sync::Mutex;

use tauri::menu::{CheckMenuItem, Menu, MenuBuilder, MenuItem, SubmenuBuilder};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager};

use crate::monitors;
use crate::state::AppState;

static TRAY_MENU_REV: Mutex<u64> = Mutex::new(0);

pub fn setup(app: &tauri::App, state: &AppState) -> tauri::Result<()> {
    let menu = build_menu(app.handle(), state)?;
    let tray = TrayIconBuilder::with_id("riscomyscreen")
        .tooltip("RiscoMyScreen")
        .icon(app.default_window_icon().cloned().unwrap())
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| {
            let id = event.id.as_ref();
            match id {
                "settings" => show_settings(app),
                "disconnect" => {
                    if let Some(state) = app.try_state::<AppState>() {
                        state.next_epoch();
                        state.set_disconnected();
                    }
                }
                "quit" => {
                    app.exit(0);
                }
                other if other.starts_with("monitor:") => {
                    let monitor_id = other.trim_start_matches("monitor:");
                    if let Some(state) = app.try_state::<AppState>() {
                        state.set_monitor(monitor_id.to_string());
                    }
                }
                _ => {}
            }
        })
        .build(app)?;

    let _ = tray;
    Ok(())
}

pub fn refresh(state: &AppState) {
    let Some(handle) = state.inner.app_handle.lock().ok().and_then(|h| h.clone()) else {
        return;
    };
    if let Ok(menu) = build_menu(&handle, state) {
        if let Some(tray) = handle.tray_by_id("riscomyscreen") {
            let _ = tray.set_menu(Some(menu));
        }
        let status = state.inner.connection.lock().ok().map(|c| c.status.clone());
        let tooltip = match status.as_deref() {
            Some("connected") => "RiscoMyScreen — tablet conectado",
            _ => "RiscoMyScreen — aguardando tablet",
        };
        if let Some(tray) = handle.tray_by_id("riscomyscreen") {
            let _ = tray.set_tooltip(Some(tooltip));
        }
    }
    if let Ok(mut rev) = TRAY_MENU_REV.lock() {
        *rev += 1;
    }
}

fn build_menu(app: &AppHandle, state: &AppState) -> tauri::Result<Menu<tauri::Wry>> {
    let snapshot = state.snapshot();
    let status_label = match snapshot.tablet_name.as_deref() {
        Some(name) if snapshot.status == "connected" => format!("● Conectado — {name}"),
        _ => "● Aguardando tablet".into(),
    };
    let status = MenuItem::with_id(app, "status", status_label, false, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Configurações", true, None::<&str>)?;
    let disconnect = MenuItem::with_id(
        app,
        "disconnect",
        "Desconectar tablet",
        snapshot.status == "connected",
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", "Sair", true, None::<&str>)?;

    let monitors = monitors::list_monitors();
    let mut monitor_items: Vec<CheckMenuItem<tauri::Wry>> = Vec::new();
    for (index, monitor) in monitors.iter().enumerate() {
        let label = format!(
            "{} — {}×{}",
            display_monitor_name(monitor, index),
            monitor.width,
            monitor.height
        );
        let item = CheckMenuItem::with_id(
            app,
            format!("monitor:{}", monitor.id),
            label,
            true,
            monitor.id == snapshot.selected_monitor_id,
            None::<&str>,
        )?;
        monitor_items.push(item);
    }

    let empty_monitor = MenuItem::with_id(
        app,
        "no-monitor",
        "Nenhum monitor",
        false,
        None::<&str>,
    )?;

    let mut monitors_menu = SubmenuBuilder::new(app, "Monitor");
    if monitor_items.is_empty() {
        monitors_menu = monitors_menu.item(&empty_monitor);
    } else {
        for item in &monitor_items {
            monitors_menu = monitors_menu.item(item);
        }
    }
    let monitor_submenu = monitors_menu.build()?;

    MenuBuilder::new(app)
        .item(&status)
        .separator()
        .item(&monitor_submenu)
        .separator()
        .item(&settings)
        .item(&disconnect)
        .separator()
        .item(&quit)
        .build()
}

fn display_monitor_name(monitor: &crate::monitors::MonitorInfo, index: usize) -> String {
    if monitor.is_primary {
        format!("Monitor {} (principal)", index + 1)
    } else {
        format!("Monitor {}", index + 1)
    }
}

pub fn show_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_skip_taskbar(false);
        let _ = window.show();
        let _ = window.set_focus();
    }
}
