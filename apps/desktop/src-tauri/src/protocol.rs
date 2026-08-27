use serde::{Deserialize, Serialize};

pub const PROTOCOL_ID: &str = "RISCOSCREEN/1";
pub const APP_VERSION: &str = "0.1.0";
pub const SERVICE_NAME: &str = "RiscoMyScreen";
pub const WS_PORT: u16 = 45678;
pub const UDP_DISCOVERY_PORT: u16 = 45679;
pub const FRAME_MAX_EDGE: u32 = 1280;
pub const FRAME_FPS: u32 = 8;
pub const JPEG_QUALITY: u8 = 65;
pub const DEFAULT_PAGE_ID: &str = "page-1";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HelloPayload {
    #[serde(rename = "type")]
    pub kind: String,
    pub protocol: String,
    pub device_name: String,
    pub device_type: String,
    pub app_version: String,
    pub port: u16,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub os: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoverPayload {
    #[serde(rename = "type")]
    pub kind: String,
    pub protocol: String,
    pub device_name: String,
    pub service: String,
    pub port: u16,
    pub version: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ip: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub os: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[allow(dead_code)]
#[serde(rename_all = "camelCase")]
pub struct PointerEvent {
    #[serde(rename = "type")]
    pub kind: String,
    pub page_id: String,
    pub stroke_id: String,
    pub x: f64,
    pub y: f64,
    pub timestamp: f64,
    pub color: String,
    pub width: f64,
    pub tool: String,
    pub pointer_type: Option<String>,
    pub pressure: Option<f64>,
}

#[derive(Debug, Clone, Deserialize)]
#[allow(dead_code)]
#[serde(rename_all = "camelCase")]
pub struct ConnectEvent {
    pub protocol: Option<String>,
    pub device_name: String,
    pub device_type: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PageCommand {
    pub page_id: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EraseEvent {
    pub page_id: String,
    pub stroke_id: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SelectEvent {
    pub page_id: String,
    pub stroke_id: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct StrokePointPayload {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StrokeUpdate {
    pub page_id: String,
    pub stroke_id: String,
    pub color: String,
    pub width: f64,
    pub points: Vec<StrokePointPayload>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenInfoPayload {
    #[serde(rename = "type")]
    pub kind: &'static str,
    pub monitor_id: String,
    pub width: u32,
    pub height: u32,
    pub aspect_ratio: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ScreenFramePayload {
    #[serde(rename = "type")]
    pub kind: &'static str,
    pub width: u32,
    pub height: u32,
    pub mime: &'static str,
    pub data: String,
}

#[allow(dead_code)]
pub fn encode_frame(width: u32, height: u32, jpeg: &[u8]) -> Vec<u8> {
    let mut buf = Vec::with_capacity(12 + jpeg.len());
    buf.extend_from_slice(b"RSF1");
    buf.extend_from_slice(&width.to_le_bytes());
    buf.extend_from_slice(&height.to_le_bytes());
    buf.extend_from_slice(jpeg);
    buf
}

pub fn encode_frame_json(width: u32, height: u32, jpeg: &[u8]) -> String {
    use base64::Engine as _;
    let payload = ScreenFramePayload {
        kind: "screen_frame",
        width,
        height,
        mime: "image/jpeg",
        data: base64::engine::general_purpose::STANDARD.encode(jpeg),
    };
    serde_json::to_string(&payload).unwrap_or_default()
}
