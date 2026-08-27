use std::net::SocketAddr;
use std::time::Duration;

use axum::extract::ws::{Message, WebSocket};
use axum::extract::{State, WebSocketUpgrade};
use axum::response::IntoResponse;
use axum::routing::get;
use axum::{Json, Router};
use serde_json::Value;
use tokio::net::UdpSocket;

use crate::protocol::{
    ConnectEvent, EraseEvent, PageCommand, PointerEvent, SelectEvent, StrokeUpdate, PROTOCOL_ID,
    UDP_DISCOVERY_PORT, WS_PORT,
};
use crate::state::AppState;

pub async fn run(state: AppState) {
    let udp_state = state.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(err) = run_udp(udp_state).await {
            tracing::error!("udp discovery: {err:#}");
        }
    });

    if let Err(err) = run_http(state).await {
        tracing::error!("http/ws: {err:#}");
    }
}

async fn run_http(state: AppState) -> anyhow::Result<()> {
    let app = Router::new()
        .route("/hello", get(hello))
        .route("/ws", get(ws_upgrade))
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], WS_PORT));
    tracing::info!("servidor LAN em {addr}");
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}

async fn hello(State(state): State<AppState>) -> Json<Value> {
    Json(serde_json::to_value(state.hello_payload()).unwrap_or(Value::Null))
}

async fn ws_upgrade(ws: WebSocketUpgrade, State(state): State<AppState>) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, state))
}

async fn handle_socket(mut socket: WebSocket, state: AppState) {
    let epoch = state.next_epoch();
    tracing::info!("tablet conectado (epoch {epoch})");

    if let Ok(text) = serde_json::to_string(&state.hello_payload()) {
        let _ = socket.send(Message::text(text)).await;
    }
    if let Some(info) = state.screen_info_payload() {
        if let Ok(text) = serde_json::to_string(&info) {
            let _ = socket.send(Message::text(text)).await;
        }
    }

    let mut frames = state.inner.frame_tx.subscribe();
    state.set_connected(None);
    let mut ping = tokio::time::interval(Duration::from_secs(4));

    loop {
        if state.current_epoch() != epoch {
            tracing::info!("substituindo conexão anterior");
            break;
        }

        tokio::select! {
            incoming = socket.recv() => {
                match incoming {
                    Some(Ok(Message::Text(text))) => {
                        handle_text(&state, &mut socket, text.as_str()).await;
                    }
                    Some(Ok(Message::Ping(payload))) => {
                        let _ = socket.send(Message::Pong(payload)).await;
                    }
                    Some(Ok(Message::Close(_))) | None => break,
                    Some(Err(err)) => {
                        tracing::warn!("ws recv: {err}");
                        break;
                    }
                    _ => {}
                }
            }
            frame = frames.recv() => {
                match frame {
                    Ok(text) => {
                        if socket.send(Message::text(text)).await.is_err() {
                            break;
                        }
                    }
                    Err(_) => {
                        frames = state.inner.frame_tx.subscribe();
                    }
                }
            }
            _ = ping.tick() => {
                let payload = serde_json::json!({
                    "type": "ping",
                    "timestamp": now_ms(),
                });
                if socket.send(Message::text(payload.to_string())).await.is_err() {
                    break;
                }
            }
        }
    }

    if state.current_epoch() == epoch {
        state.set_disconnected();
    }
    tracing::info!("websocket encerrado (epoch {epoch})");
}

async fn handle_text(state: &AppState, socket: &mut WebSocket, text: &str) {
    let Ok(value) = serde_json::from_str::<Value>(text) else {
        return;
    };
    let Some(kind) = value.get("type").and_then(|v| v.as_str()) else {
        return;
    };

    match kind {
        "hello" | "connect" => {
            if let Ok(connect) = serde_json::from_value::<ConnectEvent>(value.clone()) {
                if connect
                    .protocol
                    .as_deref()
                    .is_some_and(|p| p != PROTOCOL_ID)
                {
                    let err = serde_json::json!({
                        "type": "error",
                        "code": "protocol_mismatch",
                        "message": "Versão de protocolo incompatível. Atualize os dois aplicativos."
                    });
                    let _ = socket.send(Message::text(err.to_string())).await;
                    return;
                }
                state.set_connected(Some(connect.device_name));
            } else if let Some(name) = value.get("deviceName").and_then(|v| v.as_str()) {
                state.set_connected(Some(name.to_string()));
            }
        }
        "pointer_down" | "pointer_move" | "pointer_up" => {
            if let Ok(event) = serde_json::from_value::<PointerEvent>(value) {
                apply_pointer(state, event);
            }
        }
        "erase" => {
            if let Ok(event) = serde_json::from_value::<EraseEvent>(value) {
                if let Ok(mut drawing) = state.inner.drawing.lock() {
                    drawing.erase_stroke(&event.page_id, &event.stroke_id);
                }
                state.request_overlay_redraw();
            }
        }
        "clear" => {
            let page_id = value
                .get("pageId")
                .and_then(|v| v.as_str())
                .map(str::to_string);
            if let Ok(mut drawing) = state.inner.drawing.lock() {
                let id = page_id.unwrap_or_else(|| drawing.current_page_id.clone());
                drawing.clear_page(&id);
            }
            state.request_overlay_redraw();
        }
        "new_page" => {
            if let Ok(command) = serde_json::from_value::<PageCommand>(value) {
                if let Ok(mut drawing) = state.inner.drawing.lock() {
                    drawing.new_page(command.page_id);
                }
                state.request_overlay_redraw();
            }
        }
        "change_page" => {
            if let Ok(command) = serde_json::from_value::<PageCommand>(value) {
                if let Ok(mut drawing) = state.inner.drawing.lock() {
                    drawing.change_page(command.page_id);
                }
                state.request_overlay_redraw();
            }
        }
        "select" => {
            if let Ok(event) = serde_json::from_value::<SelectEvent>(value) {
                if let Ok(mut drawing) = state.inner.drawing.lock() {
                    drawing.select_stroke(&event.page_id, event.stroke_id);
                }
                state.request_overlay_redraw();
            }
        }
        "stroke" => {
            if let Ok(update) = serde_json::from_value::<StrokeUpdate>(value) {
                let points = update.points.into_iter().map(|p| (p.x, p.y)).collect();
                if let Ok(mut drawing) = state.inner.drawing.lock() {
                    drawing.replace_stroke(
                        update.page_id,
                        update.stroke_id,
                        update.color,
                        update.width,
                        points,
                    );
                }
                state.request_overlay_redraw();
            }
        }
        "save" => {
            let page_id = value
                .get("pageId")
                .and_then(|v| v.as_str())
                .unwrap_or(crate::protocol::DEFAULT_PAGE_ID)
                .to_string();
            let export_state = state.clone();
            let result =
                tokio::task::spawn_blocking(move || crate::export::save_page_png(&export_state, &page_id))
                    .await;
            match result {
                Ok(Ok(path)) => {
                    let payload = serde_json::json!({ "type": "saved", "path": path });
                    let _ = socket.send(Message::text(payload.to_string())).await;
                }
                Ok(Err(err)) => {
                    let payload = serde_json::json!({
                        "type": "error",
                        "code": "save",
                        "message": format!("Não foi possível salvar o PNG. ({err})")
                    });
                    let _ = socket.send(Message::text(payload.to_string())).await;
                }
                Err(err) => {
                    let payload = serde_json::json!({
                        "type": "error",
                        "code": "save",
                        "message": format!("Não foi possível salvar o PNG. ({err})")
                    });
                    let _ = socket.send(Message::text(payload.to_string())).await;
                }
            }
        }
        "ping" => {
            let pong = serde_json::json!({ "type": "pong", "timestamp": now_ms() });
            let _ = socket.send(Message::text(pong.to_string())).await;
        }
        "pong" => {}
        "disconnect" => {}
        _ => {}
    }
}

fn apply_pointer(state: &AppState, event: PointerEvent) {
    let x = event.x.clamp(0.0, 1.0);
    let y = event.y.clamp(0.0, 1.0);
    if let Ok(mut drawing) = state.inner.drawing.lock() {
        match event.kind.as_str() {
            "pointer_down" => drawing.pointer_down(
                event.page_id,
                event.stroke_id,
                event.color,
                event.width,
                x,
                y,
            ),
            "pointer_move" => drawing.pointer_move(&event.page_id, &event.stroke_id, x, y),
            "pointer_up" => drawing.pointer_up(&event.page_id, &event.stroke_id, x, y),
            _ => {}
        }
    }
    state.request_overlay_redraw();
}

async fn run_udp(state: AppState) -> anyhow::Result<()> {
    let socket = UdpSocket::bind(("0.0.0.0", UDP_DISCOVERY_PORT)).await?;
    socket.set_broadcast(true)?;
    let mut buf = [0u8; 2048];
    let mut interval = tokio::time::interval(Duration::from_secs(1));
    tracing::info!("beacon UDP na porta {UDP_DISCOVERY_PORT}");

    loop {
        tokio::select! {
            _ = interval.tick() => {
                if let Ok(payload) = serde_json::to_vec(&state.discover_payload()) {
                    let _ = socket.send_to(&payload, ("255.255.255.255", UDP_DISCOVERY_PORT)).await;
                }
            }
            result = socket.recv_from(&mut buf) => {
                let Ok((n, addr)) = result else { continue };
                if n == 0 {
                    continue;
                }
                if let Some(local) = state.lan_ip() {
                    if addr.ip().to_string() == local {
                        continue;
                    }
                }
                if let Ok(payload) = serde_json::to_vec(&state.discover_payload()) {
                    let _ = socket.send_to(&payload, addr).await;
                }
            }
        }
    }
}

fn now_ms() -> u128 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}
