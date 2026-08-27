use std::mem::size_of;

use windows::core::{w, Interface, PCWSTR};
use windows::Win32::Foundation::{COLORREF, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::Graphics::Direct2D::Common::{
    D2D1_ALPHA_MODE_PREMULTIPLIED, D2D1_COLOR_F, D2D1_PIXEL_FORMAT, D2D_POINT_2F, D2D_RECT_F,
    D2D_SIZE_U,
};
use windows::Win32::Graphics::Direct2D::{
    D2D1CreateFactory, ID2D1Factory, ID2D1HwndRenderTarget, ID2D1RenderTarget, ID2D1StrokeStyle,
    D2D1_CAP_STYLE_ROUND, D2D1_DASH_STYLE_DASH, D2D1_FACTORY_TYPE_SINGLE_THREADED,
    D2D1_FEATURE_LEVEL_DEFAULT, D2D1_HWND_RENDER_TARGET_PROPERTIES, D2D1_LINE_JOIN_ROUND,
    D2D1_PRESENT_OPTIONS_IMMEDIATELY, D2D1_RENDER_TARGET_PROPERTIES, D2D1_RENDER_TARGET_TYPE_DEFAULT,
    D2D1_RENDER_TARGET_USAGE_NONE, D2D1_STROKE_STYLE_PROPERTIES,
};
use windows::Win32::Graphics::Dwm::DwmExtendFrameIntoClientArea;
use windows::Win32::UI::Controls::MARGINS;
use windows::Win32::Graphics::Dxgi::Common::DXGI_FORMAT_B8G8R8A8_UNORM;
use windows::Win32::Graphics::Gdi::ValidateRect;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, PostMessageW,
    RegisterClassExW, SetLayeredWindowAttributes, SetWindowDisplayAffinity, SetWindowLongPtrW,
    SetWindowPos, ShowWindow, TranslateMessage, CS_HREDRAW, CS_VREDRAW, GWLP_USERDATA,
    HWND_TOPMOST, LWA_ALPHA, MSG, SWP_NOACTIVATE, SWP_SHOWWINDOW, SW_SHOWNOACTIVATE,
    WINDOW_DISPLAY_AFFINITY, WM_APP, WM_CREATE, WM_DESTROY, WM_ERASEBKGND, WM_NCHITTEST,
    WM_PAINT, WNDCLASSEXW, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST,
    WS_EX_TRANSPARENT, WS_POPUP,
};

use crate::drawing::{hex_to_rgb, normalized_width_to_pixels, Stroke};
use crate::state::AppState;

const WM_REDRAW: u32 = WM_APP + 1;
const WM_REPOSITION: u32 = WM_APP + 2;
const WDA_EXCLUDEFROMCAPTURE: WINDOW_DISPLAY_AFFINITY = WINDOW_DISPLAY_AFFINITY(0x11);
const HTTRANSPARENT: i32 = -1;

#[derive(Clone)]
pub struct OverlayHandle {
    hwnd: isize,
}

impl OverlayHandle {
    pub fn request_redraw(&self) {
        unsafe {
            let _ = PostMessageW(HWND(self.hwnd as *mut _), WM_REDRAW, WPARAM(0), LPARAM(0));
        }
    }

    pub fn request_reposition(&self) {
        unsafe {
            let _ = PostMessageW(
                HWND(self.hwnd as *mut _),
                WM_REPOSITION,
                WPARAM(0),
                LPARAM(0),
            );
        }
    }
}

struct OverlayCtx {
    state: AppState,
    factory: ID2D1Factory,
    rt: Option<ID2D1HwndRenderTarget>,
    stroke_style: Option<ID2D1StrokeStyle>,
    dash_style: Option<ID2D1StrokeStyle>,
}

pub fn start(state: AppState) {
    std::thread::Builder::new()
        .name("riscomyscreen-overlay".into())
        .spawn(move || {
            if let Err(err) = run_overlay_thread(state) {
                tracing::error!("overlay: {err:?}");
            }
        })
        .expect("overlay thread");
}

fn run_overlay_thread(state: AppState) -> windows::core::Result<()> {
    unsafe {
        let class_name = w!("RiscoMyScreenOverlay");
        let hinstance = GetModuleHandleW(None)?;

        let wnd = WNDCLASSEXW {
            cbSize: size_of::<WNDCLASSEXW>() as u32,
            style: CS_HREDRAW | CS_VREDRAW,
            lpfnWndProc: Some(wnd_proc),
            cbClsExtra: 0,
            cbWndExtra: 0,
            hInstance: hinstance.into(),
            hIcon: Default::default(),
            hCursor: Default::default(),
            hbrBackground: Default::default(),
            lpszMenuName: PCWSTR::null(),
            lpszClassName: class_name,
            hIconSm: Default::default(),
        };
        RegisterClassExW(&wnd);

        let bounds = monitor_rect(&state);
        let hwnd = CreateWindowExW(
            WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW,
            class_name,
            w!("RiscoMyScreen Overlay"),
            WS_POPUP,
            bounds.0,
            bounds.1,
            bounds.2,
            bounds.3,
            HWND::default(),
            None,
            hinstance,
            None,
        )?;

        let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 255, LWA_ALPHA);
        let margins = MARGINS {
            cxLeftWidth: -1,
            cxRightWidth: -1,
            cyTopHeight: -1,
            cyBottomHeight: -1,
        };
        let _ = DwmExtendFrameIntoClientArea(hwnd, &margins);
        if SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE).is_err() {
            tracing::warn!("não foi possível excluir a overlay da captura de tela");
        }

        let factory: ID2D1Factory =
            D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)?;
        let stroke_style = factory
            .CreateStrokeStyle(
                &D2D1_STROKE_STYLE_PROPERTIES {
                    startCap: D2D1_CAP_STYLE_ROUND,
                    endCap: D2D1_CAP_STYLE_ROUND,
                    dashCap: D2D1_CAP_STYLE_ROUND,
                    lineJoin: D2D1_LINE_JOIN_ROUND,
                    miterLimit: 10.0,
                    dashStyle: Default::default(),
                    dashOffset: 0.0,
                },
                None,
            )
            .ok();
        let dash_style = factory
            .CreateStrokeStyle(
                &D2D1_STROKE_STYLE_PROPERTIES {
                    startCap: D2D1_CAP_STYLE_ROUND,
                    endCap: D2D1_CAP_STYLE_ROUND,
                    dashCap: D2D1_CAP_STYLE_ROUND,
                    lineJoin: D2D1_LINE_JOIN_ROUND,
                    miterLimit: 10.0,
                    dashStyle: D2D1_DASH_STYLE_DASH,
                    dashOffset: 0.0,
                },
                None,
            )
            .ok();

        let ctx = Box::new(OverlayCtx {
            state: state.clone(),
            factory,
            rt: None,
            stroke_style,
            dash_style,
        });
        SetWindowLongPtrW(hwnd, GWLP_USERDATA, Box::into_raw(ctx) as isize);

        rebuild_render_target(hwnd, bounds.2 as u32, bounds.3 as u32);

        *state.inner.overlay.lock().expect("overlay") = Some(OverlayHandle {
            hwnd: hwnd.0 as isize,
        });

        let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        let _ = SetWindowPos(
            hwnd,
            HWND_TOPMOST,
            bounds.0,
            bounds.1,
            bounds.2,
            bounds.3,
            SWP_NOACTIVATE | SWP_SHOWWINDOW,
        );

        let mut msg = MSG::default();
        while GetMessageW(&mut msg, HWND::default(), 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        Ok(())
    }
}

fn monitor_rect(state: &AppState) -> (i32, i32, i32, i32) {
    if let Some(monitor) = state.selected_monitor() {
        (
            monitor.x,
            monitor.y,
            monitor.width as i32,
            monitor.height as i32,
        )
    } else {
        (0, 0, 800, 600)
    }
}

fn ctx_from_hwnd(hwnd: HWND) -> Option<&'static mut OverlayCtx> {
    unsafe {
        let ptr = windows::Win32::UI::WindowsAndMessaging::GetWindowLongPtrW(hwnd, GWLP_USERDATA)
            as *mut OverlayCtx;
        if ptr.is_null() {
            None
        } else {
            Some(&mut *ptr)
        }
    }
}

fn rebuild_render_target(hwnd: HWND, width: u32, height: u32) {
    let Some(ctx) = ctx_from_hwnd(hwnd) else {
        return;
    };
    let props = D2D1_RENDER_TARGET_PROPERTIES {
        r#type: D2D1_RENDER_TARGET_TYPE_DEFAULT,
        pixelFormat: D2D1_PIXEL_FORMAT {
            format: DXGI_FORMAT_B8G8R8A8_UNORM,
            alphaMode: D2D1_ALPHA_MODE_PREMULTIPLIED,
        },
        dpiX: 96.0,
        dpiY: 96.0,
        usage: D2D1_RENDER_TARGET_USAGE_NONE,
        minLevel: D2D1_FEATURE_LEVEL_DEFAULT,
    };
    let hwnd_props = D2D1_HWND_RENDER_TARGET_PROPERTIES {
        hwnd,
        pixelSize: D2D_SIZE_U { width, height },
        presentOptions: D2D1_PRESENT_OPTIONS_IMMEDIATELY,
    };
    match unsafe { ctx.factory.CreateHwndRenderTarget(&props, &hwnd_props) } {
        Ok(rt) => ctx.rt = Some(rt),
        Err(err) => tracing::error!("Direct2D HWND RT: {err:?}"),
    }
}

fn paint_stroke(
    target: &ID2D1RenderTarget,
    style: &Option<ID2D1StrokeStyle>,
    stroke: &Stroke,
    mw: u32,
    mh: u32,
) {
    if stroke.points.is_empty() {
        return;
    }
    let (r, g, b) = hex_to_rgb(&stroke.color);
    let Ok(brush) = (unsafe { target.CreateSolidColorBrush(&D2D1_COLOR_F { r, g, b, a: 1.0 }, None) })
    else {
        return;
    };
    let width = normalized_width_to_pixels(stroke.width, mw, mh);
    if stroke.points.len() == 1 {
        let p0 = to_point(stroke.points[0], mw, mh);
        let _ = unsafe { target.DrawLine(p0, p0, &brush, width, style.as_ref()) };
        return;
    }
    for pair in stroke.points.windows(2) {
        let p0 = to_point(pair[0], mw, mh);
        let p1 = to_point(pair[1], mw, mh);
        let _ = unsafe { target.DrawLine(p0, p1, &brush, width, style.as_ref()) };
    }
}

fn paint_selection(
    target: &ID2D1RenderTarget,
    dash_style: &Option<ID2D1StrokeStyle>,
    stroke: &Stroke,
    mw: u32,
    mh: u32,
) {
    let Some(bounds) = stroke_pixel_bounds(stroke, mw, mh) else {
        return;
    };
    let (r, g, b) = hex_to_rgb("#E8A838");
    let Ok(brush) = (unsafe { target.CreateSolidColorBrush(&D2D1_COLOR_F { r, g, b, a: 1.0 }, None) })
    else {
        return;
    };
    let _ = unsafe {
        target.DrawRectangle(&bounds, &brush, 2.0, dash_style.as_ref())
    };
    let handle = (mw.min(mh) as f32 * 0.012).max(10.0);
    let half = handle / 2.0;
    let corners = [
        (bounds.left, bounds.top),
        (bounds.right, bounds.top),
        (bounds.left, bounds.bottom),
        (bounds.right, bounds.bottom),
    ];
    for (x, y) in corners {
        let rect = D2D_RECT_F {
            left: x - half,
            top: y - half,
            right: x + half,
            bottom: y + half,
        };
        let _ = unsafe { target.FillRectangle(&rect, &brush) };
    }
}

fn to_point(point: (f64, f64), mw: u32, mh: u32) -> D2D_POINT_2F {
    D2D_POINT_2F {
        x: (point.0 * mw as f64) as f32,
        y: (point.1 * mh as f64) as f32,
    }
}

fn stroke_pixel_bounds(stroke: &Stroke, mw: u32, mh: u32) -> Option<D2D_RECT_F> {
    if stroke.points.is_empty() {
        return None;
    }
    let mut min_x = f64::MAX;
    let mut min_y = f64::MAX;
    let mut max_x = f64::MIN;
    let mut max_y = f64::MIN;
    for (x, y) in &stroke.points {
        min_x = min_x.min(*x);
        min_y = min_y.min(*y);
        max_x = max_x.max(*x);
        max_y = max_y.max(*y);
    }
    let pad = normalized_width_to_pixels(stroke.width, mw, mh) as f64 / 2.0;
    Some(D2D_RECT_F {
        left: (min_x * mw as f64 - pad) as f32,
        top: (min_y * mh as f64 - pad) as f32,
        right: (max_x * mw as f64 + pad) as f32,
        bottom: (max_y * mh as f64 + pad) as f32,
    })
}

fn paint(hwnd: HWND) {
    let Some(ctx) = ctx_from_hwnd(hwnd) else {
        return;
    };
    let Some(rt) = ctx.rt.clone() else {
        return;
    };
    let monitor = ctx.state.selected_monitor();
    let (mw, mh) = monitor
        .as_ref()
        .map(|m| (m.width, m.height))
        .unwrap_or((1920, 1080));

    let Ok(target) = Interface::cast::<ID2D1RenderTarget>(&rt) else {
        return;
    };

    unsafe {
        target.BeginDraw();
        target.Clear(Some(&D2D1_COLOR_F {
            r: 0.0,
            g: 0.0,
            b: 0.0,
            a: 0.0,
        }));

        if let Ok(drawing) = ctx.state.inner.drawing.lock() {
            for stroke in drawing.current_strokes() {
                paint_stroke(&target, &ctx.stroke_style, stroke, mw, mh);
            }
            if let Some(selected) = drawing.selected_stroke() {
                paint_selection(&target, &ctx.dash_style, selected, mw, mh);
            }
        }

        if let Err(err) = target.EndDraw(None, None) {
            tracing::warn!("Direct2D EndDraw: {err:?}");
        }
    }
    let _ = unsafe { ValidateRect(hwnd, None) };
}

fn reposition(hwnd: HWND) {
    let Some(ctx) = ctx_from_hwnd(hwnd) else {
        return;
    };
    let (x, y, w, h) = monitor_rect(&ctx.state);
    unsafe {
        let _ = SetWindowPos(
            hwnd,
            HWND_TOPMOST,
            x,
            y,
            w,
            h,
            SWP_NOACTIVATE | SWP_SHOWWINDOW,
        );
    }
    if let Some(rt) = ctx.rt.clone() {
        let _ = unsafe {
            rt.Resize(&D2D_SIZE_U {
                width: w as u32,
                height: h as u32,
            })
        };
    } else {
        rebuild_render_target(hwnd, w as u32, h as u32);
    }
    paint(hwnd);
}

unsafe extern "system" fn wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_CREATE => LRESULT(0),
        WM_ERASEBKGND => LRESULT(1),
        WM_NCHITTEST => LRESULT(HTTRANSPARENT as isize),
        WM_PAINT | WM_REDRAW => {
            paint(hwnd);
            LRESULT(0)
        }
        WM_REPOSITION => {
            reposition(hwnd);
            LRESULT(0)
        }
        WM_DESTROY => LRESULT(0),
        _ => unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) },
    }
}
