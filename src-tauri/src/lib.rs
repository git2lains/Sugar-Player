use std::sync::Mutex;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut, ShortcutState};

#[derive(Default)]
struct DesktopLyricState(Mutex<Option<serde_json::Value>>);

struct DesktopCloseState(Mutex<String>);

impl Default for DesktopCloseState {
    fn default() -> Self {
        Self(Mutex::new("ask".to_string()))
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn quit_desktop_app(app: &AppHandle) {
    let _ = app.emit_to("main", "app-quitting", ());
    if let Some(lyric_win) = app.get_webview_window("lyric") {
        let _ = lyric_win.close();
    }
    app.exit(0);
}

fn push_lyric_to_window(win: &WebviewWindow, payload: &serde_json::Value) -> Result<(), String> {
    let json = serde_json::to_string(payload).map_err(|e| e.to_string())?;
    let script = format!("window.__updateLyric && window.__updateLyric({json});");
    win.eval(&script).map_err(|e| e.to_string())
}

fn strip_lyric_window_frame(win: &WebviewWindow) {
    let _ = win.set_decorations(false);
    let _ = win.set_shadow(false);

    #[cfg(target_os = "windows")]
    if let Ok(raw_hwnd) = win.hwnd() {
        use windows_sys::Win32::Foundation::HWND;
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, GWL_STYLE,
            SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, WS_BORDER,
            WS_CAPTION, WS_DLGFRAME, WS_EX_CLIENTEDGE, WS_EX_DLGMODALFRAME, WS_EX_STATICEDGE,
            WS_EX_TOOLWINDOW, WS_EX_WINDOWEDGE, WS_MAXIMIZEBOX, WS_MINIMIZEBOX, WS_SYSMENU,
            WS_THICKFRAME,
        };
        let hwnd = raw_hwnd.0 as HWND;
        unsafe {
            let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
            let strip_style = (WS_CAPTION
                | WS_THICKFRAME
                | WS_MINIMIZEBOX
                | WS_MAXIMIZEBOX
                | WS_SYSMENU
                | WS_BORDER
                | WS_DLGFRAME) as isize;
            SetWindowLongPtrW(hwnd, GWL_STYLE, style & !strip_style);

            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let strip_ex = (WS_EX_DLGMODALFRAME
                | WS_EX_WINDOWEDGE
                | WS_EX_CLIENTEDGE
                | WS_EX_STATICEDGE) as isize;
            SetWindowLongPtrW(
                hwnd,
                GWL_EXSTYLE,
                (ex_style & !strip_ex) | (WS_EX_TOOLWINDOW as isize),
            );

            SetWindowPos(
                hwnd,
                std::ptr::null_mut(),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
        }
    }
}

fn ensure_lyric_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    if let Some(existing) = app.get_webview_window("lyric") {
        return Ok(existing);
    }

    let win = WebviewWindowBuilder::new(app, "lyric", WebviewUrl::App("lyric.html".into()))
        .title("Sugar Player Lyrics")
        .inner_size(680.0, 118.0)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .shadow(false)
        .focused(false)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;

    strip_lyric_window_frame(&win);

    if let Some(state) = app.try_state::<DesktopLyricState>() {
        if let Ok(guard) = state.0.lock() {
            if let Some(payload) = guard.as_ref() {
                if payload
                    .get("config")
                    .and_then(|c| c.get("locked"))
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false)
                {
                    let _ = win.set_ignore_cursor_events(true);
                }
            }
        }
    }

    Ok(win)
}

#[tauri::command]
async fn set_desktop_lyric_visible(
    app: AppHandle,
    state: State<'_, DesktopLyricState>,
    visible: bool,
) -> Result<(), String> {
    if visible {
        let win = ensure_lyric_window(&app)?;
        strip_lyric_window_frame(&win);
        win.show().map_err(|e| e.to_string())?;
        strip_lyric_window_frame(&win);
        let _ = win.set_always_on_top(true);
        let cached = state.0.lock().ok().and_then(|g| g.clone());
        if let Some(payload) = cached {
            let _ = push_lyric_to_window(&win, &payload);
        }
    } else if let Some(win) = app.get_webview_window("lyric") {
        win.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn set_desktop_lyric_locked(app: AppHandle, locked: bool) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("lyric") {
        win.set_ignore_cursor_events(locked)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn get_desktop_lyric_state(state: State<'_, DesktopLyricState>) -> Option<serde_json::Value> {
    state.0.lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
fn update_desktop_lyric(
    app: AppHandle,
    state: State<'_, DesktopLyricState>,
    payload: serde_json::Value,
) -> Result<(), String> {
    if let Ok(mut guard) = state.0.lock() {
        *guard = Some(payload.clone());
    }
    let Some(win) = app.get_webview_window("lyric") else {
        return Ok(());
    };
    push_lyric_to_window(&win, &payload)
}

#[tauri::command]
fn set_desktop_close_behavior(state: State<'_, DesktopCloseState>, behavior: String) {
    let normalized = match behavior.as_str() {
        "minimize" | "exit" | "ask" => behavior,
        _ => "ask".to_string(),
    };
    if let Ok(mut guard) = state.0.lock() {
        *guard = normalized;
    }
}

#[tauri::command]
fn hide_main_window(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        win.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn exit_desktop_app(app: AppHandle) {
    quit_desktop_app(&app);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(DesktopLyricState::default())
        .manage(DesktopCloseState::default())
        .invoke_handler(tauri::generate_handler![
            set_desktop_lyric_visible,
            set_desktop_lyric_locked,
            get_desktop_lyric_state,
            update_desktop_lyric,
            set_desktop_close_behavior,
            hide_main_window,
            exit_desktop_app
        ])
        .setup(|app| {
            let show_item = MenuItem::with_id(app, "show", "显示 Sugar Player", true, None::<&str>)?;
            let toggle_item = MenuItem::with_id(app, "toggle", "播放 / 暂停", true, None::<&str>)?;
            let next_item = MenuItem::with_id(app, "next", "下一首", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出程序", true, None::<&str>)?;
            let tray_menu = Menu::with_items(app, &[&show_item, &toggle_item, &next_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .tooltip("Sugar Player")
                .menu(&tray_menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app_handle, event| match event.id().as_ref() {
                    "show" => show_main_window(app_handle),
                    "toggle" => {
                        let _ = app_handle.emit_to("main", "media-key", "toggle");
                    }
                    "next" => {
                        let _ = app_handle.emit_to("main", "media-key", "next");
                    }
                    "quit" => quit_desktop_app(app_handle),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| match event {
                    TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    }
                    | TrayIconEvent::DoubleClick {
                        button: MouseButton::Left,
                        ..
                    } => {
                        show_main_window(tray.app_handle());
                    }
                    _ => {}
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _tray = tray_builder.build(app)?;

            let play_pause = Shortcut::new(None, Code::MediaPlayPause);
            let next_track = Shortcut::new(None, Code::MediaTrackNext);
            let prev_track = Shortcut::new(None, Code::MediaTrackPrevious);

            app.handle().plugin(
                tauri_plugin_global_shortcut::Builder::new()
                    .with_handler(move |app_handle, shortcut, event| {
                        if event.state() != ShortcutState::Pressed {
                            return;
                        }
                        let cmd = if shortcut == &play_pause {
                            Some("toggle")
                        } else if shortcut == &next_track {
                            Some("next")
                        } else if shortcut == &prev_track {
                            Some("previous")
                        } else {
                            None
                        };
                        if let Some(cmd) = cmd {
                            let _ = app_handle.emit_to("main", "media-key", cmd);
                        }
                    })
                    .build(),
            )?;

            let gs = app.global_shortcut();
            let _ = gs.register(play_pause);
            let _ = gs.register(next_track);
            let _ = gs.register(prev_track);

            if let Some(main_win) = app.get_webview_window("main") {
                let app_handle = app.handle().clone();
                let main_win_handle = main_win.clone();
                main_win.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let behavior = app_handle
                            .try_state::<DesktopCloseState>()
                            .and_then(|s| s.0.lock().ok().map(|g| g.clone()))
                            .unwrap_or_else(|| "ask".to_string());

                        match behavior.as_str() {
                            "minimize" => {
                                let _ = main_win_handle.hide();
                            }
                            "exit" => {
                                quit_desktop_app(&app_handle);
                            }
                            _ => {
                                show_main_window(&app_handle);
                                let _ = app_handle.emit_to("main", "close-requested", ());
                            }
                        }
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
