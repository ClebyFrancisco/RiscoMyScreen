use image::{Rgba, RgbaImage};

use crate::drawing::{hex_to_rgb_u8, normalized_width_to_pixels, Stroke};
use crate::monitors;
use crate::state::AppState;

pub fn save_page_png(state: &AppState, page_id: &str) -> anyhow::Result<String> {
    let (strokes, page_number) = {
        let drawing = state.inner.drawing.lock().expect("drawing");
        let strokes: Vec<Stroke> = drawing.page_strokes(page_id).cloned().collect();
        let page_number = drawing.page_index(page_id) + 1;
        (strokes, page_number)
    };

    let monitor = state
        .selected_monitor()
        .ok_or_else(|| anyhow::anyhow!("monitor ausente"))?;
    let captured = monitors::find_monitor(&monitor.id)
        .ok_or_else(|| anyhow::anyhow!("monitor ausente"))?
        .capture_image()?;

    let mut image = captured;
    let (width, height) = (image.width(), image.height());
    for stroke in &strokes {
        rasterize_stroke(&mut image, stroke, width, height);
    }

    let dir = state.inner.save_path.lock().expect("path").clone();
    std::fs::create_dir_all(&dir)?;
    let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S");
    let filename = format!("RiscoMyScreen-{stamp}-page-{page_number}.png");
    let path = dir.join(&filename);
    image.save(&path)?;
    Ok(path.to_string_lossy().into_owned())
}

fn rasterize_stroke(image: &mut RgbaImage, stroke: &Stroke, width: u32, height: u32) {
    if stroke.points.is_empty() {
        return;
    }
    let (r, g, b) = hex_to_rgb_u8(&stroke.color);
    let color = Rgba([r, g, b, 255]);
    let radius = (normalized_width_to_pixels(stroke.width, width, height) / 2.0).max(1.0);

    let to_px = |point: (f64, f64)| -> (f32, f32) {
        (point.0 as f32 * width as f32, point.1 as f32 * height as f32)
    };

    let mut previous = to_px(stroke.points[0]);
    fill_circle(image, previous.0, previous.1, radius, color);
    for &point in stroke.points.iter().skip(1) {
        let next = to_px(point);
        stamp_segment(image, previous, next, radius, color);
        previous = next;
    }
}

fn stamp_segment(
    image: &mut RgbaImage,
    start: (f32, f32),
    end: (f32, f32),
    radius: f32,
    color: Rgba<u8>,
) {
    let dx = end.0 - start.0;
    let dy = end.1 - start.1;
    let distance = (dx * dx + dy * dy).sqrt().max(1.0);
    let steps = distance.ceil() as i32;
    for index in 0..=steps {
        let t = index as f32 / steps as f32;
        fill_circle(image, start.0 + dx * t, start.1 + dy * t, radius, color);
    }
}

fn fill_circle(image: &mut RgbaImage, cx: f32, cy: f32, radius: f32, color: Rgba<u8>) {
    let range = radius.ceil() as i32;
    let width = image.width() as i32;
    let height = image.height() as i32;
    let radius_sq = radius * radius;
    for y in (cy as i32 - range)..=(cy as i32 + range) {
        if y < 0 || y >= height {
            continue;
        }
        for x in (cx as i32 - range)..=(cx as i32 + range) {
            if x < 0 || x >= width {
                continue;
            }
            let dx = x as f32 - cx;
            let dy = y as f32 - cy;
            if dx * dx + dy * dy <= radius_sq {
                image.put_pixel(x as u32, y as u32, color);
            }
        }
    }
}
