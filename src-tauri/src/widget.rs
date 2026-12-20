//! Windows masaüstü widget desteği.
//!
//! Pencereyi masaüstü simgelerinin arkasındaki `WorkerW` katmanına child olarak
//! yerleştirir; böylece uygulama normal bir pencere gibi değil, masaüstüne gömülü
//! bir widget gibi görünür.

use std::sync::atomic::{AtomicBool, Ordering};

use windows::core::{w, BOOL};
use windows::Win32::Foundation::{HWND, LPARAM, RECT, WPARAM};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, FindWindowExW, FindWindowW, GetWindowLongPtrW, SendMessageTimeoutW,
    SetWindowLongPtrW, SetWindowPos, ShowWindow, GetSystemMetrics, SystemParametersInfoW,
    GWL_EXSTYLE, GWL_STYLE, GWLP_HWNDPARENT, HWND_BOTTOM, HWND_TOP, SMTO_ABORTIFHUNG, SM_CXSCREEN,
    SPI_GETWORKAREA, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
    SWP_SHOWWINDOW, SW_HIDE, SW_SHOW, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS, WS_CAPTION, WS_CHILD,
    WS_EX_APPWINDOW, WS_EX_TOOLWINDOW, WS_MAXIMIZEBOX, WS_MINIMIZEBOX, WS_OVERLAPPEDWINDOW,
    WS_POPUP, WS_SYSMENU, WS_THICKFRAME, WS_VISIBLE,
};

/// Explorer'a masaüstü katmanlarını (WorkerW) oluşturmasını söyleyen özel mesaj.
const WM_SPAWN_WORKER: u32 = 0x052C;

static ATTACHED: AtomicBool = AtomicBool::new(false);
const WIDGET_WIDTH: i32 = 380;
const WIDGET_MARGIN: i32 = 20;

/// Masaüstünün kullanılabilir alanı (görev çubuğu hariç). Widget'ın alt sınırı
/// görev çubuğunun üst hizasına kadar uzar.
fn work_area() -> RECT {
    let mut rect = RECT::default();
    unsafe {
        let _ = SystemParametersInfoW(
            SPI_GETWORKAREA,
            0,
            Some(&mut rect as *mut RECT as *mut core::ffi::c_void),
            SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
        );
    }
    if rect.right <= 0 || rect.bottom <= 0 {
        unsafe {
            let w = GetSystemMetrics(SM_CXSCREEN);
            rect = RECT {
                left: 0,
                top: 0,
                right: w,
                bottom: 700 + WIDGET_MARGIN,
            };
        }
    }
    rect
}

/// Masaüstü ara katmanı olan WorkerW penceresini bulur.
fn find_workerw() -> Option<HWND> {
    unsafe {
        let progman = FindWindowW(w!("Progman"), None).ok()?;

        // Explorer'ın masaüstü katmanlarını (WorkerW) oluşturmasını tetikle.
        let mut result = 0usize;
        let _ = SendMessageTimeoutW(
            progman,
            WM_SPAWN_WORKER,
            WPARAM(0),
            LPARAM(0),
            SMTO_ABORTIFHUNG,
            2000,
            Some(&mut result),
        );

        struct SearchState {
            workerw: Option<HWND>,
        }
        let mut state = SearchState { workerw: None };

        unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
            unsafe {
                let state = &mut *(lparam.0 as *mut SearchState);
                if FindWindowExW(Some(hwnd), None, w!("SHELLDLL_DefView"), None).is_ok() {
                    if let Ok(worker) = FindWindowExW(None, Some(hwnd), w!("WorkerW"), None) {
                        state.workerw = Some(worker);
                        return BOOL(0);
                    }
                }
            }
            BOOL(1)
        }

        let _ = EnumWindows(Some(enum_proc), LPARAM(&mut state as *mut _ as isize));
        state.workerw.or(Some(progman))
    }
}

fn window_style(hwnd: HWND) -> u32 {
    unsafe { GetWindowLongPtrW(hwnd, GWL_STYLE) as u32 }
}

fn ex_style(hwnd: HWND) -> u32 {
    unsafe { GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32 }
}

/// Pencereyi masaüstü widget'ı olarak WorkerW katmanına göm.
///
/// ÖNEMLİ: Pencere Progman'a `SetParent` ile CHILD yapılmaz. Child pencereler
/// Windows'ta klavye odağını güvenilir alamıyor (metin düzenleme bozuluyor).
/// Bunun yerine pencere, Progman'a "sahiplenilmiş" (owner) üst düzey bir
/// penceredir: çerçevesiz, görev çubuğunda görünmez, masaüstüne ait durur ve
/// klavyeyi sorunsuz alır.
pub fn attach_to_desktop(hwnd: HWND) -> bool {
    let Some(workerw) = find_workerw() else {
        return false;
    };
    let owner = unsafe { FindWindowW(w!("Progman"), None).unwrap_or(workerw) };

    unsafe {
        // Masaüstünün sağ üstünden görev çubuğunun üstüne kadar uzan.
        let work = work_area();
        let x = (work.right - WIDGET_WIDTH - WIDGET_MARGIN).max(work.left);
        let y = WIDGET_MARGIN;
        let height = (work.bottom - y).max(400);

        let mut style = window_style(hwnd);
        // Çerçeveyi kaldır, üst düzey popup pencere olarak kal.
        style &= !(WS_CAPTION.0
            | WS_THICKFRAME.0
            | WS_SYSMENU.0
            | WS_MINIMIZEBOX.0
            | WS_MAXIMIZEBOX.0
            | WS_CHILD.0);
        style |= WS_POPUP.0 | WS_VISIBLE.0;
        SetWindowLongPtrW(hwnd, GWL_STYLE, style as _);

        let mut exstyle = ex_style(hwnd);
        exstyle |= WS_EX_TOOLWINDOW.0;
        exstyle &= !WS_EX_APPWINDOW.0;
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, exstyle as _);

        // Progman'a sahiplendir (child değil). Klavye odağı böylece çalışır.
        SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, owner.0 as isize);

        let _ = SetWindowPos(
            hwnd,
            // Diğer uygulamaların üstünde değil, en altta (masaüstü seviyesinde) dursun.
            Some(HWND_BOTTOM),
            x,
            y,
            WIDGET_WIDTH,
            height,
            SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW,
        );
        let _ = ShowWindow(hwnd, SW_SHOW);
        ATTACHED.store(true, Ordering::SeqCst);
    }
    true
}

/// Widget'ı masaüstü katmanından çıkarıp normal pencereye dönüştür.
pub fn detach_from_desktop(hwnd: HWND) -> bool {
    unsafe {
        // Sahipliği kaldır (SHELLDLL_DefView sahibini bırak).
        SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, 0);
        SetWindowLongPtrW(hwnd, GWL_STYLE, WS_OVERLAPPEDWINDOW.0 as isize | WS_VISIBLE.0 as isize);

        let _ = SetWindowPos(
            hwnd,
            Some(HWND_TOP),
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_FRAMECHANGED | SWP_SHOWWINDOW,
        );
        let _ = ShowWindow(hwnd, SW_SHOW);
        ATTACHED.store(false, Ordering::SeqCst);
    }
    true
}

pub fn is_attached() -> bool {
    ATTACHED.load(Ordering::SeqCst)
}

/// Widget'ı masaüstünde belirli bir noktaya taşı.
pub fn place_at(hwnd: HWND, x: i32, y: i32, width: i32, height: i32) {
    unsafe {
        let _ = SetWindowPos(
            hwnd,
            Some(HWND_TOP),
            x,
            y,
            width,
            height,
            SWP_NOACTIVATE | SWP_SHOWWINDOW,
        );
    }
}

/// Widget görünür değilse göster / gizle.
#[allow(dead_code)]
pub fn set_visible(hwnd: HWND, visible: bool) {
    unsafe {
        let _ = ShowWindow(hwnd, if visible { SW_SHOW } else { SW_HIDE });
    }
}
