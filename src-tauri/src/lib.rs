use std::sync::Mutex;
use tauri::{
    AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut, ShortcutState};

#[derive(Default)]
struct DesktopLyricState(Mutex<Option<serde_json::Value>>);

fn push_lyric_to_window(win: &WebviewWindow, payload: &serde_json::Value) -> Result<(), String> {
    let json = serde_json::to_string(payload).map_err(|e| e.to_string())?;
    let script = format!("window.__updateLyric && window.__updateLyric({json});");
    win.eval(&script).map_err(|e| e.to_string())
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
        win.show().map_err(|e| e.to_string())?;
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(DesktopLyricState::default())
        .invoke_handler(tauri::generate_handler![
            set_desktop_lyric_visible,
            set_desktop_lyric_locked,
            get_desktop_lyric_state,
            update_desktop_lyric
        ])
        .setup(|app| {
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
                main_win.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { .. } = event {
                        if let Some(lyric_win) = app_handle.get_webview_window("lyric") {
                            let _ = lyric_win.close();
                        }
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
