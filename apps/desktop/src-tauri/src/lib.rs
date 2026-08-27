mod capture;
mod drawing;
mod export;
mod monitors;
mod network;
mod overlay;
mod protocol;
mod sessions;
mod state;
mod tray;

use state::{AppSnapshot, AppState};
use tauri::Manager;

#[tauri::command]
fn get_snapshot(state: tauri::State<AppState>) -> AppSnapshot {
    state.snapshot()
}

#[tauri::command]
fn set_monitor(state: tauri::State<AppState>, id: String) {
    state.set_monitor(id);
    tray::refresh(&state);
}

#[tauri::command]
fn disconnect_tablet(state: tauri::State<AppState>) {
    state.next_epoch();
    state.set_disconnected();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,riscomyscreen_desktop=debug".into()),
        )
        .init();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let state = AppState::new();
            state.set_handle(app.handle().clone());
            state.ensure_monitor_selection();
            tray::setup(app, &state)?;
            overlay::start(state.clone());

            let network_state = state.clone();
            let capture_state = state.clone();
            tauri::async_runtime::spawn(async move {
                network::run(network_state).await;
            });
            tauri::async_runtime::spawn(async move {
                capture::run(capture_state).await;
            });

            app.manage(state);

            if let Some(window) = app.get_webview_window("main") {
                let window_clone = window.clone();
                window.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = window_clone.hide();
                        let _ = window_clone.set_skip_taskbar(true);
                    }
                });
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_snapshot,
            set_monitor,
            disconnect_tablet
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o RiscoMyScreen");
}
