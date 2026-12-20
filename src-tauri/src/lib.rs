mod sync_hub;
#[cfg(target_os = "windows")]
mod widget;

use std::sync::Arc;

use sync_hub::HubState;

#[tauri::command]
fn sync_hub_info() -> serde_json::Value {
    serde_json::json!({
        "port": sync_hub::HUB_PORT,
        "localIp": sync_hub::local_ip(),
    })
}

#[tauri::command]
fn sync_discover() -> Vec<String> {
    sync_hub::discover_hubs(900)
}

#[tauri::command]
fn desktop_platform() -> String {
    if cfg!(target_os = "windows") {
        "windows".into()
    } else if cfg!(target_os = "android") {
        "android".into()
    } else {
        "other".into()
    }
}

/// Pencereyi masaüstü widget'ı olarak göm.
#[tauri::command]
fn widget_attach(window: tauri::WebviewWindow) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        let hwnd = window.hwnd().map_err(|e| e.to_string())?;
        Ok(widget::attach_to_desktop(hwnd))
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = window;
        Ok(false)
    }
}

/// Pencereyi normal pencereye geri çevir.
#[tauri::command]
fn widget_detach(window: tauri::WebviewWindow) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        let hwnd = window.hwnd().map_err(|e| e.to_string())?;
        Ok(widget::detach_from_desktop(hwnd))
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = window;
        Ok(false)
    }
}

/// Widget'ı masaüstünde konumlandır.
#[tauri::command]
fn widget_place(window: tauri::WebviewWindow, x: i32, y: i32, width: i32, height: i32) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let hwnd = window.hwnd().map_err(|e| e.to_string())?;
        widget::place_at(hwnd, x, y, width, height);
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (window, x, y, width, height);
        Ok(())
    }
}

#[tauri::command]
fn widget_is_attached(window: tauri::WebviewWindow) -> bool {
    #[cfg(target_os = "windows")]
    {
        let _ = window;
        widget::is_attached()
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = window;
        false
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            sync_hub_info,
            sync_discover,
            desktop_platform,
            widget_attach,
            widget_detach,
            widget_place,
            widget_is_attached
        ])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            let hub_state = Arc::new(HubState::new());
            sync_hub::start_hub(hub_state);
            sync_hub::start_discovery_responder();

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
