use std::fs::{self, File};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

// Projenin web arayüzünü çalıştıran geliştirme sunucusu. Ekip dosya yazdıkça
// sayfa kendini yeniler; böylece önizleme penceresi ürünün son halini gösterir.
struct Sunucu {
    proje: String,
    cocuk: Child,
    port: u16,
}

static SUNUCU: Mutex<Option<Sunucu>> = Mutex::new(None);

const PENCERE: &str = "urun";
const ADAY_KLASORLER: [&str; 7] = ["", "client", "istemci", "app", "web", "frontend", "ui"];

fn web_klasoru(kok: &Path) -> Option<PathBuf> {
    for ad in ADAY_KLASORLER {
        let klasor = if ad.is_empty() { kok.to_path_buf() } else { kok.join(ad) };
        let Ok(metin) = fs::read_to_string(klasor.join("package.json")) else {
            continue;
        };
        let Ok(deger) = serde_json::from_str::<serde_json::Value>(&metin) else {
            continue;
        };
        if deger.pointer("/scripts/dev").and_then(|betik| betik.as_str()).is_some() {
            return Some(klasor);
        }
    }
    None
}

fn npm(klasor: &Path, args: &[&str], gunluk: &Path) -> Result<Command, String> {
    let cikti = File::create(gunluk).map_err(|_| "Önizleme günlüğü açılamadı".to_string())?;
    let hata = cikti.try_clone().map_err(|_| "Önizleme günlüğü açılamadı".to_string())?;
    #[cfg(windows)]
    let mut komut = {
        let mut komut = Command::new("cmd");
        komut.arg("/C").arg("npm");
        komut.creation_flags(super::PENCERE_YOK);
        komut
    };
    #[cfg(not(windows))]
    let mut komut = Command::new("npm");
    komut
        .args(args)
        .current_dir(klasor)
        .stdin(Stdio::null())
        .stdout(cikti)
        .stderr(hata);
    Ok(komut)
}

fn son_satirlar(gunluk: &Path) -> String {
    let metin = fs::read_to_string(gunluk).unwrap_or_default();
    let satirlar: Vec<&str> = metin.lines().filter(|satir| !satir.trim().is_empty()).collect();
    satirlar[satirlar.len().saturating_sub(12)..].join("\n")
}

fn bos_port() -> Result<u16, String> {
    TcpListener::bind("127.0.0.1:0")
        .and_then(|dinleyici| dinleyici.local_addr())
        .map(|adres| adres.port())
        .map_err(|_| "Boş port bulunamadı".to_string())
}

fn hazir_mi(port: u16) -> bool {
    let adres = SocketAddr::from(([127, 0, 0, 1], port));
    TcpStream::connect_timeout(&adres, Duration::from_millis(300)).is_ok()
}

fn durdur(sunucu: &mut Sunucu) {
    super::sureci_oldur(sunucu.cocuk.id());
    let _ = sunucu.cocuk.kill();
    let _ = sunucu.cocuk.wait();
}

fn baslat(proje_id: &str) -> Result<u16, String> {
    let proje = super::proje_bul(proje_id)?;
    if proje.tur != "klasor" {
        return Err("Ürün önizlemesi yalnız bilgisayardaki klasör projelerinde çalışır.".to_string());
    }
    let kok = super::sohbet_calisma_dizini(&proje)?;
    let web = web_klasoru(&kok)
        .ok_or("Projede çalıştırılabilir bir web arayüzü yok (package.json içinde dev betiği bulunamadı).".to_string())?;
    // Kilit başlatma boyunca tutulur; aynı anda iki sunucu açılmaz.
    let mut kayit = SUNUCU.lock().unwrap_or_else(|hata| hata.into_inner());
    if let Some(sunucu) = kayit.as_mut() {
        if sunucu.proje == proje_id && matches!(sunucu.cocuk.try_wait(), Ok(None)) && hazir_mi(sunucu.port) {
            return Ok(sunucu.port);
        }
    }
    if let Some(mut eski) = kayit.take() {
        durdur(&mut eski);
    }
    let gunluk = super::sohbet_klasoru(proje_id)?.join("onizleme.log");
    if !web.join("node_modules").is_dir() {
        let durum = npm(&web, &["install"], &gunluk)?
            .status()
            .map_err(|hata| format!("npm çalıştırılamadı: {hata}"))?;
        if !durum.success() {
            return Err(format!("Bağımlılıklar kurulamadı (npm install).\n\n{}", son_satirlar(&gunluk)));
        }
    }
    let port = bos_port()?;
    let port_yazi = port.to_string();
    let mut cocuk = npm(
        &web,
        &["run", "dev", "--", "--port", &port_yazi, "--strictPort", "--host", "127.0.0.1"],
        &gunluk,
    )?
    .env("PORT", &port_yazi)
    .env("BROWSER", "none")
    .spawn()
    .map_err(|hata| format!("Geliştirme sunucusu başlatılamadı: {hata}"))?;
    let baslangic = Instant::now();
    while !hazir_mi(port) {
        if let Ok(Some(_)) = cocuk.try_wait() {
            return Err(format!("Geliştirme sunucusu kapandı.\n\n{}", son_satirlar(&gunluk)));
        }
        if baslangic.elapsed() > Duration::from_secs(90) {
            let mut sunucu = Sunucu { proje: proje_id.to_string(), cocuk, port };
            durdur(&mut sunucu);
            return Err(format!("Geliştirme sunucusu 90 saniyede açılmadı.\n\n{}", son_satirlar(&gunluk)));
        }
        thread::sleep(Duration::from_millis(300));
    }
    *kayit = Some(Sunucu { proje: proje_id.to_string(), cocuk, port });
    Ok(port)
}

pub(crate) fn kapat() {
    let mut kayit = SUNUCU.lock().unwrap_or_else(|hata| hata.into_inner());
    if let Some(mut sunucu) = kayit.take() {
        durdur(&mut sunucu);
    }
}

#[tauri::command]
pub(crate) async fn urun_goster(app: tauri::AppHandle, proje: String, odakla: Option<bool>) -> Result<String, String> {
    let odakla = odakla.unwrap_or(true);
    let port = tauri::async_runtime::spawn_blocking(move || baslat(&proje))
        .await
        .map_err(|_| "Önizleme yarıda kaldı".to_string())??;
    let adres = format!("http://127.0.0.1:{port}/");
    let url: tauri::Url = adres.parse().map_err(|_| "Önizleme adresi geçersiz".to_string())?;
    if let Some(pencere) = app.get_webview_window(PENCERE) {
        let ayni = pencere.url().is_ok_and(|eski| eski.port() == url.port());
        if !ayni {
            let _ = pencere.navigate(url);
        }
        if odakla {
            let _ = pencere.unminimize();
            let _ = pencere.show();
            let _ = pencere.set_focus();
        }
        return Ok(adres);
    }
    WebviewWindowBuilder::new(&app, PENCERE, WebviewUrl::External(url))
        .title("Ürün önizleme")
        .inner_size(1100.0, 760.0)
        .focused(odakla)
        .build()
        .map_err(|hata| format!("Önizleme penceresi açılamadı: {hata}"))?;
    Ok(adres)
}
