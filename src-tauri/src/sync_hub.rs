use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

/// Basit LAN senkronizasyon merkezi.
/// Aynı ağdaki tüm cihazlar `http://<bilgisayar-ip>:8787` adresine notlarını
/// gönderir ve diğer cihazların gönderdiği birleşik listeyi alır.
pub const HUB_PORT: u16 = 8787;
pub const DISCOVERY_PORT: u16 = 8788;
const DISCOVERY_PREFIX: &[u8] = b"VSN_DISCOVER";

pub struct HubState {
    snapshot: Mutex<String>,
    /// İçerik her değiştiğinde artan sürüm sayacı. İstemciler bunu yoklayıp
    /// değişiklik olup olmadığını hafifçe anlar.
    version: AtomicU64,
}

impl HubState {
    pub fn new() -> Self {
        Self {
            snapshot: Mutex::new(String::from("{\"notes\":[],\"exportedAt\":0}")),
            version: AtomicU64::new(0),
        }
    }

    fn get(&self) -> String {
        self.snapshot.lock().unwrap().clone()
    }

    fn set(&self, body: String) {
        *self.snapshot.lock().unwrap() = body;
    }

    /// Gelen gövde mevcut içerikle aynı mı? (exportedAt ve biçim farkı yok sayılır)
    fn same_content(&self, body: &str) -> bool {
        let current = self.get();
        let (Ok(mut a), Ok(mut b)) = (
            serde_json::from_str::<serde_json::Value>(&current),
            serde_json::from_str::<serde_json::Value>(body),
        ) else {
            return false;
        };
        for value in [&mut a, &mut b] {
            if let Some(obj) = value.as_object_mut() {
                obj.remove("exportedAt");
            }
        }
        a == b
    }

    fn bump_version(&self) -> u64 {
        self.version.fetch_add(1, Ordering::SeqCst) + 1
    }

    fn current_version(&self) -> u64 {
        self.version.load(Ordering::SeqCst)
    }
}

pub fn local_ip() -> Option<String> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("8.8.8.8:80").ok()?;
    socket.local_addr().ok().map(|addr| addr.ip().to_string())
}

/// Aynı ağdaki diğer cihazlara "merkezini duyur" yayını yapar ve cevapları toplar.
pub fn discover_hubs(timeout_ms: u64) -> Vec<String> {
    let socket = match UdpSocket::bind("0.0.0.0:0") {
        Ok(socket) => socket,
        Err(_) => return Vec::new(),
    };

    let _ = socket.set_broadcast(true);
    let _ = socket.set_read_timeout(Some(Duration::from_millis(timeout_ms)));

    if socket
        .send_to(DISCOVERY_PREFIX, ("255.255.255.255", DISCOVERY_PORT))
        .is_err()
    {
        return Vec::new();
    }

    let mut found = Vec::new();
    let mut buffer = [0u8; 128];
    let deadline = std::time::Instant::now() + Duration::from_millis(timeout_ms);

    while std::time::Instant::now() < deadline {
        match socket.recv_from(&mut buffer) {
            Ok((len, addr)) => {
                let text = String::from_utf8_lossy(&buffer[..len]).to_string();
                if let Some(rest) = text.strip_prefix("VSN_HUB ") {
                    let url = rest.trim().to_string();
                    if !url.is_empty() && !found.contains(&url) {
                        found.push(url);
                    }
                } else if text.trim() == "VSN_HUB" {
                    let url = format!("http://{}:{}", addr.ip(), HUB_PORT);
                    if !found.contains(&url) {
                        found.push(url);
                    }
                }
            }
            Err(err) => {
                if err.kind() == std::io::ErrorKind::WouldBlock
                    || err.kind() == std::io::ErrorKind::TimedOut
                {
                    break;
                }
            }
        }
    }

    found
}

/// Keşif yayınlarına cevap verir: aynı ağdaki istemciler bu cihazın adresini öğrenir.
pub fn start_discovery_responder() {
    let socket = match UdpSocket::bind(("0.0.0.0", DISCOVERY_PORT)) {
        Ok(socket) => socket,
        Err(err) => {
            log::debug!("LAN discovery responder could not bind: {}", err);
            return;
        }
    };

    thread::spawn(move || {
        let mut buffer = [0u8; 128];
        loop {
            match socket.recv_from(&mut buffer) {
                Ok((len, addr)) => {
                    if buffer[..len].starts_with(DISCOVERY_PREFIX) {
                        let ip = local_ip().unwrap_or_else(|| addr.ip().to_string());
                        let reply = format!("VSN_HUB http://{}:{}", ip, HUB_PORT);
                        let _ = socket.send_to(reply.as_bytes(), addr);
                    }
                }
                Err(err) => {
                    log::debug!("LAN discovery receive error: {}", err);
                }
            }
        }
    });
}

pub fn start_hub(state: Arc<HubState>) {
    let listener = match TcpListener::bind(("0.0.0.0", HUB_PORT)) {
        Ok(listener) => listener,
        Err(err) => {
            log::warn!("LAN sync hub could not bind port {}: {}", HUB_PORT, err);
            return;
        }
    };

    thread::spawn(move || {
        for incoming in listener.incoming() {
            match incoming {
                Ok(stream) => {
                    let state = Arc::clone(&state);
                    thread::spawn(move || {
                        if let Err(err) = handle_connection(stream, state) {
                            log::debug!("LAN sync connection error: {}", err);
                        }
                    });
                }
                Err(err) => log::debug!("LAN sync accept error: {}", err),
            }
        }
    });
}

fn handle_connection(mut stream: TcpStream, state: Arc<HubState>) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(5)))?;

    let mut buffer = Vec::new();
    let mut temp = [0u8; 4096];

    // Başlıkları oku
    let header_end = loop {
        let read = stream.read(&mut temp)?;
        if read == 0 {
            return Ok(());
        }
        buffer.extend_from_slice(&temp[..read]);
        if let Some(pos) = find_header_end(&buffer) {
            break pos;
        }
        if buffer.len() > 64 * 1024 {
            return Ok(());
        }
    };

    let header_text = String::from_utf8_lossy(&buffer[..header_end]).to_string();
    let mut lines = header_text.lines();
    let request_line = lines.next().unwrap_or("");
    let mut parts = request_line.split_whitespace();
    let method = parts.next().unwrap_or("");
    let path = parts.next().unwrap_or("");

    let mut content_length = 0usize;
    for line in lines {
        if let Some((name, value)) = line.split_once(':') {
            if name.eq_ignore_ascii_case("content-length") {
                content_length = value.trim().parse().unwrap_or(0);
            }
        }
    }

    // Gövdeyi oku
    let body_start = header_end + 4;
    let mut body = buffer[body_start..].to_vec();
    while body.len() < content_length {
        let read = stream.read(&mut temp)?;
        if read == 0 {
            break;
        }
        body.extend_from_slice(&temp[..read]);
    }
    body.truncate(content_length);

    match (method, path) {
        ("OPTIONS", _) => respond(&mut stream, 204, "", "application/json"),
        ("GET", "/api/ping") => respond(&mut stream, 200, "{\"ok\":true}", "application/json"),
        ("GET", "/api/version") => {
            let version = state.current_version();
            let body = format!("{{\"version\":{}}}", version);
            respond(&mut stream, 200, &body, "application/json")
        }
        ("GET", "/api/snapshot") => {
            let snapshot = state.get();
            respond(&mut stream, 200, &snapshot, "application/json")
        }
        ("POST", "/api/snapshot") | ("PUT", "/api/snapshot") => {
            let body_text = String::from_utf8_lossy(&body).to_string();
            if serde_json::from_str::<serde_json::Value>(&body_text).is_err() {
                respond(&mut stream, 400, "{\"error\":\"invalid json\"}", "application/json")
            } else if state.same_content(&body_text) {
                // İçerik değişmediyse sürümü artırma; gereksiz senkron döngüsü olmasın.
                let version = state.current_version();
                respond(
                    &mut stream,
                    200,
                    &format!("{{\"ok\":true,\"changed\":false,\"version\":{}}}", version),
                    "application/json",
                )
            } else {
                state.set(body_text);
                let version = state.bump_version();
                respond(
                    &mut stream,
                    200,
                    &format!("{{\"ok\":true,\"changed\":true,\"version\":{}}}", version),
                    "application/json",
                )
            }
        }
        _ => respond(&mut stream, 404, "{\"error\":\"not found\"}", "application/json"),
    }
}

fn find_header_end(buffer: &[u8]) -> Option<usize> {
    buffer.windows(4).position(|w| w == b"\r\n\r\n")
}

fn respond(stream: &mut TcpStream, status: u16, body: &str, content_type: &str) -> std::io::Result<()> {
    let reason = match status {
        200 => "OK",
        204 => "No Content",
        400 => "Bad Request",
        404 => "Not Found",
        _ => "Error",
    };

    let response = format!(
        "HTTP/1.1 {} {}\r\n\
         Content-Type: {}\r\n\
         Content-Length: {}\r\n\
         Access-Control-Allow-Origin: *\r\n\
         Access-Control-Allow-Methods: GET, POST, PUT, OPTIONS\r\n\
         Access-Control-Allow-Headers: Content-Type\r\n\
         Connection: close\r\n\r\n{}",
        status,
        reason,
        content_type,
        body.as_bytes().len(),
        body
    );

    stream.write_all(response.as_bytes())?;
    stream.flush()
}
