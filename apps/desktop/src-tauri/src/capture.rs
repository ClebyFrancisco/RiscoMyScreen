use std::time::Duration;

use image::codecs::jpeg::JpegEncoder;
use image::{DynamicImage, ExtendedColorType};

use crate::monitors;
use crate::protocol::{encode_frame_json, FRAME_FPS, FRAME_MAX_EDGE, JPEG_QUALITY};
use crate::state::AppState;

pub async fn run(state: AppState) {
    let period = Duration::from_millis(1000 / FRAME_FPS as u64);
    let mut ticker = tokio::time::interval(period);
    ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    let mut fail_streak = 0u32;

    loop {
        ticker.tick().await;
        if !state.inner.running.load(std::sync::atomic::Ordering::Relaxed) {
            break;
        }
        if !state.is_connected() {
            continue;
        }
        if state.inner.frame_tx.receiver_count() == 0 {
            continue;
        }

        let Some(info) = state.selected_monitor() else {
            continue;
        };
        let id = info.id.clone();
        let captured = tokio::task::spawn_blocking(move || capture_jpeg(&id)).await;

        match captured {
            Ok(Ok((width, height, jpeg))) => {
                fail_streak = 0;
                let frame = encode_frame_json(width, height, &jpeg);
                let _ = state.inner.frame_tx.send(frame);
            }
            Ok(Err(err)) => {
                fail_streak = fail_streak.saturating_add(1);
                if fail_streak == 1 || fail_streak % 16 == 0 {
                    tracing::warn!("captura: {err:#}");
                    let payload = serde_json::json!({
                        "type": "error",
                        "code": "capture",
                        "message": format!(
                            "Não foi possível capturar a tela. No Windows, permita captura de tela para o RiscoMyScreen. ({err})"
                        ),
                    });
                    let _ = state.inner.frame_tx.send(payload.to_string());
                }
            }
            Err(err) => tracing::warn!("captura join: {err}"),
        }
    }
}

fn capture_jpeg(monitor_id: &str) -> anyhow::Result<(u32, u32, Vec<u8>)> {
    let monitor =
        monitors::find_monitor(monitor_id).ok_or_else(|| anyhow::anyhow!("monitor ausente"))?;
    let rgba = monitor.capture_image()?;
    let mut image = DynamicImage::ImageRgba8(rgba);
    let (w, h) = (image.width(), image.height());
    if w.max(h) > FRAME_MAX_EDGE {
        image = image.resize(FRAME_MAX_EDGE, FRAME_MAX_EDGE, image::imageops::FilterType::Triangle);
    }
    let rgb = image.to_rgb8();
    let mut jpeg = Vec::new();
    let mut encoder = JpegEncoder::new_with_quality(&mut jpeg, JPEG_QUALITY);
    encoder.encode(
        rgb.as_raw(),
        rgb.width(),
        rgb.height(),
        ExtendedColorType::Rgb8,
    )?;
    Ok((rgb.width(), rgb.height(), jpeg))
}
