use std::collections::HashMap;

use crate::protocol::DEFAULT_PAGE_ID;

#[derive(Debug, Clone)]
pub struct Stroke {
    pub id: String,
    #[allow(dead_code)]
    pub page_id: String,
    pub color: String,
    pub width: f64,
    pub points: Vec<(f64, f64)>,
}

#[derive(Debug, Default)]
pub struct Page {
    pub strokes: Vec<Stroke>,
    pub active: Vec<Stroke>,
}

#[derive(Debug)]
pub struct DrawingState {
    pub page_order: Vec<String>,
    pub current_page_id: String,
    pub pages: HashMap<String, Page>,
    pub selected_stroke_id: Option<String>,
}

impl Default for DrawingState {
    fn default() -> Self {
        let id = DEFAULT_PAGE_ID.to_string();
        let mut pages = HashMap::new();
        pages.insert(id.clone(), Page::default());
        Self {
            page_order: vec![id.clone()],
            current_page_id: id,
            pages,
            selected_stroke_id: None,
        }
    }
}

impl DrawingState {
    pub fn ensure_page(&mut self, page_id: &str) {
        if self.pages.contains_key(page_id) {
            return;
        }
        self.pages.insert(page_id.to_string(), Page::default());
        self.page_order.push(page_id.to_string());
    }

    fn page_mut(&mut self, page_id: &str) -> &mut Page {
        self.ensure_page(page_id);
        self.pages.get_mut(page_id).expect("page")
    }

    pub fn pointer_down(
        &mut self,
        page_id: String,
        id: String,
        color: String,
        width: f64,
        x: f64,
        y: f64,
    ) {
        let page = self.page_mut(&page_id);
        page.active.retain(|s| s.id != id);
        page.active.push(Stroke {
            id,
            page_id,
            color,
            width,
            points: vec![(x, y)],
        });
        self.selected_stroke_id = None;
    }

    pub fn pointer_move(&mut self, page_id: &str, id: &str, x: f64, y: f64) {
        if let Some(stroke) = self
            .pages
            .get_mut(page_id)
            .and_then(|page| page.active.iter_mut().find(|s| s.id == id))
        {
            stroke.points.push((x, y));
        }
    }

    pub fn pointer_up(&mut self, page_id: &str, id: &str, x: f64, y: f64) {
        let Some(page) = self.pages.get_mut(page_id) else {
            return;
        };
        if let Some(mut stroke) = take_active(&mut page.active, id) {
            stroke.points.push((x, y));
            page.strokes.push(stroke);
        }
    }

    pub fn new_page(&mut self, page_id: String) {
        self.ensure_page(&page_id);
        self.current_page_id = page_id;
        self.selected_stroke_id = None;
    }

    pub fn change_page(&mut self, page_id: String) {
        self.ensure_page(&page_id);
        self.current_page_id = page_id;
        self.selected_stroke_id = None;
    }

    pub fn clear_page(&mut self, page_id: &str) {
        if let Some(page) = self.pages.get_mut(page_id) {
            page.strokes.clear();
            page.active.clear();
        }
        if self.current_page_id == page_id {
            self.selected_stroke_id = None;
        }
    }

    pub fn erase_stroke(&mut self, page_id: &str, stroke_id: &str) {
        if let Some(page) = self.pages.get_mut(page_id) {
            page.strokes.retain(|s| s.id != stroke_id);
            page.active.retain(|s| s.id != stroke_id);
        }
        if self.selected_stroke_id.as_deref() == Some(stroke_id) {
            self.selected_stroke_id = None;
        }
    }

    pub fn select_stroke(&mut self, page_id: &str, stroke_id: Option<String>) {
        self.ensure_page(page_id);
        if self.current_page_id != page_id {
            self.current_page_id = page_id.to_string();
        }
        let exists = stroke_id.as_ref().is_some_and(|id| {
            self.pages.get(page_id).is_some_and(|page| {
                page.strokes
                    .iter()
                    .chain(page.active.iter())
                    .any(|s| s.id == *id)
            })
        });
        self.selected_stroke_id = if exists { stroke_id } else { None };
    }

    pub fn replace_stroke(
        &mut self,
        page_id: String,
        stroke_id: String,
        color: String,
        width: f64,
        points: Vec<(f64, f64)>,
    ) {
        let page = self.page_mut(&page_id);
        if let Some(stroke) = page.strokes.iter_mut().find(|s| s.id == stroke_id) {
            stroke.color = color;
            stroke.width = width;
            stroke.points = points;
            return;
        }
        if let Some(stroke) = page.active.iter_mut().find(|s| s.id == stroke_id) {
            stroke.color = color;
            stroke.width = width;
            stroke.points = points;
            return;
        }
        page.strokes.push(Stroke {
            id: stroke_id,
            page_id,
            color,
            width,
            points,
        });
    }

    pub fn current_strokes(&self) -> impl Iterator<Item = &Stroke> {
        self.pages
            .get(&self.current_page_id)
            .into_iter()
            .flat_map(|page| page.strokes.iter().chain(page.active.iter()))
    }

    pub fn page_strokes(&self, page_id: &str) -> impl Iterator<Item = &Stroke> {
        self.pages
            .get(page_id)
            .into_iter()
            .flat_map(|page| page.strokes.iter().chain(page.active.iter()))
    }

    pub fn selected_stroke(&self) -> Option<&Stroke> {
        let id = self.selected_stroke_id.as_deref()?;
        self.pages.get(&self.current_page_id).and_then(|page| {
            page.strokes
                .iter()
                .chain(page.active.iter())
                .find(|s| s.id == id)
        })
    }

    pub fn page_index(&self, page_id: &str) -> usize {
        self.page_order
            .iter()
            .position(|id| id == page_id)
            .unwrap_or(0)
    }
}

fn take_active(active: &mut Vec<Stroke>, id: &str) -> Option<Stroke> {
    let index = active.iter().position(|s| s.id == id)?;
    Some(active.remove(index))
}

pub fn hex_to_rgb(color: &str) -> (f32, f32, f32) {
    let (r, g, b) = hex_to_rgb_u8(color);
    (r as f32 / 255.0, g as f32 / 255.0, b as f32 / 255.0)
}

pub fn hex_to_rgb_u8(color: &str) -> (u8, u8, u8) {
    let hex = color.trim().trim_start_matches('#');
    if hex.len() < 6 {
        return (26, 26, 26);
    }
    let r = u8::from_str_radix(&hex[0..2], 16).unwrap_or(26);
    let g = u8::from_str_radix(&hex[2..4], 16).unwrap_or(26);
    let b = u8::from_str_radix(&hex[4..6], 16).unwrap_or(26);
    (r, g, b)
}

pub fn normalized_width_to_pixels(width: f64, monitor_width: u32, monitor_height: u32) -> f32 {
    let basis = monitor_width.min(monitor_height) as f64;
    (width * basis).max(1.5) as f32
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn starts_on_page_one() {
        let state = DrawingState::default();
        assert_eq!(state.current_page_id, "page-1");
        assert_eq!(state.page_order, vec!["page-1".to_string()]);
    }

    #[test]
    fn new_page_switches_and_keeps_old_ink() {
        let mut state = DrawingState::default();
        state.pointer_down("page-1".into(), "s1".into(), "#000000".into(), 0.004, 0.1, 0.1);
        state.pointer_up("page-1", "s1", 0.2, 0.2);
        state.new_page("page-2".into());
        assert_eq!(state.current_page_id, "page-2");
        assert_eq!(state.current_strokes().count(), 0);
        state.change_page("page-1".into());
        assert_eq!(state.current_strokes().count(), 1);
    }

    #[test]
    fn clear_only_affects_that_page() {
        let mut state = DrawingState::default();
        state.pointer_down("page-1".into(), "s1".into(), "#000".into(), 0.004, 0.1, 0.1);
        state.pointer_up("page-1", "s1", 0.2, 0.2);
        state.new_page("page-2".into());
        state.pointer_down("page-2".into(), "s2".into(), "#000".into(), 0.004, 0.3, 0.3);
        state.pointer_up("page-2", "s2", 0.4, 0.4);
        state.clear_page("page-1");
        assert_eq!(state.page_strokes("page-1").count(), 0);
        assert_eq!(state.page_strokes("page-2").count(), 1);
    }

    #[test]
    fn erase_and_replace_stroke() {
        let mut state = DrawingState::default();
        state.pointer_down("page-1".into(), "s1".into(), "#111111".into(), 0.004, 0.1, 0.1);
        state.pointer_up("page-1", "s1", 0.2, 0.2);
        state.replace_stroke(
            "page-1".into(),
            "s1".into(),
            "#FF0000".into(),
            0.004,
            vec![(0.5, 0.5)],
        );
        let stroke = state.current_strokes().next().unwrap();
        assert_eq!(stroke.color, "#FF0000");
        assert_eq!(stroke.points, vec![(0.5, 0.5)]);
        state.erase_stroke("page-1", "s1");
        assert_eq!(state.current_strokes().count(), 0);
    }
}
