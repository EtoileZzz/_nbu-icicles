use serde::Serialize;
use std::time::Duration;

#[derive(Serialize)]
struct PlatformInfo {
    os: &'static str,
    arch: &'static str,
}

#[tauri::command]
async fn fetch_remote_text(url: String) -> Result<String, String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("仅支持 HTTP/HTTPS 远程地址".to_string());
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .user_agent("nbu-icicles-reader/0.1.0")
        .build()
        .map_err(|e| format!("初始化网络客户端失败: {e}"))?;

    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("网络请求失败: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("远程返回状态码 {}: {}", resp.status(), url));
    }

    resp.text()
        .await
        .map_err(|e| format!("读取响应内容失败: {e}"))
}

#[tauri::command]
fn get_platform_info() -> PlatformInfo {
    PlatformInfo {
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            fetch_remote_text,
            get_platform_info
        ])
        .run(tauri::generate_context!())
        .expect("error while running NBU Icicles Reader");
}
