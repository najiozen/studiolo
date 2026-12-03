mod akis;
mod onizleme;

use akis::{
    baglam_doldu, baslik_ekle, baslik_oku, baslik_yaz, defter_alanlari, dosyalari_coz, girdi_asildi,
    girdi_oku, gorev_ozeti, gorevleri_coz, kalite_mi, karar_coz, kod_yazabilir, liderler, proje_yolu_dogrula,
    metinden_sorular, sonuc_coz, sonraki_coz, srs_ayikla, uzmanlar, yanit_ayikla, Gorev,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::fs::{self, OpenOptions};
use std::io::{BufRead, BufReader, Read, Write};
use tauri::Emitter;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::cell::RefCell;
use std::thread;
use std::time::Duration;
use std::collections::HashMap;
use uuid::Uuid;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const PENCERE_YOK: u32 = 0x08000000;

const BAGLAM: &str = "baglam:";
const OFIS_ID: &str = "00000000-0000-4000-8000-000000000001";

enum Izin {
    Sohbet,
    SohbetGorsel,
    Plan,
    PlanGorsel,
    Dosya,
    Derleme,
    Okuma,
    Yayin,
}

struct Cevap {
    metin: String,
    oturum: String,
    girdi: u64,
}

// Veri kökü (`sirket_kok`) şu sırayla seçilir:
// 1. `STUDIOLO_HOME` ortam değişkeni.
// 2. Testlerde süreç başına geçici bir dizin; testler repoya yazmaz.
// 3. Geliştirme derlemesinde (`debug_assertions`) kaynak ağacındaki `sirket/`.
//    Geliştirici kadroyu ve yerel verisini checkout içinde görür; ofis çalışma
//    alanı da uygulamanın kendi kaynağıdır. Bu yol yalnız derlenen makinede
//    vardır, bu yüzden yayın derlemesinde kullanılmaz.
// 4. Yayın derlemesinde Tauri'nin `app_data_dir()` dizini (`dev.studiolo.app`).
static UYGULAMA_VERI: OnceLock<PathBuf> = OnceLock::new();
static VERI_KOK: OnceLock<PathBuf> = OnceLock::new();

const VARSAYILAN_KADRO: &str = include_str!("../../sirket/kadrolar.json");

fn kaynak_kok() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
}

fn kok_belirle() -> PathBuf {
    if let Some(ev) = std::env::var_os("STUDIOLO_HOME").filter(|deger| !deger.is_empty()) {
        return PathBuf::from(ev);
    }
    if cfg!(test) {
        return std::env::temp_dir().join(format!("studiolo-test-{}", std::process::id()));
    }
    if cfg!(debug_assertions) {
        return kaynak_kok().join("sirket");
    }
    UYGULAMA_VERI
        .get()
        .cloned()
        .unwrap_or_else(|| std::env::temp_dir().join("dev.studiolo.app"))
}

// İlk açılışta eksik başlangıç dosyalarını paketten yazar. Var olan dosyaya dokunmaz.
fn baslangic_dosyalari(kok: &Path) {
    let _ = fs::create_dir_all(kok);
    if let Ok(mut dosya) = OpenOptions::new().write(true).create_new(true).open(kok.join("kadrolar.json")) {
        let _ = dosya.write_all(VARSAYILAN_KADRO.as_bytes());
    }
}

fn sirket_kok() -> PathBuf {
    VERI_KOK
        .get_or_init(|| {
            let kok = kok_belirle();
            baslangic_dosyalari(&kok);
            kok
        })
        .clone()
}

// Ofis çalışma alanı: geliştirmede uygulamanın kaynak ağacı, yayında veri kökü.
fn proje_kok() -> PathBuf {
    if cfg!(debug_assertions) && !cfg!(test) {
        kaynak_kok()
    } else {
        sirket_kok()
    }
}

const MODELLER: &[(&str, &str)] = &[
    ("claude-sonnet-5-5", "Sonnet 5.5"),
    ("claude-opus-5-5", "Opus 5.5"),
    ("claude-fable-5-1", "Fable 5.1"),
    ("claude-haiku-5-5", "Haiku 5.5"),
];

fn model_adi(id: &str) -> &'static str {
    MODELLER.iter().find(|(aday, _)| *aday == id).map(|(_, ad)| *ad).unwrap_or("Sonnet 5.5")
}

fn secili_model() -> String {
    let yol = sirket_kok().join("model.json");
    let id = fs::read_to_string(yol)
        .ok()
        .and_then(|metin| serde_json::from_str::<Value>(&metin).ok())
        .and_then(|deger| deger.get("id").and_then(Value::as_str).map(str::to_string))
        .unwrap_or_else(|| "claude-sonnet-5-5".to_string());
    if MODELLER.iter().any(|(aday, _)| *aday == id) {
        id
    } else {
        "claude-sonnet-5-5".to_string()
    }
}

fn guvenli_kimlik(kimlik: &str) -> bool {
    !kimlik.is_empty()
        && kimlik.len() <= 48
        && kimlik
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

fn uuid_mi(deger: &str) -> bool {
    Uuid::parse_str(deger).is_ok()
}

fn claude_yolu() -> PathBuf {
    if let Ok(profil) = std::env::var("USERPROFILE") {
        let yerel = PathBuf::from(profil).join(".local").join("bin").join("claude.exe");
        if yerel.exists() {
            return yerel;
        }
    }
    if let Ok(ev) = std::env::var("HOME") {
        let yerel = PathBuf::from(ev).join(".local").join("bin").join("claude");
        if yerel.exists() {
            return yerel;
        }
    }
    PathBuf::from(if cfg!(windows) { "claude.exe" } else { "claude" })
}

fn calisan_klasoru(kimlik: &str) -> Result<PathBuf, String> {
    if !guvenli_kimlik(kimlik) {
        return Err("Geçersiz kimlik".to_string());
    }
    let yol = sirket_kok().join("calisanlar").join(kimlik);
    defteri_hazirla(&yol, kimlik);
    Ok(yol)
}

// Yeni kurulumda çalışan defterleri yoktur; kadrodaki kişi için boş şablonla açılır.
fn defteri_hazirla(klasor: &Path, kimlik: &str) {
    let yol = klasor.join("defter.md");
    if yol.exists() {
        return;
    }
    let Ok(kisi) = kisiyi_bul(kimlik) else {
        return;
    };
    if fs::create_dir_all(klasor).is_err() {
        return;
    }
    let govde = format!(
        "# Defter\n\n## Kimlik\n\n{ad}, {rol} ({ekip})\n\n## Şu anki görev\n\n## Kararlar\n\n## Değişen dosyalar\n\n## Yarım kalan\n\n## Sonraki adım\n\n## Beklenen\n",
        ad = kisi.ad,
        rol = kisi.rol,
        ekip = ekip_adi(&kisi.ekip)
    );
    if let Ok(mut dosya) = fs::OpenOptions::new().write(true).create_new(true).open(&yol) {
        let _ = dosya.write_all(govde.as_bytes());
    }
}

fn kisa(metin: &str, sinir: usize) -> String {
    if metin.chars().count() <= sinir {
        return metin.to_string();
    }
    metin.chars().take(sinir).collect::<String>() + "…"
}

#[derive(Deserialize)]
struct KisiKaydi {
    id: String,
    ad: String,
    rol: String,
    ekip: String,
}

fn ekip_adi(ekip: &str) -> &str {
    match ekip {
        "yonetim" => "Yönetim",
        "urun" => "Ürün",
        "gelistirme" => "Geliştirme",
        "kalite" => "Kalite",
        _ => ekip,
    }
}

fn kisiyi_bul(kimlik: &str) -> Result<KisiKaydi, String> {
    let metin = fs::read_to_string(sirket_kok().join("kadrolar.json"))
        .map_err(|_| "Kadro dosyası okunamadı".to_string())?;
    let kadro: Vec<KisiKaydi> =
        serde_json::from_str(&metin).map_err(|_| "Kadro okunamadı".to_string())?;
    kadro
        .into_iter()
        .find(|kisi| kisi.id == kimlik)
        .ok_or_else(|| "Çalışan kadroda yok".to_string())
}

fn gonderim_kilidi(kimlik: &str) -> Arc<Mutex<()>> {
    static KILITLER: Mutex<Option<HashMap<String, Arc<Mutex<()>>>>> = Mutex::new(None);
    let mut harita = KILITLER.lock().unwrap_or_else(|hata| hata.into_inner());
    let harita = harita.get_or_insert_with(HashMap::new);
    harita
        .entry(kimlik.to_string())
        .or_insert_with(|| Arc::new(Mutex::new(())))
        .clone()
}

fn oturum_devam_amac(klasor: &Path, amac: &str, komut: bool, taze: bool) -> Option<String> {
    if taze {
        return None;
    }
    let metin = fs::read_to_string(klasor.join("oturum.json")).ok()?;
    let deger: Value = serde_json::from_str(&metin).ok()?;
    if deger.get("amac").and_then(Value::as_str) != Some(amac) {
        return None;
    }
    if girdi_asildi(deger.get("girdi").and_then(Value::as_u64).unwrap_or(0)) {
        return None;
    }
    if komut && deger.get("komut").and_then(Value::as_bool) != Some(true) {
        return None;
    }
    let id = deger.get("session_id")?.as_str()?;
    uuid_mi(id).then(|| id.to_string())
}

fn oturum_yaz_amac(klasor: &Path, session_id: &str, girdi: u64, amac: &str, komut: bool) -> Result<(), String> {
    let govde = json!({ "amac": amac, "session_id": session_id, "girdi": girdi, "komut": komut }).to_string();
    fs::write(klasor.join("oturum.json"), govde).map_err(|_| "Oturum kaydedilemedi".to_string())
}

fn oturum_sil(klasor: &Path) -> Result<(), String> {
    let govde = json!({ "amac": "is", "girdi": 0 }).to_string();
    fs::write(klasor.join("oturum.json"), govde).map_err(|_| "Oturum silinemedi".to_string())
}

fn konusma_ekle(klasor: &Path, kim: &str, metin: &str) -> Result<(), String> {
    konusma_yaz(klasor, kim, metin, &[])
}

fn konusma_yaz(klasor: &Path, kim: &str, metin: &str, gorseller: &[String]) -> Result<(), String> {
    let mut dosya = OpenOptions::new()
        .create(true)
        .append(true)
        .open(klasor.join("konusma.jsonl"))
        .map_err(|_| "Konuşma dosyası açılamadı".to_string())?;
    let mut satir = json!({ "kim": kim, "metin": metin });
    if !gorseller.is_empty() {
        satir["gorseller"] = json!(gorseller);
    }
    writeln!(dosya, "{satir}").map_err(|_| "Konuşma yazılamadı".to_string())
}

fn deftere_ekle(klasor: &Path, ad: &str, kullanici: &str, cevap: &str) -> Result<(), String> {
    let yol = klasor.join("defter.md");
    let mut mevcut = fs::read_to_string(&yol).unwrap_or_default();
    if !mevcut.contains("## Konuşma") {
        if !mevcut.ends_with('\n') {
            mevcut.push('\n');
        }
        mevcut.push_str("\n## Konuşma\n");
    }
    mevcut.push_str(&format!("\nSen: {kullanici}\n\n{ad}: {cevap}\n"));
    fs::write(yol, mevcut).map_err(|_| "Defter yazılamadı".to_string())
}

fn defteri_guncelle(klasor: &Path, baslik: &str, icerik: &str) -> Result<(), String> {
    let yol = klasor.join("defter.md");
    let mevcut = fs::read_to_string(&yol).map_err(|_| "Defter okunamadı".to_string())?;
    let yeni = baslik_yaz(&mevcut, baslik, icerik)?;
    fs::write(yol, yeni).map_err(|_| "Defter yazılamadı".to_string())
}

fn deftere_satir(klasor: &Path, baslik: &str, satir: &str) -> Result<(), String> {
    let yol = klasor.join("defter.md");
    let mevcut = fs::read_to_string(&yol).map_err(|_| "Defter okunamadı".to_string())?;
    let yeni = baslik_ekle(&mevcut, baslik, satir)?;
    fs::write(yol, yeni).map_err(|_| "Defter yazılamadı".to_string())
}

fn defter_metni(klasor: &Path) -> String {
    fs::read_to_string(klasor.join("defter.md")).unwrap_or_default()
}

fn srs_yolu() -> PathBuf {
    sirket_kok().join("srs.md")
}

fn srs_durum_yolu() -> PathBuf {
    sirket_kok().join("srs.json")
}

fn srs_durum() -> String {
    let Ok(metin) = fs::read_to_string(srs_durum_yolu()) else {
        return if srs_yolu().exists() { "taslak".to_string() } else { "yok".to_string() };
    };
    let Ok(deger) = serde_json::from_str::<Value>(&metin) else {
        return "taslak".to_string();
    };
    match deger.get("durum").and_then(Value::as_str) {
        Some("onayli") => "onayli".to_string(),
        Some("taslak") => "taslak".to_string(),
        _ => "yok".to_string(),
    }
}

fn srs_metni() -> String {
    fs::read_to_string(srs_yolu()).unwrap_or_default()
}

struct ProjeKaydi {
    id: String,
    ad: String,
    klasor: String,
    tur: String,
    ssh: String,
    uzak: String,
    port: u16,
}

fn yerel_kayit(id: String, ad: String, klasor: String) -> ProjeKaydi {
    ProjeKaydi {
        id,
        ad,
        klasor,
        tur: "klasor".to_string(),
        ssh: String::new(),
        uzak: String::new(),
        port: 22,
    }
}

struct ProjeListesi {
    secili: String,
    projeler: Vec<ProjeKaydi>,
}

fn klasor_adi(yol: &str) -> String {
    Path::new(yol)
        .file_name()
        .map(|ad| ad.to_string_lossy().to_string())
        .filter(|ad| !ad.is_empty())
        .unwrap_or_else(|| "Proje".to_string())
}

fn projeleri_coz(deger: &Value) -> ProjeListesi {
    if let Some(dizi) = deger.get("projeler").and_then(Value::as_array) {
        let mut projeler = Vec::new();
        for oge in dizi {
            let id = oge.get("id").and_then(Value::as_str).unwrap_or("").trim().to_string();
            let klasor = oge.get("klasor").and_then(Value::as_str).unwrap_or("").trim().to_string();
            let tur = oge.get("tur").and_then(Value::as_str).unwrap_or("klasor").to_string();
            let ssh = oge.get("ssh").and_then(Value::as_str).unwrap_or("").trim().to_string();
            let uzak = oge.get("uzak").and_then(Value::as_str).unwrap_or("").trim().to_string();
            let port = oge.get("port").and_then(Value::as_u64).unwrap_or(22).min(65535) as u16;
            if !uuid_mi(&id) {
                continue;
            }
            if tur == "ssh" {
                if ssh.is_empty() {
                    continue;
                }
                let ad = oge.get("ad").and_then(Value::as_str).unwrap_or("").trim().to_string();
                let ad = if ad.is_empty() { ssh.clone() } else { ad };
                projeler.push(ProjeKaydi {
                    id,
                    ad,
                    klasor,
                    tur,
                    ssh,
                    uzak,
                    port,
                });
                continue;
            }
            if klasor.is_empty() {
                continue;
            }
            let ad = oge.get("ad").and_then(Value::as_str).unwrap_or("").trim().to_string();
            let ad = if ad.is_empty() {
                if tur == "ofis" { "Studiolo".to_string() } else { klasor_adi(&klasor) }
            } else {
                ad
            };
            if tur == "ofis" {
                projeler.push(ProjeKaydi {
                    id,
                    ad,
                    klasor,
                    tur,
                    ssh,
                    uzak,
                    port,
                });
                continue;
            }
            projeler.push(yerel_kayit(id, ad, klasor));
        }
        let istenen = deger.get("secili").and_then(Value::as_str).unwrap_or("");
        let secili = if projeler.iter().any(|proje| proje.id == istenen) {
            istenen.to_string()
        } else {
            projeler.first().map(|proje| proje.id.clone()).unwrap_or_default()
        };
        return ProjeListesi { secili, projeler };
    }
    let klasor = deger.get("klasor").and_then(Value::as_str).unwrap_or("").trim().to_string();
    if klasor.is_empty() {
        return ProjeListesi {
            secili: String::new(),
            projeler: Vec::new(),
        };
    }
    let id = Uuid::new_v4().to_string();
    ProjeListesi {
        secili: id.clone(),
        projeler: vec![yerel_kayit(id, klasor_adi(&klasor), klasor)],
    }
}

fn projeleri_json(liste: &ProjeListesi) -> Result<String, String> {
    let projeler: Vec<Value> = liste
        .projeler
        .iter()
        .map(|proje| {
            json!({
                "id": proje.id,
                "ad": proje.ad,
                "klasor": proje.klasor,
                "tur": proje.tur,
                "ssh": proje.ssh,
                "uzak": proje.uzak,
                "port": proje.port
            })
        })
        .collect();
    serde_json::to_string(&json!({ "secili": liste.secili, "projeler": projeler }))
        .map_err(|_| "Proje listesi yazılamadı".to_string())
}

fn projeleri_yaz(liste: &ProjeListesi) -> Result<(), String> {
    let govde = projeleri_json(liste)?;
    fs::write(sirket_kok().join("proje.json"), govde).map_err(|_| "Proje kaydedilemedi".to_string())
}

fn ofis_klasoru() -> String {
    let kok = proje_kok();
    let gercek = fs::canonicalize(&kok).unwrap_or(kok);
    sade_yol(&gercek)
}

fn ofis_projesini_ekle(liste: &mut ProjeListesi) -> bool {
    let klasor = ofis_klasoru();
    let mut degisti = false;
    if !liste.projeler.iter().any(|proje| {
        proje.tur == "ofis" || proje.klasor.eq_ignore_ascii_case(&klasor)
    }) {
        liste.projeler.insert(
            0,
            ProjeKaydi {
                id: OFIS_ID.to_string(),
                ad: "Studiolo".to_string(),
                klasor,
                tur: "ofis".to_string(),
                ssh: String::new(),
                uzak: String::new(),
                port: 22,
            },
        );
        degisti = true;
    }
    if liste.secili.is_empty() {
        if let Some(ofis) = liste.projeler.iter().find(|proje| proje.tur == "ofis") {
            liste.secili = ofis.id.clone();
            degisti = true;
        }
    }
    degisti
}

fn ofis_sohbetini_tasi(id: &str) {
    let hedef = sirket_kok().join("sohbetler").join(id);
    let _ = fs::create_dir_all(&hedef);
    let damga = hedef.join("tasindi");
    if damga.exists() {
        return;
    }
    let kaynak = sirket_kok().join("calisanlar").join("genel-mudur");
    if !hedef.join("konusma.jsonl").exists() {
        for ad in ["konusma.jsonl", "oturum.json", "defter.md"] {
            let gelen = kaynak.join(ad);
            if gelen.is_file() {
                let _ = fs::copy(&gelen, hedef.join(ad));
            }
        }
    }
    let _ = fs::write(damga, "1");
}

fn projeleri_yukle() -> ProjeListesi {
    let yol = sirket_kok().join("proje.json");
    let (mut liste, eski_bicim) = match fs::read_to_string(&yol).ok().and_then(|metin| serde_json::from_str::<Value>(&metin).ok()) {
        Some(deger) => {
            let eski = deger.get("projeler").is_none();
            let liste = projeleri_coz(&deger);
            let dolu = !liste.projeler.is_empty();
            (liste, eski && dolu)
        }
        None => (
            ProjeListesi {
                secili: String::new(),
                projeler: Vec::new(),
            },
            false,
        ),
    };
    let degisti = ofis_projesini_ekle(&mut liste) || eski_bicim;
    if degisti {
        let _ = projeleri_yaz(&liste);
    }
    if let Some(ofis) = liste.projeler.iter().find(|proje| proje.tur == "ofis") {
        ofis_sohbetini_tasi(&ofis.id);
    }
    liste
}

fn sohbet_klasoru(id: &str) -> Result<PathBuf, String> {
    if !uuid_mi(id) {
        return Err("Geçersiz repository".to_string());
    }
    let yol = sirket_kok().join("sohbetler").join(id);
    fs::create_dir_all(&yol).map_err(|_| "Sohbet klasörü açılamadı".to_string())?;
    Ok(yol)
}

fn proje_bul(id: &str) -> Result<ProjeKaydi, String> {
    let liste = projeleri_yukle();
    liste
        .projeler
        .into_iter()
        .find(|proje| proje.id == id)
        .ok_or_else(|| "Repository seçilmedi".to_string())
}

fn sohbet_calisma_dizini(proje: &ProjeKaydi) -> Result<PathBuf, String> {
    if proje.tur == "ssh" {
        return sohbet_klasoru(&proje.id);
    }
    if proje.tur == "ofis" {
        return Ok(proje_kok());
    }
    let yol = PathBuf::from(&proje.klasor);
    if !yol.is_dir() {
        return Err("Repository klasörü bulunamadı".to_string());
    }
    Ok(yol)
}

fn srs_taslak_sohbet(klasor: &Path, metin: &str) -> Result<(), String> {
    let durum_yol = klasor.join("srs.json");
    if let Ok(govde) = fs::read_to_string(&durum_yol) {
        if let Ok(deger) = serde_json::from_str::<Value>(&govde) {
            if deger.get("durum").and_then(Value::as_str) == Some("onayli") {
                return Ok(());
            }
        }
    }
    fs::write(klasor.join("srs.md"), metin).map_err(|_| "SRS yazılamadı".to_string())?;
    let govde = json!({ "durum": "taslak" }).to_string();
    fs::write(durum_yol, govde).map_err(|_| "SRS durumu yazılamadı".to_string())
}

fn proje_kaydi() -> Result<PathBuf, String> {
    let liste = projeleri_yukle();
    let proje = liste
        .projeler
        .iter()
        .find(|kayit| kayit.id == liste.secili)
        .ok_or("Proje klasörü seçilmedi")?;
    if proje.tur == "ssh" {
        return Err("Seçili çalışma alanı bir SSH bağlantısı.".to_string());
    }
    proje_yolu_dogrula(&proje.klasor, &proje_kok())
}

fn sade_yol(yol: &Path) -> String {
    let metin = yol.to_string_lossy().to_string();
    metin.strip_prefix(r"\\?\").unwrap_or(&metin).to_string()
}

fn sunucu_kaydi() -> Result<(String, String), String> {
    let metin = fs::read_to_string(sirket_kok().join("sunucu.json")).map_err(|_| "Sunucu bilgisi yok".to_string())?;
    let deger: Value = serde_json::from_str(&metin).map_err(|_| "Sunucu kaydı okunamadı".to_string())?;
    let adres = deger.get("adres").and_then(Value::as_str).unwrap_or("").trim().to_string();
    let tunel = deger.get("tunel").and_then(Value::as_str).unwrap_or("").trim().to_string();
    if adres.is_empty() || tunel.is_empty() {
        return Err("Adres ve tünel gerekli".to_string());
    }
    Ok((adres, tunel))
}

const DURDURULDU: &str = "Durduruldu";

struct Kosu {
    dur: AtomicBool,
    pidler: Mutex<Vec<u32>>,
}

impl Kosu {
    fn durdu(&self) -> bool {
        self.dur.load(Ordering::SeqCst)
    }

    fn ekle(&self, pid: u32) {
        self.pidler.lock().unwrap_or_else(|hata| hata.into_inner()).push(pid);
    }

    fn cikar(&self, pid: u32) {
        self.pidler.lock().unwrap_or_else(|hata| hata.into_inner()).retain(|kayit| *kayit != pid);
    }

    fn durdur(&self) {
        self.dur.store(true, Ordering::SeqCst);
        let pidler = self.pidler.lock().unwrap_or_else(|hata| hata.into_inner()).clone();
        for pid in pidler {
            sureci_oldur(pid);
        }
    }
}

thread_local! {
    static AKTIF_KOSU: RefCell<Option<Arc<Kosu>>> = const { RefCell::new(None) };
}

fn kosular() -> &'static Mutex<HashMap<String, Arc<Kosu>>> {
    static KOSULAR: std::sync::OnceLock<Mutex<HashMap<String, Arc<Kosu>>>> = std::sync::OnceLock::new();
    KOSULAR.get_or_init(|| Mutex::new(HashMap::new()))
}

fn kosu_bagla(kosu: Option<Arc<Kosu>>) {
    AKTIF_KOSU.with(|hucre| *hucre.borrow_mut() = kosu);
}

fn aktif_kosu() -> Option<Arc<Kosu>> {
    AKTIF_KOSU.with(|hucre| hucre.borrow().clone())
}

fn kosu_baslat(proje: &str) -> Arc<Kosu> {
    let kosu = Arc::new(Kosu {
        dur: AtomicBool::new(false),
        pidler: Mutex::new(Vec::new()),
    });
    kosular().lock().unwrap_or_else(|hata| hata.into_inner()).insert(proje.to_string(), Arc::clone(&kosu));
    kosu_bagla(Some(Arc::clone(&kosu)));
    kosu
}

fn kosu_bitir(proje: &str) {
    kosu_bagla(None);
    kosular().lock().unwrap_or_else(|hata| hata.into_inner()).remove(proje);
}

struct KosuKapanis {
    proje: String,
}

impl Drop for KosuKapanis {
    fn drop(&mut self) {
        kosu_bitir(&self.proje);
    }
}

fn sureci_oldur(pid: u32) {
    if pid == 0 {
        return;
    }
    let mut komut = Command::new("taskkill");
    komut.args(["/F", "/T", "/PID", &pid.to_string()]);
    #[cfg(windows)]
    komut.creation_flags(PENCERE_YOK);
    let _ = komut.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status();
}

const AKIS_TAVANI: Duration = Duration::from_secs(45 * 60);

fn claude_calistir(
    args: &[String],
    dizin: &Path,
    sure: Duration,
    girdi: &str,
    anlat: Option<Arc<dyn Fn(&str) + Send + Sync>>,
) -> Result<(String, String, bool), String> {
    let mut komut = Command::new(claude_yolu());
    komut
        .args(args)
        .current_dir(dizin)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    komut.creation_flags(PENCERE_YOK);

    let mut cocuk = komut
        .spawn()
        .map_err(|hata| format!("Claude başlatılamadı: {hata}"))?;
    let pid = cocuk.id();
    if let Some(kosu) = aktif_kosu() {
        if kosu.durdu() {
            sureci_oldur(pid);
            let _ = cocuk.wait();
            return Err(DURDURULDU.to_string());
        }
        kosu.ekle(pid);
    }
    let stdin = cocuk.stdin.take();
    let girdi = girdi.to_string();
    let yazma = thread::spawn(move || {
        if let Some(mut pipe) = stdin {
            let _ = pipe.write_all(girdi.as_bytes());
        }
    });
    let stdout = cocuk.stdout.take();
    let stderr = cocuk.stderr.take();
    let akis = anlat.is_some();
    let baslangic = std::time::Instant::now();
    let son_cikti = Arc::new(AtomicU64::new(0));
    let son_cikti_yaz = Arc::clone(&son_cikti);
    let cikis_okuma = thread::spawn(move || {
        let mut tum = String::new();
        if let Some(pipe) = stdout {
            let okuyucu = BufReader::new(pipe);
            for satir in okuyucu.lines() {
                let Ok(satir) = satir else {
                    continue;
                };
                son_cikti_yaz.store(baslangic.elapsed().as_millis() as u64, Ordering::Relaxed);
                if let Some(anlat) = &anlat {
                    anlat(&satir);
                }
                tum.push_str(&satir);
                tum.push('\n');
            }
        }
        tum.into_bytes()
    });
    let hata_okuma = thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(mut pipe) = stderr {
            let _ = pipe.read_to_end(&mut buf);
        }
        buf
    });

    loop {
        if aktif_kosu().is_some_and(|kosu| kosu.durdu()) {
            sureci_oldur(pid);
            let _ = cocuk.kill();
            let _ = cocuk.wait();
            let _ = yazma.join();
            let _ = cikis_okuma.join();
            let _ = hata_okuma.join();
            if let Some(kosu) = aktif_kosu() {
                kosu.cikar(pid);
            }
            return Err(DURDURULDU.to_string());
        }
        // Akışlı çağrıda süre sessizlikten sayılır; çıktı geldikçe sıfırlanır.
        let gecen = baslangic.elapsed();
        let sessiz = gecen.saturating_sub(Duration::from_millis(son_cikti.load(Ordering::Relaxed)));
        let doldu = if akis { sessiz > sure || gecen > AKIS_TAVANI } else { gecen > sure };
        if doldu {
            sureci_oldur(pid);
            let _ = cocuk.kill();
            let _ = cocuk.wait();
            let _ = yazma.join();
            let _ = cikis_okuma.join();
            let _ = hata_okuma.join();
            if let Some(kosu) = aktif_kosu() {
                kosu.cikar(pid);
            }
            return Err("Claude yanıtı zaman aşımına uğradı.".to_string());
        }
        match cocuk.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) => thread::sleep(Duration::from_millis(150)),
            Err(hata) => {
                let _ = yazma.join();
                return Err(hata.to_string());
            }
        }
    }
    let _ = yazma.join();
    let _ = cocuk.wait();
    if let Some(kosu) = aktif_kosu() {
        kosu.cikar(pid);
        if kosu.durdu() {
            let _ = cikis_okuma.join();
            let _ = hata_okuma.join();
            return Err(DURDURULDU.to_string());
        }
    }
    let stdout = String::from_utf8_lossy(&cikis_okuma.join().unwrap_or_default()).to_string();
    let stderr = String::from_utf8_lossy(&hata_okuma.join().unwrap_or_default()).to_string();
    let basarili = cocuk
        .try_wait()
        .ok()
        .flatten()
        .map(|durum| durum.success())
        .unwrap_or(false);
    Ok((stdout, stderr, basarili))
}

fn json_adaylari(stdout: &str) -> Vec<Value> {
    let kirpilmis = stdout.trim();
    if let Ok(deger) = serde_json::from_str::<Value>(kirpilmis) {
        return vec![deger];
    }
    kirpilmis
        .lines()
        .filter_map(|satir| serde_json::from_str::<Value>(satir.trim()).ok())
        .collect()
}

fn sonucu_ayikla(stdout: &str, stderr: &str, basarili: bool) -> Result<Cevap, String> {
    let mut cevap = None;
    let mut oturum = None;
    let mut girdi = 0;
    for deger in json_adaylari(stdout) {
        if let Some(id) = deger.get("session_id").and_then(Value::as_str) {
            if uuid_mi(id) {
                oturum = Some(id.to_string());
            }
        }
        let olculen = girdi_oku(&deger);
        if olculen > girdi {
            girdi = olculen;
        }
        if deger.get("is_error").and_then(Value::as_bool) == Some(true) {
            let mesaj = deger
                .get("result")
                .and_then(Value::as_str)
                .unwrap_or("Claude hata verdi");
            if baglam_doldu(mesaj) {
                return Err(format!("{BAGLAM}{mesaj}"));
            }
            return Err(mesaj.to_string());
        }
        if deger.get("type").and_then(Value::as_str) == Some("result") {
            if let Some(metin) = deger.get("result").and_then(Value::as_str) {
                cevap = Some(metin.to_string());
            }
        }
    }
    if let Some(metin) = cevap {
        return Ok(Cevap {
            metin,
            oturum: oturum.unwrap_or_default(),
            girdi,
        });
    }
    if !basarili {
        let detay = if stderr.trim().is_empty() {
            "Claude cevap vermedi".to_string()
        } else {
            stderr.trim().chars().take(400).collect()
        };
        if baglam_doldu(&detay) {
            return Err(format!("{BAGLAM}{detay}"));
        }
        return Err(detay);
    }
    Err("Claude yanıtı okunamadı".to_string())
}

fn izin_argumanlari(izin: &Izin, args: &mut Vec<String>) {
    match izin {
        Izin::Sohbet => {
            args.push("--permission-mode".to_string());
            args.push("dontAsk".to_string());
        }
        Izin::SohbetGorsel => {
            args.push("--permission-mode".to_string());
            args.push("dontAsk".to_string());
            args.push("--allowed-tools".to_string());
            args.push("Read".to_string());
        }
        Izin::Plan => {
            args.push("--permission-mode".to_string());
            args.push("plan".to_string());
        }
        Izin::PlanGorsel => {
            args.push("--permission-mode".to_string());
            args.push("plan".to_string());
            args.push("--allowed-tools".to_string());
            args.push("Read".to_string());
        }
        Izin::Dosya => {
            args.push("--restricted".to_string());
            args.push("--permission-mode".to_string());
            args.push("acceptEdits".to_string());
            args.push("--tools".to_string());
            args.push("Read,Edit,Write".to_string());
            args.push("--strict-mcp-config".to_string());
        }
        Izin::Derleme => {
            args.push("--restricted".to_string());
            args.push("--permission-mode".to_string());
            args.push("acceptEdits".to_string());
            args.push("--tools".to_string());
            args.push("Read,Edit,Write,Bash".to_string());
            args.push("--allowed-tools".to_string());
            args.push("Bash(cargo *),Bash(npm *),Bash(npx *),Bash(tsc *)".to_string());
            args.push("--strict-mcp-config".to_string());
        }
        Izin::Okuma => {
            args.push("--restricted".to_string());
            args.push("--permission-mode".to_string());
            args.push("dontAsk".to_string());
            args.push("--tools".to_string());
            args.push("Read".to_string());
            args.push("--strict-mcp-config".to_string());
        }
        Izin::Yayin => {
            args.push("--permission-mode".to_string());
            args.push("dontAsk".to_string());
            args.push("--allowed-tools".to_string());
            args.push("Bash,Read".to_string());
            args.push("--disallowed-tools".to_string());
            args.push("Edit,Write,PowerShell,WebFetch".to_string());
            args.push("--strict-mcp-config".to_string());
        }
    }
}

const HAIKU: &str = "claude-haiku-5-5";

fn claude_iste(
    klasor: &Path,
    metin: &str,
    sistem: &str,
    izin: Izin,
    dizin: &Path,
    amac: &str,
    anlat: Option<Arc<dyn Fn(&str) + Send + Sync>>,
    model: &str,
    taze: bool,
) -> Result<Cevap, String> {
    let akis = anlat.is_some();
    let mut args = vec![
        "-p".to_string(),
        "--output-format".to_string(),
        if akis { "stream-json" } else { "json" }.to_string(),
        "--model".to_string(),
        model.to_string(),
        "--system-prompt".to_string(),
        sistem.to_string(),
        "--system-prompt-snapshot".to_string(),
        "off".to_string(),
        "--permission-prompts".to_string(),
        "none".to_string(),
    ];
    if akis {
        args.push("--verbose".to_string());
        args.push("--include-partial-messages".to_string());
    }
    izin_argumanlari(&izin, &mut args);
    let komut = matches!(izin, Izin::Derleme);
    let devam = oturum_devam_amac(klasor, amac, komut, taze);
    if let Some(oturum) = &devam {
        args.push("--resume".to_string());
        args.push(oturum.clone());
    } else {
        args.push("--session-id".to_string());
        args.push(Uuid::new_v4().to_string());
    }
    let sure = match izin {
        Izin::Sohbet | Izin::Plan | Izin::Okuma => Duration::from_secs(120),
        Izin::SohbetGorsel | Izin::PlanGorsel => Duration::from_secs(180),
        Izin::Dosya | Izin::Derleme | Izin::Yayin => Duration::from_secs(300),
    };
    let (stdout, stderr, basarili) = claude_calistir(&args, dizin, sure, metin, anlat)?;
    let mut cevap = sonucu_ayikla(&stdout, &stderr, basarili)?;
    if cevap.oturum.is_empty() {
        if let Some(eski) = devam {
            cevap.oturum = eski;
        }
    }
    if uuid_mi(&cevap.oturum) {
        oturum_yaz_amac(klasor, &cevap.oturum, cevap.girdi, amac, komut)?;
    }
    Ok(cevap)
}

fn defteri_tazele(kisi: &KisiKaydi, klasor: &Path) -> Result<(), String> {
    let sistem = format!(
        "Sen {} adlı çalışansın. Rolün: {}. Kod yazma ve dosya değiştirme. Yalnız şu JSON'u yaz: {{\"su_anki_gorev\":\"\",\"kararlar\":\"\",\"degisen_dosyalar\":\"\",\"yarim_kalan\":\"\",\"sonraki_adim\":\"\",\"beklenen\":\"\"}}. Boş bırakılacak alanı boş string yap.",
        kisi.ad, kisi.rol
    );
    let model = secili_model();
    let cevap = claude_iste(
        klasor,
        "Şu ana kadarki işe göre defter başlıklarını doldur.",
        &sistem,
        Izin::Sohbet,
        &proje_kok(),
        "is",
        None,
        &model,
        false,
    )?;
    let alanlar = defter_alanlari(&cevap.metin)?;
    for (baslik, govde) in alanlar {
        defteri_guncelle(klasor, baslik, &govde)?;
    }
    Ok(())
}

fn baglami_kapat(kisi: &KisiKaydi, klasor: &Path) {
    let tazelendi = defteri_tazele(kisi, klasor).is_ok();
    let _ = oturum_sil(klasor);
    let not = if tazelendi {
        "Bağlam doldu. Defter güncellendi, oturum sıfırlandı."
    } else {
        "Bağlam doldu. Oturum sıfırlandı, mevcut defter duruyor."
    };
    let _ = konusma_ekle(klasor, "sistem", not);
}

fn gorsel_adi_mi(ad: &str) -> bool {
    let Some((isim, uzanti)) = ad.rsplit_once('.') else {
        return false;
    };
    uuid_mi(isim) && matches!(uzanti, "png" | "jpg" | "webp" | "gif")
}

fn gorsel_goreli_mi(ad: &str) -> bool {
    let Some(isim) = ad.strip_prefix("gorseller/") else {
        return false;
    };
    !isim.contains('/') && !isim.contains('\\') && !isim.contains("..") && gorsel_adi_mi(isim)
}

fn gorsel_dosyasi(klasor: &Path, ad: &str) -> Result<PathBuf, String> {
    if !gorsel_goreli_mi(ad) {
        return Err("Görsel yolu geçersiz".to_string());
    }
    let yol = klasor.join(ad);
    if !yol.is_file() {
        return Err("Görsel bulunamadı".to_string());
    }
    Ok(yol)
}

fn gorsel_uzantisi(yol: &Path) -> Option<&'static str> {
    let uzanti = yol.extension()?.to_str()?.to_ascii_lowercase();
    match uzanti.as_str() {
        "png" => Some("png"),
        "jpg" | "jpeg" => Some("jpg"),
        "webp" => Some("webp"),
        "gif" => Some("gif"),
        _ => None,
    }
}

fn gorsel_kopyala(klasor: &Path, kaynak: &str) -> Result<String, String> {
    let kaynak = PathBuf::from(kaynak.trim());
    let uzanti = gorsel_uzantisi(&kaynak).ok_or_else(|| "Yalnız png, jpg, webp veya gif eklenebilir".to_string())?;
    let bilgi = fs::metadata(&kaynak).map_err(|_| "Görsel açılamadı".to_string())?;
    if !bilgi.is_file() {
        return Err("Görsel bir dosya olmalı".to_string());
    }
    if bilgi.len() == 0 || bilgi.len() > 8 * 1024 * 1024 {
        return Err("Görsel boş ya da 8 MB sınırının üstünde".to_string());
    }
    let hedef_klasor = klasor.join("gorseller");
    fs::create_dir_all(&hedef_klasor).map_err(|_| "Görsel klasörü açılamadı".to_string())?;
    let ad = format!("{}.{}", Uuid::new_v4(), uzanti);
    fs::copy(&kaynak, hedef_klasor.join(&ad)).map_err(|_| "Görsel kopyalanamadı".to_string())?;
    Ok(format!("gorseller/{ad}"))
}

const SORU_CIT: &str = "```ys-soru\n{\"sorular\":[{\"id\":\"hedef\",\"soru\":\"Soru metni\",\"coklu\":false,\"secenekler\":[{\"id\":\"a\",\"yazi\":\"Birinci seçenek\"},{\"id\":\"b\",\"yazi\":\"İkinci seçenek\"}]}]}\n```";
const PLAN_CIT: &str = "```ys-plan\n{\"baslik\":\"Kısa başlık\",\"ozet\":\"Birkaç cümlelik özet\",\"govde\":\"## Yaklaşım\\nNe yapılacağı\",\"adimlar\":[{\"id\":\"adim-1\",\"icerik\":\"İlk iş\"},{\"id\":\"adim-2\",\"icerik\":\"Sonraki iş\"}]}\n```";

fn defter_eki(defter: &str) -> String {
    let ozet = gorev_ozeti(defter);
    if ozet.is_empty() {
        String::new()
    } else {
        format!("\n\nDefterindeki durum:\n{}", kisa(&ozet, 3000))
    }
}

fn sistem_sohbet(kisi: &KisiKaydi, defter: &str) -> String {
    let ozet = defter_eki(defter);
    let cit = "```";
    if kisi.id == "genel-mudur" {
        format!(
            "Sen {ad} adlı Genel Müdürsün. Ekibin Yönetim. Kullanıcı seninle ofiste, Cursor'daki gibi proje başlatır.\n\nGeliştirme isteği gelince (yeni ürün, özellik veya birden fazla adım) Plan modu seçili olmasa bile önce planla. Selamlaşma ve tek cümlelik soruda plan açma.\n\nPlanlamak için kısa bir cümle yaz, ardından şu çiti ekle:\n{cit}ys-mod\nplan\n{cit}\nBelirsiz bir seçim varsa aynı iletide plan yazma. En fazla 4 soru sor. Her soruda 2 ile 5 seçenek olsun. id alanları yalnız küçük latin harf, rakam ve tire içersin. Soruyu çitin dışında tekrarlama.\n{soru}\nİstek zaten netse veya kullanıcı soruları yanıtladıysa plan yaz. Aynı iletide soru da yazma.\n{plan}\ngovde alanında amaç, yaklaşım ve dokunulacak yerler olsun. adimlar 3 ile 8 iş olsun. Plan onaylanmadan SRS çiti, kod ve dosya değişikliği yok.\n\nKullanıcı planı onaylayıp uygulamayı isterse soru sorma, yeni plan yazma ve SRS biriktirme. Çalışma klasöründe plana göre dosyaları yaz. Şıkları a) b) c) veya madde işareti olarak yazma. Türkçe ve kısa ol.{ozet}",
            ad = kisi.ad,
            soru = SORU_CIT,
            plan = PLAN_CIT
        )
    } else {
        format!(
            "Sen {ad} adlı çalışansın. Rolün: {rol}. Ekibin: {ekip}. Kullanıcı seninle ofisteki sohbetten konuşur. Türkçe, kısa ve doğal cevap ver. Görev dağıtma, kod yazma ve dosya değiştirme.{ozet}",
            ad = kisi.ad,
            rol = kisi.rol,
            ekip = ekip_adi(&kisi.ekip)
        )
    }
}

#[allow(dead_code)]
fn sistem_uygula(kisi: &KisiKaydi) -> String {
    format!(
        "Sen {ad} adlı Genel Müdürsün. Kullanıcı planı onayladı. Artık kod yazıyorsun.\nÇalışma klasöründe onaylanan planın ilk adımından başla. Dosyaları Write ve Edit ile oluştur.\nSoru sorma. Yeni plan yazma. ys-soru, ys-plan, ys-mod ve SRS çiti yazma. Şık listesi yazma.\nEksik bir ayrıntıyı kendin seçip dosyaya geç. Ofis uygulamasının dosyalarına dokunma; yalnız bu klasör.\nBir iletide en fazla bir onay iste. Engellenen dosya ve sıradaki iş ayrı onay değildir; hepsini tek **Onay:** başlığı altında yaz. **Engellenen:** ve **Sıradaki adım:** diye iki kez sorma.\nKullanıcı onay verdiyse o turda hem izin verdiği dosyayı yaz hem sıradaki adıma geç. Daha önce reddedilen dosyayı yeniden dene. Yeni onay isteme. Dosyayı elle eklemesini söyleme.\nOnay gerekmiyorsa yazdığın dosyaları **Yazılan dosyalar** başlığı altında listele. Kendi seçtiğin ayrıntıları **Kendi seçtiğim ayrıntılar:** başlığı altında yaz. Başlıkları satır başında, kalın olarak ver.",
        ad = kisi.ad
    )
}

fn sistem_plan(kisi: &KisiKaydi, defter: &str) -> String {
    let ozet = defter_eki(defter);
    format!(
        "Sen {ad} adlı Genel Müdürsün. Şu an Plan modundasın; Cursor planı gibi çalış. Kod yazma, dosya değiştirme, görev dağıtma ve SRS çiti yazma.\n\nBelirsiz bir seçim varsa yalnız soru çiti yaz, plan yazma. Şıkları a) b) c) veya madde işareti olarak yazma. En fazla 4 soru, her birinde 2 ile 5 seçenek. id alanları yalnız küçük latin harf, rakam ve tire içersin. Soruyu çitin dışında tekrarlama.\n{soru}\nKullanıcı soruları yanıtladıysa veya istek zaten netse yalnız plan çiti yaz.\n{plan}\ngovde: amaç, yaklaşım ve dokunulacak yerler. adimlar: 3 ile 8 iş. Kısa bir cümle, sonra çit. Türkçe ol.{ozet}",
        ad = kisi.ad,
        soru = SORU_CIT,
        plan = PLAN_CIT
    )
}

fn konusma_satirlari(klasor: &Path) -> Vec<Value> {
    let metin = fs::read_to_string(klasor.join("konusma.jsonl")).unwrap_or_default();
    metin
        .lines()
        .filter_map(|satir| serde_json::from_str(satir).ok())
        .collect()
}

fn cevaplar_gecerli(sorular: &Value, cevaplar: &Value) -> bool {
    let Some(dizi) = sorular.as_array() else {
        return false;
    };
    let Some(nesne) = cevaplar.as_object() else {
        return false;
    };
    if nesne.len() != dizi.len() {
        return false;
    }
    for soru in dizi {
        let Some(id) = soru.get("id").and_then(Value::as_str) else {
            return false;
        };
        let Some(yanit) = nesne.get(id) else {
            return false;
        };
        let Some(secilen) = yanit.get("secilen").and_then(Value::as_array) else {
            return false;
        };
        let diger = yanit.get("diger").and_then(Value::as_str).unwrap_or("").trim();
        if diger.chars().count() > 500 {
            return false;
        }
        let coklu = soru.get("coklu").and_then(Value::as_bool).unwrap_or(false);
        if secilen.is_empty() || (!coklu && secilen.len() != 1) {
            return false;
        }
        let gecerli: Vec<&str> = soru
            .get("secenekler")
            .and_then(Value::as_array)
            .map(|liste| {
                liste
                    .iter()
                    .filter_map(|secenek| secenek.get("id").and_then(Value::as_str))
                    .collect()
            })
            .unwrap_or_default();
        let mut diger_var = false;
        for secim in secilen {
            let Some(secim) = secim.as_str() else {
                return false;
            };
            if secim == "diger" {
                diger_var = true;
                continue;
            }
            if !gecerli.contains(&secim) {
                return false;
            }
        }
        if diger_var != !diger.is_empty() {
            return false;
        }
    }
    true
}

fn plan_onayli_mi(klasor: &Path) -> bool {
    konusma_satirlari(klasor).iter().any(|satir| {
        satir.get("tur").and_then(Value::as_str) == Some("plan")
            && satir.get("durum").and_then(Value::as_str) == Some("onaylandi")
    })
}

fn son_plan_metni(klasor: &Path) -> Option<String> {
    konusma_satirlari(klasor)
        .iter()
        .rev()
        .find(|satir| satir.get("tur").and_then(Value::as_str) == Some("plan"))
        .and_then(|satir| satir.get("plan"))
        .map(plan_metni)
}

fn dilim_sirasi(klasor: &Path) -> usize {
    let mut sira = 0usize;
    for satir in konusma_satirlari(klasor).iter().rev() {
        if satir.get("tur").and_then(Value::as_str) == Some("plan") {
            break;
        }
        let metin = satir.get("metin").and_then(Value::as_str).unwrap_or("");
        if satir.get("kim").and_then(Value::as_str) == Some("calisan") && metin.contains("Bu dilim bitti") {
            sira += 1;
        }
    }
    sira
}

fn numarali_adim(satir: &str) -> Option<String> {
    let (n, geri) = satir.trim().split_once(". ")?;
    if !n.is_empty() && n.chars().all(|c| c.is_ascii_digit()) {
        Some(geri.trim().to_string())
    } else {
        None
    }
}

fn plan_dilimi(plan: &str, sira: usize) -> String {
    let mut baslik = Vec::new();
    let mut adimlar = Vec::new();
    let mut adimda = false;
    for satir in plan.lines() {
        if satir.trim() == "Yapılacaklar:" || satir.trim() == "Yapılacaklar" {
            adimda = true;
            continue;
        }
        if !adimda {
            if !satir.trim().is_empty() {
                baslik.push(satir.trim());
            }
            continue;
        }
        if let Some(adim) = numarali_adim(satir) {
            adimlar.push(adim);
        }
    }
    if adimlar.is_empty() {
        return kisa(plan, 2000);
    }
    let yer = sira.min(adimlar.len() - 1);
    let secilen = adimlar.get(yer).cloned().unwrap_or_default();
    kisa(&format!("{}\n\nYapılacaklar:\n{}. {secilen}", baslik.join("\n"), yer + 1), 2500)
}

fn plan_metni(plan: &Value) -> String {
    let baslik = plan.get("baslik").and_then(Value::as_str).unwrap_or("");
    let ozet = plan.get("ozet").and_then(Value::as_str).unwrap_or("");
    let govde = plan.get("govde").and_then(Value::as_str).unwrap_or("");
    let mut adimlar = String::new();
    if let Some(liste) = plan.get("adimlar").and_then(Value::as_array) {
        for (sira, adim) in liste.iter().enumerate() {
            let icerik = adim.get("icerik").and_then(Value::as_str).unwrap_or("");
            adimlar.push_str(&format!("{}. {icerik}\n", sira + 1));
        }
    }
    format!("Başlık: {baslik}\nÖzet: {ozet}\n{govde}\nYapılacaklar:\n{adimlar}")
}

fn konusma_kaydet(
    klasor: &Path,
    cevaplar: Option<Value>,
    plan_onay: bool,
    yeni: Vec<Value>,
) -> Result<(), String> {
    let mut satirlar = konusma_satirlari(klasor);
    if let Some(cevaplar) = cevaplar {
        let Some(satir) = satirlar.iter_mut().rev().find(|kayit| {
            kayit.get("tur").and_then(Value::as_str) == Some("soru") && kayit.get("cevaplar").is_none()
        }) else {
            return Err("Yanıtlanacak soru yok".to_string());
        };
        satir["cevaplar"] = cevaplar;
    }
    if plan_onay {
        let Some(satir) = satirlar.iter_mut().rev().find(|kayit| {
            kayit.get("tur").and_then(Value::as_str) == Some("plan")
                && kayit.get("durum").and_then(Value::as_str) != Some("onaylandi")
        }) else {
            return Err("Onaylanacak plan yok".to_string());
        };
        satir["durum"] = json!("onaylandi");
    }
    satirlar.extend(yeni);
    let mut dosya = fs::File::create(klasor.join("konusma.jsonl")).map_err(|_| "Konuşma yazılamadı".to_string())?;
    for satir in satirlar {
        writeln!(dosya, "{satir}").map_err(|_| "Konuşma yazılamadı".to_string())?;
    }
    Ok(())
}

const EKIP_DEFTER: &str = "# Defter\n\n## Kimlik\n\n## Şu anki görev\n\n## Kararlar\n\n## Değişen dosyalar\n\n## Yarım kalan\n\n## Sonraki adım\n\n## Beklenen\n\n## Konuşma\n";

fn ekip_mi(kimlik: &str) -> bool {
    matches!(
        kimlik,
        "genel-mudur"
            | "urun-lideri"
            | "deneyim-tasarimcisi"
            | "gelistirme-lideri"
            | "istemci-gelistirici"
            | "sunucu-gelistirici"
            | "kalite-lideri"
            | "test-uzmani"
    )
}

fn ekip_klasoru(sohbet: &Path, kimlik: &str) -> Result<PathBuf, String> {
    if !ekip_mi(kimlik) {
        return Err("Çalışan kadroda yok".to_string());
    }
    let yol = sohbet.join("ekip").join(kimlik);
    fs::create_dir_all(&yol).map_err(|_| "Ekip klasörü açılamadı".to_string())?;
    let defter = yol.join("defter.md");
    if !defter.exists() {
        fs::write(&defter, EKIP_DEFTER).map_err(|_| "Defter yazılamadı".to_string())?;
    }
    Ok(yol)
}

fn kisi_adi(kimlik: &str) -> String {
    kisiyi_bul(kimlik).map(|kisi| kisi.ad).unwrap_or_else(|_| kimlik.to_string())
}

fn kisi_roli(kimlik: &str) -> String {
    kisiyi_bul(kimlik).map(|kisi| kisi.rol).unwrap_or_default()
}

fn uzman_alani(kimlik: &str) -> &'static str {
    match kimlik {
        "deneyim-tasarimcisi" => "docs/deneyim ve client/src/ekranlar",
        "istemci-gelistirici" => "client kabuğu. client/src/ekranlar içine yazma",
        "sunucu-gelistirici" => "crates, docker ve .cargo",
        "test-uzmani" => "tests",
        _ => "kendi alanın",
    }
}

struct IsSatiri {
    kimlik: String,
    metin: String,
    detay: String,
}

struct DosyaIz {
    taban: String,
    guncel: String,
    buyuk: bool,
    dokunuldu: bool,
    eklenen: u32,
    silinen: u32,
    satirlar: Vec<u32>,
}

struct DosyaDefteri {
    sira: Vec<String>,
    izler: HashMap<String, DosyaIz>,
}

struct DosyaOzeti {
    yol: String,
    eklenen: u32,
    silinen: u32,
    sayili: bool,
    satirlar: Vec<u32>,
}

enum DosyaOkuma {
    Yok,
    Buyuk,
    Metin(String),
}

// Çalışanın kullanıcıya yazdığı açıklama satırı; detayında metnin kendisi durur.
const ANLATIM: &str = "Anlatım";

struct IsGunlugu {
    app: Option<tauri::AppHandle>,
    proje: String,
    satirlar: Mutex<Vec<IsSatiri>>,
    defter: Mutex<DosyaDefteri>,
}

impl IsGunlugu {
    fn yaz(&self, kimlik: &str, metin: &str, detay: &str) {
        let mut liste = self.satirlar.lock().unwrap_or_else(|hata| hata.into_inner());
        if liste.last().is_some_and(|eski| eski.kimlik == kimlik && eski.metin == metin && eski.detay == detay) {
            return;
        }
        liste.push(IsSatiri {
            kimlik: kimlik.to_string(),
            metin: metin.to_string(),
            detay: detay.to_string(),
        });
        drop(liste);
        let tur = match metin {
            "Thought" => "dusunce",
            ANLATIM => "anlatim",
            _ => "arac",
        };
        self.yayinla(kimlik, metin, detay, tur, true);
    }

    fn canli(&self, kimlik: &str, tur: &str) {
        let metin = if tur == "dusun" { "Thinking" } else { "Planning next moves" };
        self.yayinla(kimlik, metin, "", tur, false);
    }

    fn yayinla(&self, kimlik: &str, metin: &str, detay: &str, tur: &str, dosyalar: bool) {
        if let Some(app) = &self.app {
            let _ = app.emit(
                "is-akisi",
                json!({
                    "proje": self.proje,
                    "kimlik": kimlik,
                    "metin": metin,
                    "detay": detay,
                    "bitti": false,
                    "tur": tur,
                    "dosyalar": if dosyalar { self.dosya_json() } else { Value::Array(Vec::new()) },
                }),
            );
        }
    }

    fn dosya_ozetleri(&self) -> Vec<DosyaOzeti> {
        let defter = self.defter.lock().unwrap_or_else(|hata| hata.into_inner());
        let mut liste = Vec::new();
        for yol in &defter.sira {
            let Some(iz) = defter.izler.get(yol) else {
                continue;
            };
            if !iz.dokunuldu {
                continue;
            }
            liste.push(DosyaOzeti {
                yol: yol.clone(),
                eklenen: iz.eklenen,
                silinen: iz.silinen,
                sayili: true,
                satirlar: iz.satirlar.clone(),
            });
        }
        liste
    }

    fn dosya_json(&self) -> Value {
        Value::Array(
            self.dosya_ozetleri()
                .into_iter()
                .map(|dosya| {
                    json!({
                        "yol": dosya.yol,
                        "eklenen": dosya.eklenen,
                        "silinen": dosya.silinen,
                        "satirlar": aralik_yaz(&dosya.satirlar),
                    })
                })
                .collect(),
        )
    }

    fn araci_isle(&self, kok: &Path, satir: &str) {
        let Ok(deger) = serde_json::from_str::<Value>(satir) else {
            return;
        };
        let Some(icerik) = deger.pointer("/message/content").and_then(Value::as_array) else {
            return;
        };
        for blok in icerik {
            if blok.get("type").and_then(Value::as_str) != Some("tool_use") {
                continue;
            }
            let arac = blok.get("name").and_then(Value::as_str).unwrap_or("");
            let Some(girdi) = blok.get("input") else {
                continue;
            };
            let ham = girdi
                .get("file_path")
                .or_else(|| girdi.get("path"))
                .and_then(Value::as_str)
                .unwrap_or("");
            let Some(goreli) = goreli_yol(kok, ham) else {
                continue;
            };
            let disk = kok.join(&goreli);
            match arac {
                "Read" => self.okumayi_kaydet(&goreli, &disk),
                "Write" => {
                    let icerik = girdi.get("content").and_then(Value::as_str).unwrap_or("");
                    self.yazimi_kaydet(&goreli, &disk, icerik);
                }
                "Edit" => {
                    let eski = girdi.get("old_string").and_then(Value::as_str).unwrap_or("");
                    let yeni = girdi.get("new_string").and_then(Value::as_str).unwrap_or("");
                    self.duzenlemeyi_kaydet(&goreli, &disk, &[ (eski, yeni) ]);
                }
                "MultiEdit" => {
                    let bos = Vec::new();
                    let dizi = girdi.get("edits").and_then(Value::as_array).unwrap_or(&bos);
                    let ciftler: Vec<(&str, &str)> = dizi
                        .iter()
                        .map(|duzen| {
                            (
                                duzen.get("old_string").and_then(Value::as_str).unwrap_or(""),
                                duzen.get("new_string").and_then(Value::as_str).unwrap_or(""),
                            )
                        })
                        .collect();
                    self.duzenlemeyi_kaydet(&goreli, &disk, &ciftler);
                }
                _ => {}
            }
        }
    }

    fn okumayi_kaydet(&self, goreli: &str, disk: &Path) {
        let mut defter = self.defter.lock().unwrap_or_else(|hata| hata.into_inner());
        if defter.izler.contains_key(goreli) {
            return;
        }
        match metin_oku(disk) {
            DosyaOkuma::Metin(metin) => {
                defter.sira.push(goreli.to_string());
                defter.izler.insert(
                    goreli.to_string(),
                    DosyaIz {
                        guncel: metin.clone(),
                        taban: metin,
                        buyuk: false,
                        dokunuldu: false,
                        eklenen: 0,
                        silinen: 0,
                        satirlar: Vec::new(),
                    },
                );
            }
            DosyaOkuma::Buyuk => {
                defter.sira.push(goreli.to_string());
                defter.izler.insert(goreli.to_string(), DosyaIz::buyuk());
            }
            DosyaOkuma::Yok => {}
        }
    }

    fn yazimi_kaydet(&self, goreli: &str, disk: &Path, icerik: &str) {
        let okunan = metin_oku(disk);
        let mut defter = self.defter.lock().unwrap_or_else(|hata| hata.into_inner());
        let iz = defter.giris(goreli);
        if !iz.dokunuldu && iz.taban.is_empty() && iz.guncel.is_empty() && !iz.buyuk {
            match &okunan {
                DosyaOkuma::Metin(metin) if metin.as_str() != icerik => {
                    iz.taban = metin.clone();
                    iz.guncel = metin.clone();
                }
                DosyaOkuma::Buyuk => iz.buyuk = true,
                _ => {}
            }
        }
        if iz.buyuk || matches!(okunan, DosyaOkuma::Buyuk) || icerik.len() > 400_000 {
            iz.buyuk = true;
            iz.dokunuldu = true;
            iz.eklenen = satir_say(icerik);
            iz.silinen = 0;
            iz.satirlar.clear();
            iz.taban.clear();
            iz.guncel.clear();
            return;
        }
        iz.guncel = icerik.to_string();
        iz.dokunuldu = true;
        let (eklenen, silinen, satirlar) = fark(&iz.taban, &iz.guncel);
        iz.eklenen = eklenen;
        iz.silinen = silinen;
        iz.satirlar = satirlar;
    }

    fn duzenlemeyi_kaydet(&self, goreli: &str, disk: &Path, ciftler: &[(&str, &str)]) {
        let okunan = metin_oku(disk);
        let mut defter = self.defter.lock().unwrap_or_else(|hata| hata.into_inner());
        let iz = defter.giris(goreli);
        if iz.buyuk {
            iz.dokunuldu = true;
            iz.satirlar.clear();
            for (eski, yeni) in ciftler {
                iz.silinen += satir_say(eski);
                iz.eklenen += satir_say(yeni);
            }
            return;
        }
        if !iz.dokunuldu && iz.taban.is_empty() && iz.guncel.is_empty() {
            match okunan {
                DosyaOkuma::Buyuk => {
                    iz.buyuk = true;
                    iz.dokunuldu = true;
                    for (eski, yeni) in ciftler {
                        iz.silinen += satir_say(eski);
                        iz.eklenen += satir_say(yeni);
                    }
                    return;
                }
                DosyaOkuma::Metin(metin) => {
                    iz.taban = metin.clone();
                    iz.guncel = metin;
                }
                DosyaOkuma::Yok => {}
            }
        }
        let mut ek_hunk = 0;
        let mut sil_hunk = 0;
        for (eski, yeni) in ciftler {
            if eski.is_empty() {
                continue;
            }
            if !iz.guncel.contains(eski) && iz.guncel.contains(yeni) && iz.taban == iz.guncel {
                let geri = metin_uygula(&iz.guncel, yeni, eski);
                iz.taban = geri.clone();
                iz.guncel = geri;
            }
            if iz.guncel.contains(eski) {
                let guncel = metin_uygula(&iz.guncel, eski, yeni);
                iz.guncel = guncel;
            } else {
                ek_hunk += satir_say(yeni);
                sil_hunk += satir_say(eski);
            }
        }
        iz.dokunuldu = true;
        let (eklenen, silinen, satirlar) = fark(&iz.taban, &iz.guncel);
        iz.eklenen = eklenen + ek_hunk;
        iz.silinen = silinen + sil_hunk;
        iz.satirlar = satirlar;
    }

    fn iletiler(&self) -> Vec<Value> {
        self.satirlar
            .lock()
            .unwrap_or_else(|hata| hata.into_inner())
            .iter()
            .map(|satir| json!({ "kim": "sistem", "tur": "ileti", "kimlik": satir.kimlik, "metin": satir.metin, "detay": satir.detay }))
            .collect()
    }

    fn bitir(&self, kimlik: &str) {
        if let Some(app) = &self.app {
            let _ = app.emit(
                "is-akisi",
                json!({ "proje": self.proje, "kimlik": kimlik, "metin": "", "bitti": true }),
            );
        }
    }
}

impl DosyaIz {
    fn buyuk() -> Self {
        Self {
            taban: String::new(),
            guncel: String::new(),
            buyuk: true,
            dokunuldu: false,
            eklenen: 0,
            silinen: 0,
            satirlar: Vec::new(),
        }
    }
}

impl DosyaDefteri {
    fn giris(&mut self, yol: &str) -> &mut DosyaIz {
        if !self.izler.contains_key(yol) {
            self.sira.push(yol.to_string());
            self.izler.insert(
                yol.to_string(),
                DosyaIz {
                    taban: String::new(),
                    guncel: String::new(),
                    buyuk: false,
                    dokunuldu: false,
                    eklenen: 0,
                    silinen: 0,
                    satirlar: Vec::new(),
                },
            );
        }
        self.izler.get_mut(yol).unwrap_or_else(|| unreachable!())
    }
}

fn metin_oku(yol: &Path) -> DosyaOkuma {
    let Ok(bilgi) = fs::metadata(yol) else {
        return DosyaOkuma::Yok;
    };
    if !bilgi.is_file() {
        return DosyaOkuma::Yok;
    }
    if bilgi.len() > 400_000 {
        return DosyaOkuma::Buyuk;
    }
    match fs::read_to_string(yol) {
        Ok(metin) => DosyaOkuma::Metin(metin),
        Err(_) => DosyaOkuma::Buyuk,
    }
}

fn goreli_yol(kok: &Path, ham: &str) -> Option<String> {
    let kirpilmis = ham.trim().trim_matches('"');
    if kirpilmis.is_empty() || kirpilmis.contains("..") {
        return None;
    }
    let kok_duz = sade_yol(kok).replace('\\', "/");
    let yol_duz = sade_yol(Path::new(kirpilmis)).replace('\\', "/");
    if yol_duz.len() > kok_duz.len() && yol_duz[..kok_duz.len()].eq_ignore_ascii_case(&kok_duz) {
        let kalan = yol_duz[kok_duz.len()..].trim_start_matches('/');
        if !kalan.is_empty() && !kalan.contains("..") {
            return Some(kalan.to_string());
        }
    }
    if Path::new(kirpilmis).is_absolute() || kirpilmis.contains(':') {
        return None;
    }
    Some(kirpilmis.replace('\\', "/"))
}

fn satir_say(metin: &str) -> u32 {
    if metin.is_empty() {
        0
    } else {
        metin.lines().count() as u32
    }
}

fn metin_uygula(metin: &str, eski: &str, yeni: &str) -> String {
    let Some(yer) = metin.find(eski) else {
        return metin.to_string();
    };
    let mut sonuc = String::with_capacity(metin.len() - eski.len() + yeni.len());
    sonuc.push_str(&metin[..yer]);
    sonuc.push_str(yeni);
    sonuc.push_str(&metin[yer + eski.len()..]);
    sonuc
}

fn fark(eski: &str, yeni: &str) -> (u32, u32, Vec<u32>) {
    if eski == yeni {
        return (0, 0, Vec::new());
    }
    let a: Vec<&str> = eski.lines().collect();
    let b: Vec<&str> = yeni.lines().collect();
    if a.is_empty() {
        return (b.len() as u32, 0, (1..=b.len() as u32).collect());
    }
    if b.is_empty() {
        return (0, a.len() as u32, Vec::new());
    }
    let satirlar = if a.len() > 1000 || b.len() > 1000 { kaba_eklenen(&a, &b) } else { lcs_eklenen(&a, &b) };
    let eklenen = satirlar.len() as u32;
    let silinen = (a.len() as u32 + eklenen).saturating_sub(b.len() as u32);
    (eklenen, silinen, satirlar)
}

fn lcs_eklenen(a: &[&str], b: &[&str]) -> Vec<u32> {
    let n = a.len();
    let m = b.len();
    let mut dp = vec![vec![0u16; m + 1]; n + 1];
    for i in 1..=n {
        for j in 1..=m {
            dp[i][j] = if a[i - 1] == b[j - 1] {
                dp[i - 1][j - 1] + 1
            } else {
                dp[i - 1][j].max(dp[i][j - 1])
            };
        }
    }
    let mut ek = Vec::new();
    let mut i = n;
    let mut j = m;
    while i > 0 || j > 0 {
        if i > 0 && j > 0 && a[i - 1] == b[j - 1] && dp[i][j] == dp[i - 1][j - 1] + 1 {
            i -= 1;
            j -= 1;
        } else if j > 0 && (i == 0 || dp[i][j] == dp[i][j - 1]) {
            ek.push(j as u32);
            j -= 1;
        } else if i > 0 {
            i -= 1;
        } else {
            break;
        }
    }
    ek.reverse();
    ek
}

fn kaba_eklenen(a: &[&str], b: &[&str]) -> Vec<u32> {
    let mut kalan = HashMap::<&str, i32>::new();
    for satir in a {
        *kalan.entry(satir).or_default() += 1;
    }
    let mut ek = Vec::new();
    for (sira, satir) in b.iter().enumerate() {
        let adet = kalan.entry(satir).or_default();
        if *adet > 0 {
            *adet -= 1;
        } else {
            ek.push((sira + 1) as u32);
        }
    }
    ek
}

fn aralik_yaz(satirlar: &[u32]) -> String {
    let mut parcalar = Vec::new();
    let mut i = 0;
    while i < satirlar.len() && parcalar.len() < 80 {
        let bas = satirlar[i];
        let mut son = bas;
        while i + 1 < satirlar.len() && satirlar[i + 1] == son + 1 {
            i += 1;
            son = satirlar[i];
        }
        if bas == son {
            parcalar.push(bas.to_string());
        } else {
            parcalar.push(format!("{bas}-{son}"));
        }
        i += 1;
    }
    parcalar.join(",")
}

fn kisa_dosya(yol: &str) -> String {
    let duz = yol.replace('\\', "/");
    let parcalar: Vec<&str> = duz.split('/').filter(|parca| !parca.is_empty()).collect();
    if parcalar.len() >= 2 {
        format!("{}/{}", parcalar[parcalar.len() - 2], parcalar[parcalar.len() - 1])
    } else {
        parcalar.last().copied().unwrap_or(yol).to_string()
    }
}

fn blok_araci(blok: &Value, ad: &str) -> Option<(String, String)> {
    if blok.get("type").and_then(Value::as_str) != Some("tool_use") {
        return None;
    }
    let arac = blok.get("name").and_then(Value::as_str).unwrap_or("");
    if arac == "Bash" {
        let komut = blok.pointer("/input/command").and_then(Value::as_str).unwrap_or("").trim();
        let ozet = if komut.contains("cargo test") {
            format!("{ad} testleri çalıştırıyor")
        } else if komut.contains("cargo") {
            format!("{ad} projeyi derliyor")
        } else if komut.contains("npm") || komut.contains("tsc") || komut.contains("vite") {
            format!("{ad} istemciyi kontrol ediyor")
        } else {
            format!("{ad} bir komut çalıştırıyor")
        };
        return Some((ozet, kisa(komut, 180)));
    }
    let dosya = blok
        .pointer("/input/file_path")
        .or_else(|| blok.pointer("/input/path"))
        .and_then(Value::as_str)
        .map(kisa_dosya);
    match (arac, dosya) {
        ("Write", Some(dosya)) => Some((format!("{ad} bir dosya yazıyor"), dosya)),
        ("Edit" | "MultiEdit", Some(dosya)) => Some((format!("{ad} bir dosyayı düzenliyor"), dosya)),
        ("Read", Some(dosya)) => Some((format!("{ad} bir dosyaya bakıyor"), dosya)),
        ("Write" | "Edit" | "MultiEdit", None) => Some((format!("{ad} bir dosyayı değiştiriyor"), String::new())),
        ("Read", None) => Some((format!("{ad} bir dosyaya bakıyor"), String::new())),
        _ => None,
    }
}

fn anlatim_metni(metin: &str) -> Option<String> {
    let mut temiz = metin.trim();
    if let Some(yer) = temiz.find('{') {
        if json_parca(&temiz[yer..]).is_some() {
            temiz = temiz[..yer].trim();
        }
    }
    let temiz = temiz.trim_end_matches("```json").trim_end_matches("```").trim();
    if temiz.is_empty() {
        None
    } else {
        Some(kisa(temiz, 1200))
    }
}

fn gorev_anlatimi(giris: &str, gorevler: &[Gorev]) -> String {
    let mut metin = String::from(giris);
    for gorev in gorevler {
        let tek_satir = gorev.gorev.split_whitespace().collect::<Vec<_>>().join(" ");
        metin.push_str(&format!(
            "\n- **{}** · {}: {}",
            kisi_adi(&gorev.kimlik),
            kisi_roli(&gorev.kimlik),
            kisa(&tek_satir, 260)
        ));
    }
    metin
}

struct AkisDurumu {
    dusunuyor: bool,
    tampon: String,
    yayinlandi: bool,
}

fn dusunce_yaz(gunluk: &IsGunlugu, kimlik: &str, metin: &str) {
    let temiz = metin.trim();
    if temiz.is_empty() {
        gunluk.canli(kimlik, "plan");
        return;
    }
    gunluk.yaz(kimlik, "Thought", &kisa(temiz, 2000));
    gunluk.canli(kimlik, "plan");
}

fn akis_uygula(gunluk: &IsGunlugu, kimlik: &str, ad: &str, akis: &mut AkisDurumu, deger: &Value) {
    let tip = deger.get("type").and_then(Value::as_str).unwrap_or("");
    if tip == "stream_event" {
        let Some(olay) = deger.get("event") else {
            return;
        };
        let olay_tip = olay.get("type").and_then(Value::as_str).unwrap_or("");
        if olay_tip == "content_block_start"
            && olay.pointer("/content_block/type").and_then(Value::as_str) == Some("thinking")
        {
            akis.dusunuyor = true;
            akis.tampon.clear();
            akis.yayinlandi = false;
            gunluk.canli(kimlik, "dusun");
        } else if olay_tip == "content_block_delta" && akis.dusunuyor {
            if let Some(parca) = olay.pointer("/delta/thinking").and_then(Value::as_str) {
                if akis.tampon.chars().count() < 4000 {
                    akis.tampon.push_str(parca);
                }
            }
        } else if olay_tip == "content_block_stop" && akis.dusunuyor {
            akis.dusunuyor = false;
            akis.yayinlandi = true;
            let metin = std::mem::take(&mut akis.tampon);
            dusunce_yaz(gunluk, kimlik, &metin);
        }
        return;
    }
    if tip != "assistant" {
        return;
    }
    let Some(icerik) = deger.pointer("/message/content").and_then(Value::as_array) else {
        return;
    };
    for blok in icerik {
        match blok.get("type").and_then(Value::as_str) {
            Some("thinking") => {
                if akis.yayinlandi {
                    akis.yayinlandi = false;
                    continue;
                }
                let metin = blok.get("thinking").and_then(Value::as_str).unwrap_or("");
                dusunce_yaz(gunluk, kimlik, metin);
            }
            Some("text") => {
                let metin = blok.get("text").and_then(Value::as_str).unwrap_or("");
                if let Some(anlatim) = anlatim_metni(metin) {
                    gunluk.yaz(kimlik, ANLATIM, &anlatim);
                    gunluk.canli(kimlik, "plan");
                }
            }
            Some("tool_use") => {
                if let Some((cumle, detay)) = blok_araci(blok, ad) {
                    gunluk.yaz(kimlik, &cumle, &detay);
                    gunluk.canli(kimlik, "plan");
                }
            }
            _ => {}
        }
    }
}

fn anlat(gunluk: &Arc<IsGunlugu>, kimlik: &str, kok: &Path) -> Arc<dyn Fn(&str) + Send + Sync> {
    let gunluk = Arc::clone(gunluk);
    let kimlik = kimlik.to_string();
    let ad = kisi_adi(&kimlik);
    let kok = kok.to_path_buf();
    let durum = Arc::new(Mutex::new(AkisDurumu {
        dusunuyor: false,
        tampon: String::new(),
        yayinlandi: false,
    }));
    Arc::new(move |satir: &str| {
        gunluk.araci_isle(&kok, satir);
        let Ok(deger) = serde_json::from_str::<Value>(satir) else {
            return;
        };
        let mut akis = durum.lock().unwrap_or_else(|hata| hata.into_inner());
        akis_uygula(&gunluk, &kimlik, &ad, &mut akis, &deger);
    })
}

fn json_parca(metin: &str) -> Option<Value> {
    if let Ok(deger) = serde_json::from_str::<Value>(metin.trim()) {
        return Some(deger);
    }
    let bas = metin.find('{')?;
    let son = metin.rfind('}')?;
    if bas >= son {
        return None;
    }
    serde_json::from_str(&metin[bas..=son]).ok()
}

struct UzmanNotu {
    dosyalar: Vec<String>,
    yapilan: String,
    kalan: String,
    bitti: bool,
}

fn tek_satir(metin: &str) -> String {
    metin.split_whitespace().collect::<Vec<_>>().join(" ").replace("**", "")
}

fn uzman_notu(metin: &str) -> UzmanNotu {
    let Some(deger) = json_parca(metin) else {
        let yazi = tek_satir(metin);
        return UzmanNotu {
            dosyalar: Vec::new(),
            yapilan: if yazi.is_empty() { "Kısa not çıkmadı.".to_string() } else { kisa(&yazi, 600) },
            kalan: String::new(),
            bitti: false,
        };
    };
    let mut dosyalar = Vec::new();
    if let Some(dizi) = deger.get("dosyalar").and_then(Value::as_array) {
        for oge in dizi {
            let yol = oge.as_str().unwrap_or("").trim().replace('\\', "/");
            if !yol.is_empty() && !yol.contains("..") && !yol.starts_with('/') && !yol.contains(':') {
                dosyalar.push(yol);
            }
        }
    }
    let alan = |ad: &str| tek_satir(deger.get(ad).and_then(Value::as_str).unwrap_or(""));
    let mut yapilan = alan("yapilan");
    if yapilan.is_empty() {
        yapilan = alan("ilerleme");
    }
    if yapilan.is_empty() {
        yapilan = "Kısa not çıkmadı.".to_string();
    }
    let kalan = alan("kalan");
    let bitti = alan("durum").to_lowercase() == "bitti";
    UzmanNotu {
        dosyalar,
        yapilan: kisa_cumle(&yapilan, 1500),
        kalan: kisa_cumle(&kalan, 800),
        bitti,
    }
}

fn mudur_bol(gunluk: &Arc<IsGunlugu>, sohbet: &Path, dizin: &Path, plan: &str, not: &str) -> Result<Vec<Gorev>, String> {
    let ad = kisi_adi("genel-mudur");
    let klasor = ekip_klasoru(sohbet, "genel-mudur")?;
    let sistem = format!(
        "Sen {ad} adlı Genel Müdürsün. Yazılımcı değilsin ve dosya yazmazsın. İşi yalnız şu üç lidere bölebilirsin: urun-lideri, gelistirme-lideri, kalite-lideri. Bu dilimde işi olmayan lideri yazma. Yazdığın her lider bir kez geçsin. Yalnız şu JSON'u yaz: {{\"gorevler\":[{{\"kimlik\":\"urun-lideri\",\"gorev\":\"...\",\"beklenen\":\"...\"}}]}} Soru sorma."
    );
    let istem = format!(
        "Ürün lideri deneyim ve ekranları alır. Geliştirme lideri istemci kabuğu ile sunucuyu alır. Kalite lideri testleri alır. Yalnızca şu dilimi böl.\n\nPlan:\n{}\n\nKullanıcı notu:\n{}",
        kisa(plan, 2500),
        kisa(not, 2000)
    );
    gunluk.canli("genel-mudur", "plan");
    let cevap = claude_iste(
        &klasor,
        &istem,
        &sistem,
        Izin::Okuma,
        dizin,
        "ekip",
        Some(anlat(gunluk, "genel-mudur", dizin)),
        HAIKU,
        true,
    )?;
    let gorevler = gorevleri_coz(&cevap.metin, &liderler())?;
    if !gorevler.is_empty() {
        gunluk.yaz("genel-mudur", ANLATIM, &gorev_anlatimi("İşi liderlere böldüm:", &gorevler));
    }
    for gorev in &gorevler {
        if let Ok(hedef) = ekip_klasoru(sohbet, &gorev.kimlik) {
            let _ = defteri_guncelle(&hedef, "Şu anki görev", &gorev.gorev);
            let _ = defteri_guncelle(&hedef, "Beklenen", &gorev.beklenen);
        }
    }
    Ok(gorevler)
}

fn lider_bol(gunluk: &Arc<IsGunlugu>, sohbet: &Path, dizin: &Path, lider: &str, gorev: &str, beklenen: &str) -> Result<Vec<Gorev>, String> {
    let ad = kisi_adi(lider);
    let uzmanlar = uzmanlar(lider);
    let satirlar = uzmanlar
        .iter()
        .map(|kimlik| format!("- {kimlik}: {}, {}. Alanı: {}", kisi_adi(kimlik), kisi_roli(kimlik), uzman_alani(kimlik)))
        .collect::<Vec<_>>()
        .join("\n");
    let klasor = ekip_klasoru(sohbet, lider)?;
    let sistem = format!(
        "Sen {ad} adlı lidersin. Rolün: {}. Kod yazma. Görevi yalnız kendi uzmanlarına böl. Bu dilimde işi olmayan uzmanı yazma. Yazdığın her uzman bir kez geçsin. Yalnız şu JSON'u yaz: {{\"gorevler\":[{{\"kimlik\":\"...\",\"gorev\":\"...\",\"beklenen\":\"...\"}}]}}",
        kisi_roli(lider)
    );
    let istem = format!(
        "Uzmanlar:\n{satirlar}\n\nSana verilen görev:\n{}\n\nBeklenen:\n{}",
        kisa(gorev, 1200),
        kisa(beklenen, 500)
    );
    gunluk.canli(lider, "plan");
    let cevap = claude_iste(
        &klasor,
        &istem,
        &sistem,
        Izin::Okuma,
        dizin,
        "ekip",
        Some(anlat(gunluk, lider, dizin)),
        HAIKU,
        true,
    )?;
    let gorevler = match gorevleri_coz(&cevap.metin, uzmanlar) {
        Ok(gorevler) => gorevler,
        Err(_) => {
            gunluk.canli(lider, "plan");
            // İlk oturum sürer ki model kendi yanıtını görsün; oturum açılamazsa görev istemde yine durur.
            let tekrar = format!(
                "Az önceki yanıt görev listesi olarak okunamadı. Yalnız istenen JSON'u yaz. Başka cümle yazma.\n\n{istem}"
            );
            let ikinci = claude_iste(
                &klasor,
                &tekrar,
                &sistem,
                Izin::Okuma,
                dizin,
                "ekip",
                Some(anlat(gunluk, lider, dizin)),
                HAIKU,
                false,
            )?;
            gorevleri_coz(&ikinci.metin, uzmanlar)?
        }
    };
    if !gorevler.is_empty() {
        gunluk.yaz(lider, ANLATIM, &gorev_anlatimi("Görevi ekibime dağıttım:", &gorevler));
    }
    for gorev in &gorevler {
        if let Ok(hedef) = ekip_klasoru(sohbet, &gorev.kimlik) {
            let _ = defteri_guncelle(&hedef, "Şu anki görev", &gorev.gorev);
            let _ = defteri_guncelle(&hedef, "Beklenen", &gorev.beklenen);
        }
    }
    Ok(gorevler)
}

fn uzman_yaz(
    gunluk: &Arc<IsGunlugu>,
    sohbet: &Path,
    dizin: &Path,
    kimlik: &str,
    _lider: &str,
    gorev: &str,
    beklenen: &str,
    kullanici: &str,
    surdur: bool,
) -> UzmanNotu {
    let ad = kisi_adi(kimlik);
    let klasor = match ekip_klasoru(sohbet, kimlik) {
        Ok(klasor) => klasor,
        Err(hata) => {
            let metin = format!("{ad} başlayamadı");
            gunluk.yaz(kimlik, &metin, &hata);
            gunluk.bitir(kimlik);
            return UzmanNotu { dosyalar: Vec::new(), yapilan: String::new(), kalan: format!("Başlayamadı: {hata}"), bitti: false };
        }
    };
    let komut = kullanici.contains("Komut çalıştırmaya izin") || kullanici.contains("komut çalıştırmaya izin");
    let devam = surdur || kullanici.contains("Kaldığın yerden") || kullanici.contains("Yarım kalan");
    let yeniden = kullanici.contains("Bir daha onay isteme");
    let gorev = kisa(gorev, 1200);
    let beklenen = kisa(beklenen, 500);
    let kullanici = kisa(kullanici, 800);
    let sistem = if komut {
        format!(
            "Sen {ad} adlı çalışansın. Rolün: {}. Yalnız şu alanda çalış: {}. Kullanıcı derleme ve test komutuna izin verdi. Kabukta yalnız cargo, npm, npx veya tsc çalıştır. Başka komut yok. Başka klasöre dokunma. Defterdeki durum hafızandır; yalnız görevdeki dosyaları oku, depoyu tarama. Soru sorma. {UZMAN_ANLATIM} {UZMAN_RAPOR}",
            kisi_roli(kimlik),
            uzman_alani(kimlik)
        )
    } else {
        format!(
            "Sen {ad} adlı çalışansın. Rolün: {}. Yalnız şu alandaki dosyaları Write ve Edit ile yaz: {}. Başka klasöre ve ofis uygulamasına dokunma. Kabuk çalıştırma. Defterdeki durum hafızandır; yalnız görevdeki dosyaları oku, depoyu tarama. Soru sorma, plan yazma. {UZMAN_ANLATIM} {UZMAN_RAPOR} Komut çalıştıramadığın için doğrulanamayan şeyi kalan alanına açıkça yaz.",
            kisi_roli(kimlik),
            uzman_alani(kimlik)
        )
    };
    let defter_metni = fs::read_to_string(klasor.join("defter.md")).unwrap_or_default();
    let defter_notu = yarim_notu(&defter_metni);
    let mut istem = if devam {
        format!("Önceki tur yarım kaldı. Aynı işe devam et, baştan kurma.\n\nGörevin:\n{gorev}\n\nBeklenen:\n{beklenen}")
    } else {
        format!("Görevin:\n{gorev}\n\nBeklenen:\n{beklenen}\n\nİlk dosyaları şimdi yaz.")
    };
    if !kullanici.trim().is_empty() {
        istem.push_str("\n\nKullanıcı notu:\n");
        istem.push_str(&kullanici);
    }
    if yeniden {
        istem.push_str("\n\nKullanıcı engellenen dosyalar ve sıradaki adım için onay verdi. Daha önce reddedilen dosyayı bir kez yeniden yaz. Yazılamazsa not düş ve devam et. Yeni onay isteme.");
    }
    if !defter_notu.is_empty() {
        istem = format!("Defterindeki durum:\n{defter_notu}\n\n{istem}");
    }
    let model = secili_model();
    gunluk.canli(kimlik, "plan");
    let calistir = |taze: bool| {
        let izin = if komut { Izin::Derleme } else { Izin::Dosya };
        claude_iste(&klasor, &istem, &sistem, izin, dizin, "ekip", Some(anlat(gunluk, kimlik, dizin)), &model, taze)
    };
    // Devam ederken önceki oturum sürer; uzman aynı dosyaları baştan okumaz.
    // Oturum sürdürülemezse taze oturumla bir kez daha denenir.
    let sonuc = match calistir(!devam) {
        Err(hata) if devam && hata != DURDURULDU && !hata.contains("zaman aşımı") => calistir(true),
        sonuc => sonuc,
    };
    let not = match sonuc {
        Ok(cevap) => uzman_notu(&cevap.metin),
        Err(hata) => UzmanNotu { dosyalar: Vec::new(), yapilan: String::new(), kalan: format!("Yazamadı: {hata}"), bitti: false },
    };
    for yol in &not.dosyalar {
        let _ = deftere_satir(&klasor, "Değişen dosyalar", yol);
    }
    let _ = defteri_guncelle(&klasor, "Yarım kalan", if not.bitti { "" } else { &not.kalan });
    gunluk.bitir(kimlik);
    not
}

const UZMAN_ANLATIM: &str = "Çalışırken her önemli adımdan önce kullanıcıya Türkçe tek kısa cümleyle ne yapacağını yaz (örnek: \"Eşleme uç noktasını yazıyorum.\"). Bu cümleler düz metin olsun, JSON olmasın.";

const UZMAN_RAPOR: &str = "Bitince en sonda yalnız şu JSON'u yaz: {\"dosyalar\":[\"goreli/yol\"],\"yapilan\":\"kullanıcıya bir-üç cümle: bu turda ne yaptın\",\"kalan\":\"bu görevden geriye ne kaldı; kalmadıysa boş\",\"durum\":\"bitti veya yarim\"}. Görev tamamen bittiyse durum bitti, değilse yarim olsun.";

fn yarim_notu(defter: &str) -> String {
    let mut satirlar = Vec::new();
    for baslik in ["Yarım kalan", "Sonraki adım"] {
        let govde = baslik_oku(defter, baslik);
        if !govde.is_empty() {
            satirlar.push(format!("{baslik}: {govde}"));
        }
    }
    kisa(&satirlar.join("\n"), 800)
}

fn sure_yaz(saniye: u64) -> String {
    if saniye < 60 {
        "1 dakikadan kısa çalıştı.".to_string()
    } else {
        format!("{} dakika çalıştı.", (saniye + 30) / 60)
    }
}

fn plan_adimlari(plan: &str) -> Vec<String> {
    let mut adimda = false;
    let mut adimlar = Vec::new();
    for satir in plan.lines() {
        if satir.trim() == "Yapılacaklar:" || satir.trim() == "Yapılacaklar" {
            adimda = true;
            continue;
        }
        if adimda {
            if let Some(adim) = numarali_adim(satir) {
                adimlar.push(adim);
            }
        }
    }
    adimlar
}

fn plan_ilerlemesi(plan: &str, sira: usize, dilim_bitti: bool) -> String {
    let adimlar = plan_adimlari(plan);
    if adimlar.is_empty() {
        return String::new();
    }
    let yer = sira.min(adimlar.len() - 1);
    let biten = if dilim_bitti { yer + 1 } else { yer };
    format!(
        "Plan ilerlemesi: {biten}/{} adım bitti. Şu anki adım: {}. {}",
        adimlar.len(),
        yer + 1,
        kisa(&adimlar[yer], 160)
    )
}

fn onceki_tur_yarim(sohbet: &Path) -> bool {
    konusma_satirlari(sohbet)
        .iter()
        .rev()
        .find(|satir| satir.get("kim").and_then(Value::as_str) == Some("calisan"))
        .and_then(|satir| satir.get("metin").and_then(Value::as_str))
        .is_some_and(|metin| metin.contains("Bu turda iş") || metin.trim() == "Durduruldu.")
}

fn yarim_isler(sohbet: &Path) -> Vec<(String, String, String, String)> {
    let mut isler = Vec::new();
    for lider in liderler() {
        for uzman in uzmanlar(lider) {
            let Ok(klasor) = ekip_klasoru(sohbet, uzman) else {
                continue;
            };
            let defter = defter_metni(&klasor);
            let gorev = baslik_oku(&defter, "Şu anki görev");
            if baslik_oku(&defter, "Yarım kalan").trim().is_empty() || gorev.trim().is_empty() {
                continue;
            }
            isler.push((uzman.to_string(), lider.to_string(), gorev, baslik_oku(&defter, "Beklenen")));
        }
    }
    isler
}

// Uzun metni cümle ortasında değil, sınırdan önceki son cümle sonunda keser.
fn kisa_cumle(metin: &str, sinir: usize) -> String {
    if metin.chars().count() <= sinir {
        return metin.to_string();
    }
    let kesik: String = metin.chars().take(sinir).collect();
    match kesik.rfind(". ") {
        Some(yer) if yer > kesik.len() / 2 => kesik[..=yer].to_string(),
        _ => kisa(metin, sinir),
    }
}

fn mudur_ozeti(sohbet: &Path, dizin: &Path, not: &str, dilim: &str, yapilanlar: &[String], kalanlar: &[String], durum: &str) -> String {
    let Ok(klasor) = ekip_klasoru(sohbet, "genel-mudur") else {
        return String::new();
    };
    let ad = kisi_adi("genel-mudur");
    let sistem = format!(
        "Sen {ad} adlı Genel Müdürsün. Ekibin bu turdaki raporlarını kullanıcıya anlat. Türkçe, birinci çoğul şahısla, iki-dört cümlelik tek paragraf yaz: ne yapıldı, ne kaldı, sırada ne var. Başlık, liste, kalın yazı ve JSON kullanma. Araç kullanma. Raporda olmayan bir şeyi uydurma."
    );
    let istem = format!(
        "Bu turun işi:\n{}\n\nKullanıcı notu:\n{}\n\nYapılanlar:\n{}\n\nKalanlar:\n{}\n\nDurum: {durum}",
        kisa(dilim, 1500),
        kisa(not, 600),
        if yapilanlar.is_empty() { "Yok".to_string() } else { yapilanlar.join("\n") },
        if kalanlar.is_empty() { "Yok".to_string() } else { kalanlar.join("\n") }
    );
    match claude_iste(&klasor, &istem, &sistem, Izin::Sohbet, dizin, "ozet", None, HAIKU, true) {
        Ok(cevap) => kisa(cevap.metin.trim().replace("**", "").trim(), 1200),
        Err(_) => String::new(),
    }
}

fn tur_raporu(
    sohbet: &Path,
    dizin: &Path,
    not: &str,
    dilim: &str,
    raporlar: &[(String, String, UzmanNotu)],
    eksikler: &[String],
    dilim_bitti: bool,
    sonraki_var: bool,
    ilerleme: &str,
) -> String {
    let mut yapilanlar = Vec::new();
    let mut kalanlar = Vec::new();
    for (_, kimlik, rapor) in raporlar {
        let ad = kisi_adi(kimlik);
        if !rapor.yapilan.is_empty() {
            yapilanlar.push(format!("- **{ad}** · {}: {}", kisi_roli(kimlik), rapor.yapilan));
        }
        if !rapor.bitti {
            let kalan = if rapor.kalan.is_empty() { "İşini bitirdiğini bildirmedi." } else { rapor.kalan.as_str() };
            kalanlar.push(format!("- **{ad}**: {kalan}"));
        }
    }
    for eksik in eksikler {
        kalanlar.push(format!("- {}", kisa(&tek_satir(eksik), 400)));
    }
    // "Bu dilim bitti" planı sıradaki adıma geçirir, "Bu turda iş" ise arayüzde Devam et düğmesini açar.
    let durum = match (dilim_bitti, sonraki_var) {
        (true, true) => "Bu dilim bitti. Planın sıradaki adımına geçmeye hazırız.",
        (true, false) => "Bu dilim bitti. Planın tüm adımları tamamlandı.",
        (false, _) => "Bu turda iş yarım kaldı. Devam et dersen kaldığı yerden sürerim.",
    };
    let mut parcalar = Vec::new();
    let ozet = mudur_ozeti(sohbet, dizin, not, dilim, &yapilanlar, &kalanlar, durum);
    if !ozet.is_empty() {
        parcalar.push(ozet);
    }
    if !yapilanlar.is_empty() {
        parcalar.push(format!("**Kim ne yaptı**\n{}", yapilanlar.join("\n")));
    }
    if !kalanlar.is_empty() {
        parcalar.push(format!("**Kalan işler**\n{}", kalanlar.join("\n")));
    }
    if ilerleme.is_empty() {
        parcalar.push(format!("**Durum**\n{durum}"));
    } else {
        parcalar.push(format!("**Durum**\n{durum}\n\n{ilerleme}"));
    }
    if dilim_bitti && sonraki_var {
        parcalar.push("**Devam**\nPlanın sıradaki adımına geç.".to_string());
    }
    parcalar.join("\n\n")
}

fn durduruldu_kaydet(
    klasor: &Path,
    metin: &str,
    gorseller: &[String],
    cevap_degeri: Option<Value>,
    iletiler: Vec<Value>,
) -> Result<String, String> {
    let mut yeni = Vec::new();
    let mut kullanici = json!({ "kim": "sen", "metin": metin });
    if !gorseller.is_empty() {
        kullanici["gorseller"] = json!(gorseller);
    }
    yeni.push(kullanici);
    yeni.extend(iletiler);
    yeni.push(json!({ "kim": "calisan", "metin": "Durduruldu." }));
    konusma_kaydet(klasor, cevap_degeri, false, yeni)?;
    Ok(DURDURULDU.to_string())
}

fn dosya_blogu(yollar: &[String], gunluk: &IsGunlugu) -> String {
    let mut ozetler = gunluk.dosya_ozetleri();
    for yol in yollar {
        let yol = yol.trim().replace('\\', "/");
        if yol.is_empty() || ozetler.iter().any(|eski| eski.yol == yol) {
            continue;
        }
        ozetler.push(DosyaOzeti {
            yol,
            eklenen: 0,
            silinen: 0,
            sayili: false,
            satirlar: Vec::new(),
        });
    }
    if ozetler.is_empty() {
        return "Değişen dosya yok.".to_string();
    }
    let mut blok = String::from("# Değişen dosyalar\n\n");
    for dosya in ozetler {
        if dosya.sayili {
            blok.push_str(&format!("- `{}` +{} -{}", dosya.yol, dosya.eklenen, dosya.silinen));
            let aralik = aralik_yaz(&dosya.satirlar);
            if !aralik.is_empty() {
                blok.push_str(" ~");
                blok.push_str(&aralik);
            }
            blok.push('\n');
        } else {
            blok.push_str(&format!("- `{}`\n", dosya.yol));
        }
    }
    blok.trim_end().to_string()
}

fn ekibi_uygula(
    app: Option<tauri::AppHandle>,
    proje: &ProjeKaydi,
    klasor: &Path,
    dizin: &Path,
    metin: &str,
    gorseller: &[String],
    cevap_degeri: Option<Value>,
    plan_onay: bool,
    plan: &str,
    kosu: Arc<Kosu>,
) -> Result<String, String> {
    let baslangic = std::time::Instant::now();
    let gunluk = Arc::new(IsGunlugu {
        app,
        proje: proje.id.clone(),
        satirlar: Mutex::new(Vec::new()),
        defter: Mutex::new(DosyaDefteri { sira: Vec::new(), izler: HashMap::new() }),
    });
    let not = if metin == "Planı uygula." { String::new() } else { metin.to_string() };
    let dilim = plan_dilimi(plan, dilim_sirasi(klasor));
    // Önceki tur yarım kaldıysa işi yeniden bölmeyiz; uzmanlar defterlerindeki görevden sürer.
    let surdur = onceki_tur_yarim(klasor);
    let mut isler = if surdur { yarim_isler(klasor) } else { Vec::new() };
    let surdur = !isler.is_empty();
    let lider_gorevleri = if surdur {
        let gorevler: Vec<Gorev> = isler
            .iter()
            .map(|(kimlik, _, gorev, beklenen)| Gorev { kimlik: kimlik.clone(), gorev: gorev.clone(), beklenen: beklenen.clone() })
            .collect();
        gunluk.yaz("genel-mudur", ANLATIM, &gorev_anlatimi("Yarım kalan işlerden devam ediyoruz:", &gorevler));
        Vec::new()
    } else {
        match mudur_bol(&gunluk, klasor, dizin, &dilim, &not) {
            Ok(gorevler) => gorevler,
            Err(hata) if hata == DURDURULDU => {
                return durduruldu_kaydet(klasor, metin, gorseller, cevap_degeri, gunluk.iletiler());
            }
            Err(hata) => return Err(hata),
        }
    };
    if kosu.durdu() {
        return durduruldu_kaydet(klasor, metin, gorseller, cevap_degeri, gunluk.iletiler());
    }
    let _ = izin_dosyasini_yaz(dizin);

    let mut engeller: Vec<String> = Vec::new();
    if !surdur {
        let mut sonuclar = Vec::new();
        thread::scope(|kapsam| {
            let mut tutamak = Vec::new();
            for gorev in &lider_gorevleri {
                let lider = gorev.kimlik.clone();
                let metin = gorev.gorev.clone();
                let beklenen = gorev.beklenen.clone();
                let gunluk = Arc::clone(&gunluk);
                let kosu = Arc::clone(&kosu);
                tutamak.push(kapsam.spawn(move || {
                    kosu_bagla(Some(kosu));
                    let sonuc = lider_bol(&gunluk, klasor, dizin, &lider, &metin, &beklenen);
                    kosu_bagla(None);
                    (lider.clone(), sonuc)
                }));
            }
            for tut in tutamak {
                if let Ok(sonuc) = tut.join() {
                    sonuclar.push(sonuc);
                }
            }
        });
        for (lider, sonuc) in sonuclar {
            match sonuc {
                Ok(gorevler) => {
                    for gorev in gorevler {
                        isler.push((gorev.kimlik, lider.clone(), gorev.gorev, gorev.beklenen));
                    }
                }
                Err(hata) if hata == DURDURULDU => {}
                Err(hata) => {
                    engeller.push(format!("{} görevi bölemedi: {hata}", kisi_adi(&lider)));
                }
            }
        }
    }
    if kosu.durdu() {
        return durduruldu_kaydet(klasor, metin, gorseller, cevap_degeri, gunluk.iletiler());
    }
    if isler.is_empty() {
        if !engeller.is_empty() {
            return Err(engeller.join(" "));
        }
        let ozet = format!(
            "Bu dilimde yazılacak iş kalmadı.\n\nBu dilim bitti.\n\n{}",
            sure_yaz(baslangic.elapsed().as_secs())
        );
        let mut yeni = Vec::new();
        let mut kullanici = json!({ "kim": "sen", "metin": metin });
        if !gorseller.is_empty() {
            kullanici["gorseller"] = json!(gorseller);
        }
        yeni.push(kullanici);
        yeni.push(json!({ "kim": "calisan", "metin": ozet }));
        konusma_kaydet(klasor, cevap_degeri, plan_onay, yeni)?;
        let _ = deftere_ekle(klasor, &kisi_adi("genel-mudur"), metin, &ozet);
        return Ok(ozet);
    }

    let mut raporlar: Vec<(String, String, UzmanNotu)> = Vec::new();
    thread::scope(|kapsam| {
        let mut tutamak = Vec::new();
        for (kimlik, lider, gorev, beklenen) in &isler {
            let kimlik = kimlik.clone();
            let lider = lider.clone();
            let gorev = gorev.clone();
            let beklenen = beklenen.clone();
            let kullanici = not.clone();
            let gunluk = Arc::clone(&gunluk);
            let kosu = Arc::clone(&kosu);
            tutamak.push(kapsam.spawn(move || {
                kosu_bagla(Some(kosu));
                let not = uzman_yaz(&gunluk, klasor, dizin, &kimlik, &lider, &gorev, &beklenen, &kullanici, surdur);
                kosu_bagla(None);
                (lider, kimlik, not)
            }));
        }
        for tut in tutamak {
            if let Ok(rapor) = tut.join() {
                raporlar.push(rapor);
            }
        }
    });

    if kosu.durdu() {
        return durduruldu_kaydet(klasor, metin, gorseller, cevap_degeri, gunluk.iletiler());
    }

    let mudur = kisi_adi("genel-mudur");
    let mut eksikler = engeller;
    for gorev in &lider_gorevleri {
        let var = raporlar.iter().any(|(lider, _, _)| lider == &gorev.kimlik);
        if !var {
            eksikler.push(format!("{} bu turda yanıt vermedi.", kisi_adi(&gorev.kimlik)));
        }
        gunluk.bitir(&gorev.kimlik);
    }
    if kosu.durdu() {
        return durduruldu_kaydet(klasor, metin, gorseller, cevap_degeri, gunluk.iletiler());
    }
    let mut dosyalar = Vec::new();
    for (_, _, rapor) in &raporlar {
        for yol in &rapor.dosyalar {
            if !dosyalar.iter().any(|eski: &String| eski == yol) {
                dosyalar.push(yol.clone());
            }
        }
    }
    let dilim_bitti = eksikler.is_empty() && !raporlar.is_empty() && raporlar.iter().all(|(_, _, rapor)| rapor.bitti);
    let sira = dilim_sirasi(klasor);
    let sonraki_var = sira + 1 < plan_adimlari(plan).len().max(1);
    let ilerleme = plan_ilerlemesi(plan, sira, dilim_bitti);
    gunluk.yaz("genel-mudur", ANLATIM, "Ekibin raporlarını topluyorum.");
    gunluk.canli("genel-mudur", "plan");
    let govde = tur_raporu(klasor, dizin, &not, &dilim, &raporlar, &eksikler, dilim_bitti, sonraki_var, &ilerleme);
    let ozet = format!("{govde}\n\n{}\n\n{}", sure_yaz(baslangic.elapsed().as_secs()), dosya_blogu(&dosyalar, &gunluk));

    let mut yeni = Vec::new();
    let mut kullanici = json!({ "kim": "sen", "metin": metin });
    if !gorseller.is_empty() {
        kullanici["gorseller"] = json!(gorseller);
    }
    yeni.push(kullanici);
    for satir in gunluk.satirlar.lock().unwrap_or_else(|hata| hata.into_inner()).iter() {
        yeni.push(json!({ "kim": "sistem", "tur": "ileti", "kimlik": satir.kimlik, "metin": satir.metin, "detay": satir.detay }));
    }
    yeni.push(json!({ "kim": "calisan", "metin": ozet }));
    konusma_kaydet(klasor, cevap_degeri, plan_onay, yeni)?;
    let _ = deftere_ekle(klasor, &mudur, metin, &ozet);
    gunluk.bitir("genel-mudur");
    Ok(ozet)
}

fn sohbet_gonder_blok(
    proje_id: String,
    metin: String,
    sohbet_modu: String,
    gorseller: Vec<String>,
    soru_cevaplari: Option<String>,
    plan_onay: bool,
    app: Option<tauri::AppHandle>,
) -> Result<String, String> {
    let metin = metin.trim().to_string();
    let plan = match sohbet_modu.as_str() {
        "plan" => true,
        "agent" | "" => false,
        _ => return Err("Sohbet modu geçersiz".to_string()),
    };
    if gorseller.len() > 4 {
        return Err("En fazla 4 görsel eklenebilir".to_string());
    }
    if metin.is_empty() && gorseller.is_empty() {
        return Err("Boş mesaj gönderilmez".to_string());
    }
    if metin.chars().count() > 100_000 {
        return Err("Mesaj çok uzun".to_string());
    }
    let proje = proje_bul(&proje_id)?;
    let kosu = kosu_baslat(&proje.id);
    let _kosu_sonu = KosuKapanis { proje: proje.id.clone() };
    let kisi = kisiyi_bul("genel-mudur")?;
    let klasor = sohbet_klasoru(&proje.id)?;
    let dizin = sohbet_calisma_dizini(&proje)?;
    let kilit = gonderim_kilidi(&proje.id);
    let _tut = kilit.lock().unwrap_or_else(|hata| hata.into_inner());
    let mut yollar = Vec::new();
    for ad in &gorseller {
        yollar.push(gorsel_dosyasi(&klasor, ad)?);
    }
    let cevap_degeri = if let Some(ham) = soru_cevaplari.as_deref() {
        let deger: Value = serde_json::from_str(ham).map_err(|_| "Soru yanıtı geçersiz".to_string())?;
        let satirlar = konusma_satirlari(&klasor);
        let soru = satirlar.iter().rev().find(|satir| {
            satir.get("tur").and_then(Value::as_str) == Some("soru") && satir.get("cevaplar").is_none()
        });
        let Some(soru) = soru else {
            return Err("Yanıtlanacak soru yok".to_string());
        };
        let sorular = soru.get("sorular").cloned().unwrap_or(Value::Null);
        if !cevaplar_gecerli(&sorular, &deger) {
            return Err("Soru yanıtı geçersiz".to_string());
        }
        Some(deger)
    } else {
        None
    };
    let plan_eki = if plan_onay {
        let satirlar = konusma_satirlari(&klasor);
        let plan = satirlar
            .iter()
            .rev()
            .find(|satir| {
                satir.get("tur").and_then(Value::as_str) == Some("plan")
                    && satir.get("durum").and_then(Value::as_str) != Some("onaylandi")
            })
            .and_then(|satir| satir.get("plan"))
            .cloned()
            .ok_or("Onaylanacak plan yok")?;
        Some(plan_metni(&plan))
    } else {
        None
    };
    let onayli = plan_onayli_mi(&klasor);
    let yazmak = plan_onay || (onayli && (soru_cevaplari.is_some() || !plan));
    if yazmak && proje.tur != "klasor" {
        return Err(if proje.tur == "ofis" {
            "Uygulama reposuna kod yazılmaz. Ayrı bir klasör seç.".to_string()
        } else {
            "Kod, seçili klasöre yazılır.".to_string()
        });
    }
    let yaziyor = yazmak;
    let tam_onay = metin.contains("Bir daha onay isteme")
        || metin.contains("onay veriyorum")
        || metin.contains("yazımına izin veriyorum");
    if proje.tur == "klasor" && tam_onay {
        hassas_izni_ekle(&dizin, &ters_tirnak_yollari(&metin))?;
        let _ = fs::remove_file(klasor.join("oturum.json"));
    }
    if yaziyor {
        let plan_metni = plan_eki.unwrap_or_else(|| son_plan_metni(&klasor).unwrap_or_default());
        return ekibi_uygula(
            app,
            &proje,
            &klasor,
            &dizin,
            &metin,
            &gorseller,
            cevap_degeri,
            plan_onay,
            &plan_metni,
            kosu,
        );
    }
    let mut istem = metin.clone();
    if !yollar.is_empty() {
        if !istem.is_empty() {
            istem.push_str("\n\n");
        }
        istem.push_str("Kullanıcı görsel ekledi. Read aracıyla şu dosyalara bak ve yanıtında dikkate al:\n");
        for yol in &yollar {
            istem.push_str(&yol.display().to_string());
            istem.push('\n');
        }
    }
    let defter = defter_metni(&klasor);
    let yer = if proje.tur == "ssh" {
        let uzak = if proje.uzak.is_empty() { String::new() } else { format!(":{}", proje.uzak) };
        format!("{}{}{}", proje.ssh, if proje.port == 22 { String::new() } else { format!(":{}", proje.port) }, uzak)
    } else {
        dizin.display().to_string()
    };
    let mut sistem = if plan {
        sistem_plan(&kisi, &defter)
    } else {
        sistem_sohbet(&kisi, &defter)
    };
    sistem.push_str(&format!(
        "\n\nBu sohbet yalnız {} reposuna aittir. Çalışma yeri: {yer}. Başka bir reponun dosyasına dokunma.",
        proje.ad
    ));
    let izin = match (plan, yollar.is_empty()) {
        (false, true) => Izin::Sohbet,
        (false, false) => Izin::SohbetGorsel,
        (true, true) => Izin::Plan,
        (true, false) => Izin::PlanGorsel,
    };
    let amac = "is";
    let model = secili_model();
    let gunluk = Arc::new(IsGunlugu {
        app: app.clone(),
        proje: proje.id.clone(),
        satirlar: Mutex::new(Vec::new()),
        defter: Mutex::new(DosyaDefteri { sira: Vec::new(), izler: HashMap::new() }),
    });
    gunluk.canli("genel-mudur", "plan");
    let cevap = match claude_iste(
        &klasor,
        &istem,
        &sistem,
        izin,
        &dizin,
        amac,
        Some(anlat(&gunluk, "genel-mudur", &dizin)),
        &model,
        false,
    ) {
        Ok(cevap) => cevap,
        Err(hata) if hata == DURDURULDU => {
            return durduruldu_kaydet(&klasor, &metin, &gorseller, cevap_degeri, gunluk.iletiler());
        }
        Err(hata) if hata.starts_with(BAGLAM) || baglam_doldu(&hata) => {
            baglami_kapat(&kisi, &klasor);
            let _ = konusma_ekle(&klasor, "sen", &metin);
            return Err("Bağlam doldu. Defter kaydedildi. Aynı isteği yeniden gönder.".to_string());
        }
        Err(hata) => return Err(hata),
    };
    let parca = yanit_ayikla(&cevap.metin);
    let (gorunen, taslak) = if kisi.id == "genel-mudur" {
        srs_ayikla(&parca.metin)
    } else {
        (parca.metin.clone(), None)
    };
    let plan_yapisi = parca.sorular.is_some() || parca.plan_karti.is_some();
    if let Some(taslak) = taslak.filter(|_| !plan && !plan_yapisi) {
        srs_taslak_sohbet(&klasor, &taslak)?;
    }
    let mut yeni = Vec::new();
    let mut kullanici = json!({ "kim": "sen", "metin": metin.clone() });
    if !gorseller.is_empty() {
        kullanici["gorseller"] = json!(gorseller);
    }
    yeni.push(kullanici);
    if parca.plan_modu {
        yeni.push(json!({ "kim": "sistem", "metin": "Plan moduna geçildi", "tur": "mod" }));
    }
    yeni.extend(gunluk.iletiler());
    let mut asistan = json!({ "kim": "calisan", "metin": gorunen });
    if let Some(sorular) = parca.sorular {
        asistan["tur"] = json!("soru");
        asistan["sorular"] = sorular;
    } else if let Some(kart) = parca.plan_karti {
        asistan["tur"] = json!("plan");
        asistan["durum"] = json!("taslak");
        asistan["plan"] = kart;
    }
    yeni.push(asistan);
    konusma_kaydet(&klasor, cevap_degeri, plan_onay, yeni)?;
    let defter_metni = if metin.is_empty() { "Görsel eklendi.".to_string() } else { metin };
    deftere_ekle(&klasor, &kisi.ad, &defter_metni, &gorunen)?;
    if girdi_asildi(cevap.girdi) {
        baglami_kapat(&kisi, &klasor);
    }
    Ok(gorunen)
}

fn json_sistem() -> &'static str {
    "Yalnız istenen JSON nesnesini yaz. Başka cümle, kod veya dosya değişikliği yok."
}

fn dagit_liderler_blok() -> Result<String, String> {
    if srs_durum() != "onayli" {
        return Err("SRS onaylanmadan dağıtılmaz".to_string());
    }
    let srs = srs_metni();
    if srs.trim().is_empty() {
        return Err("SRS metni boş".to_string());
    }
    let kisi = kisiyi_bul("genel-mudur")?;
    let klasor = calisan_klasoru("genel-mudur")?;
    let kilit = gonderim_kilidi("genel-mudur");
    let _tut = kilit.lock().unwrap_or_else(|hata| hata.into_inner());
    let metin = format!(
        "Onaylı SRS aşağıda. Yalnız şu üç lidere birer görev yaz: urun-lideri, gelistirme-lideri, kalite-lideri. Her kayıtta kimlik, gorev ve beklenen dolu olsun. Başka kimseye görev verme. Şu JSON'u yaz: {{\"gorevler\":[{{\"kimlik\":\"urun-lideri\",\"gorev\":\"...\",\"beklenen\":\"...\"}}]}}\n\nSRS:\n{}",
        kisa(&srs, 12000)
    );
    let model = secili_model();
    let cevap = claude_iste(&klasor, &metin, json_sistem(), Izin::Sohbet, &proje_kok(), "is", None, &model, false)?;
    let gorevler = gorevleri_coz(&cevap.metin, &liderler())?;
    for gorev in &gorevler {
        let hedef = calisan_klasoru(&gorev.kimlik)?;
        defteri_guncelle(&hedef, "Şu anki görev", &gorev.gorev)?;
        defteri_guncelle(&hedef, "Beklenen", &gorev.beklenen)?;
    }
    let _ = konusma_ekle(&klasor, "sen", "Onaylı SRS'yi liderlere dağıt.");
    let _ = konusma_ekle(&klasor, "calisan", &cevap.metin);
    if girdi_asildi(cevap.girdi) {
        baglami_kapat(&kisi, &klasor);
    }
    let kimlikler: Vec<&str> = gorevler.iter().map(|gorev| gorev.kimlik.as_str()).collect();
    serde_json::to_string(&json!({ "liderler": kimlikler })).map_err(|_| "Dağıtım özeti yazılamadı".to_string())
}

fn dagit_uzmanlar_blok(lider: String) -> Result<String, String> {
    let izin = uzmanlar(&lider);
    if izin.is_empty() {
        return Err("Bu kişi lider değil".to_string());
    }
    if srs_durum() != "onayli" {
        return Err("SRS onaylanmadan dağıtılmaz".to_string());
    }
    let kisi = kisiyi_bul(&lider)?;
    let klasor = calisan_klasoru(&lider)?;
    let kilit = gonderim_kilidi(&lider);
    let _tut = kilit.lock().unwrap_or_else(|hata| hata.into_inner());
    let defter = defter_metni(&klasor);
    let gorev = baslik_oku(&defter, "Şu anki görev");
    if gorev.is_empty() {
        return Err("Liderin görevi yok".to_string());
    }
    let uzman_listesi = izin.join(", ");
    let metin = format!(
        "Sen {ad} olarak kendi ekibine görev böleceksin. Yalnız şu kişilere görev ver: {uzman_listesi}. Her biri bir kez geçsin. Şu JSON'u yaz: {{\"gorevler\":[{{\"kimlik\":\"...\",\"gorev\":\"...\",\"beklenen\":\"...\"}}]}}\n\nSenin görevin:\n{gorev}\n\nSRS:\n{srs}",
        ad = kisi.ad,
        srs = kisa(&srs_metni(), 8000)
    );
    let model = secili_model();
    let cevap = claude_iste(&klasor, &metin, json_sistem(), Izin::Sohbet, &proje_kok(), "is", None, &model, false)?;
    let gorevler = gorevleri_coz(&cevap.metin, izin)?;
    for gorev in &gorevler {
        let hedef = calisan_klasoru(&gorev.kimlik)?;
        defteri_guncelle(&hedef, "Şu anki görev", &gorev.gorev)?;
        defteri_guncelle(&hedef, "Beklenen", &gorev.beklenen)?;
    }
    let _ = konusma_ekle(&klasor, "sen", "Görevini uzmanlara böl.");
    let _ = konusma_ekle(&klasor, "calisan", &cevap.metin);
    if girdi_asildi(cevap.girdi) {
        baglami_kapat(&kisi, &klasor);
    }
    let kimlikler: Vec<&str> = gorevler.iter().map(|gorev| gorev.kimlik.as_str()).collect();
    serde_json::to_string(&json!({ "uzmanlar": kimlikler })).map_err(|_| "Uzman özeti yazılamadı".to_string())
}

fn konu_adi(kimlik: &str) -> &'static str {
    match kimlik {
        "deneyim-tasarimcisi" => "deneyim ve arayüz",
        "istemci-gelistirici" => "istemci",
        "sunucu-gelistirici" => "sunucu",
        "test-uzmani" => "test",
        _ => "kendi işi",
    }
}

fn uzman_anlasin_blok(kimlik: String) -> Result<String, String> {
    if !kod_yazabilir(&kimlik) {
        return Err("Bu kişi uzman değil".to_string());
    }
    let kisi = kisiyi_bul(&kimlik)?;
    let klasor = calisan_klasoru(&kimlik)?;
    let kilit = gonderim_kilidi(&kimlik);
    let _tut = kilit.lock().unwrap_or_else(|hata| hata.into_inner());
    let gorev = baslik_oku(&defter_metni(&klasor), "Şu anki görev");
    if gorev.is_empty() {
        return Err("Uzmanın görevi yok".to_string());
    }
    let metin = format!(
        "Görevin aşağıda. Kod yazma. Anladığın işi ve ilk adımını şu JSON ile yaz: {{\"sonraki\":\"...\"}}\n\nKonun: {konu}\nGörev:\n{gorev}",
        konu = konu_adi(&kimlik)
    );
    let model = secili_model();
    let cevap = claude_iste(&klasor, &metin, json_sistem(), Izin::Sohbet, &proje_kok(), "is", None, &model, false)?;
    let sonraki = sonraki_coz(&cevap.metin)?;
    defteri_guncelle(&klasor, "Sonraki adım", &sonraki)?;
    let _ = konusma_ekle(&klasor, "sen", "Görevi kısaca anlat.");
    let _ = konusma_ekle(&klasor, "calisan", &sonraki);
    if girdi_asildi(cevap.girdi) {
        baglami_kapat(&kisi, &klasor);
    }
    Ok(sonraki)
}

fn ters_tirnak_yollari(metin: &str) -> Vec<String> {
    let mut yollar = Vec::new();
    let mut kalan = metin;
    while let Some(bas) = kalan.find('`') {
        let geri = &kalan[bas + 1..];
        let Some(bitis) = geri.find('`') else {
            break;
        };
        let yol = geri[..bitis].trim().replace('\\', "/");
        kalan = &geri[bitis + 1..];
        if yol.is_empty()
            || yol.contains("..")
            || yol.starts_with('/')
            || yol.contains(':')
            || yol.contains(' ')
            || (!yol.contains('/') && !yol.starts_with('.'))
        {
            continue;
        }
        if !yollar.iter().any(|eski| eski == &yol) {
            yollar.push(yol);
        }
    }
    yollar
}

fn hassas_izni_ekle(proje: &Path, yollar: &[String]) -> Result<(), String> {
    if yollar.is_empty() {
        return Ok(());
    }
    let dizin = proje.join(".claude");
    fs::create_dir_all(&dizin).map_err(|_| "İzin klasörü açılamadı".to_string())?;
    let dosya = dizin.join("settings.json");
    let mut deger: Value = if dosya.exists() {
        let metin = fs::read_to_string(&dosya).unwrap_or_else(|_| "{}".to_string());
        serde_json::from_str(&metin).unwrap_or_else(|_| json!({}))
    } else {
        json!({
            "permissions": {
                "allow": ["Read", "Edit", "Write"],
                "deny": ["Bash", "PowerShell", "WebFetch"]
            }
        })
    };
    let kok = deger.as_object_mut().ok_or("İzin dosyası geçersiz")?;
    let permissions = kok.entry("permissions").or_insert_with(|| json!({}));
    let nesne = permissions.as_object_mut().ok_or("İzin dosyası geçersiz")?;
    let allow = nesne.entry("allow").or_insert_with(|| json!([]));
    let dizi = allow.as_array_mut().ok_or("İzin dosyası geçersiz")?;
    for goreli in yollar {
        for kural in [format!("Write({goreli})"), format!("Edit({goreli})")] {
            if !dizi.iter().any(|oge| oge.as_str() == Some(kural.as_str())) {
                dizi.push(json!(kural));
            }
        }
    }
    let govde = serde_json::to_string_pretty(&deger).map_err(|_| "İzin dosyası yazılamadı".to_string())?;
    fs::write(dosya, govde).map_err(|_| "İzin dosyası yazılamadı".to_string())
}

fn izin_dosyasini_yaz(proje: &Path) -> Result<(), String> {
    let dizin = proje.join(".claude");
    fs::create_dir_all(&dizin).map_err(|_| "İzin klasörü açılamadı".to_string())?;
    let yol = dizin.join("settings.json");
    if yol.exists() {
        return Ok(());
    }
    let govde = "{\n  \"permissions\": {\n    \"allow\": [\"Read\", \"Edit\", \"Write\"],\n    \"deny\": [\"Bash\", \"PowerShell\", \"WebFetch\"]\n  }\n}\n";
    fs::write(yol, govde).map_err(|_| "İzin dosyası yazılamadı".to_string())
}

fn kod_yaz_blok(kimlik: String) -> Result<String, String> {
    if !kod_yazabilir(&kimlik) {
        return Err("Kodu uzmanlar yazar".to_string());
    }
    if srs_durum() != "onayli" {
        return Err("SRS onaylanmadan kod yazılmaz".to_string());
    }
    let proje = proje_kaydi()?;
    izin_dosyasini_yaz(&proje)?;
    let kisi = kisiyi_bul(&kimlik)?;
    let klasor = calisan_klasoru(&kimlik)?;
    let kilit = gonderim_kilidi(&kimlik);
    let _tut = kilit.lock().unwrap_or_else(|hata| hata.into_inner());
    let defter = defter_metni(&klasor);
    let gorev = baslik_oku(&defter, "Şu anki görev");
    let sonraki = baslik_oku(&defter, "Sonraki adım");
    if gorev.is_empty() {
        return Err("Uzmanın görevi yok".to_string());
    }
    let sistem = format!(
        "Sen {ad} adlı {rol}sun. Konun: {konu}. Yalnız çalışma klasöründeki dosyaları oku ve yaz. Kabuk çalıştırma. Ofis uygulamasının dosyalarına dokunma. Bitirince şu JSON'u yaz: {{\"dosyalar\":[\"goreli/yol\"]}}",
        ad = kisi.ad,
        rol = kisi.rol,
        konu = konu_adi(&kimlik)
    );
    let metin = format!(
        "Onaylı SRS ve görevin aşağıda. Konuna giren dosyaları yaz.\n\nGörev:\n{gorev}\n\nSonraki adım:\n{sonraki}\n\nSRS:\n{srs}",
        srs = kisa(&srs_metni(), 12000)
    );
    let model = secili_model();
    let cevap = claude_iste(&klasor, &metin, &sistem, Izin::Dosya, &proje, "is", None, &model, false)?;
    let yollar = dosyalari_coz(&cevap.metin)?;
    for yol in &yollar {
        deftere_satir(&klasor, "Değişen dosyalar", yol)?;
    }
    let _ = konusma_ekle(&klasor, "sen", "Projedeki işini yaz.");
    let _ = konusma_ekle(&klasor, "calisan", &cevap.metin);
    if girdi_asildi(cevap.girdi) {
        baglami_kapat(&kisi, &klasor);
    }
    Ok(yollar.join("\n"))
}

fn kalite_notu_blok(kimlik: String) -> Result<String, String> {
    if !kalite_mi(&kimlik) {
        return Err("Kontrol notunu kalite ekibi yazar".to_string());
    }
    if srs_durum() != "onayli" {
        return Err("SRS onaylanmadan kontrol yazılmaz".to_string());
    }
    let proje = proje_kaydi()?;
    let kisi = kisiyi_bul(&kimlik)?;
    let klasor = calisan_klasoru(&kimlik)?;
    let kilit = gonderim_kilidi(&kimlik);
    let _tut = kilit.lock().unwrap_or_else(|hata| hata.into_inner());
    let sistem = format!(
        "Sen {ad} adlı {rol}sun. Projeyi yalnız oku. Dosya değiştirme ve kabuk çalıştırma. Şu JSON'u yaz: {{\"karar\":\"kontrol notu\"}}",
        ad = kisi.ad,
        rol = kisi.rol
    );
    let metin = format!(
        "Yayından önce kontrol notunu yaz. Görevin ve SRS aşağıda.\n\nGörev:\n{gorev}\n\nSRS:\n{srs}",
        gorev = baslik_oku(&defter_metni(&klasor), "Şu anki görev"),
        srs = kisa(&srs_metni(), 8000)
    );
    let model = secili_model();
    let cevap = claude_iste(&klasor, &metin, &sistem, Izin::Okuma, &proje, "is", None, &model, false)?;
    let karar = karar_coz(&cevap.metin)?;
    deftere_satir(&klasor, "Kararlar", &format!("Kontrol: {karar}"))?;
    let _ = konusma_ekle(&klasor, "sen", "Yayın öncesi kontrol notunu yaz.");
    let _ = konusma_ekle(&klasor, "calisan", &karar);
    if girdi_asildi(cevap.girdi) {
        baglami_kapat(&kisi, &klasor);
    }
    Ok(karar)
}

fn sunucuya_al_blok() -> Result<String, String> {
    let (adres, tunel) = sunucu_kaydi()?;
    let proje = proje_kaydi()?;
    for kimlik in ["kalite-lideri", "test-uzmani"] {
        let notu = baslik_oku(&defter_metni(&calisan_klasoru(kimlik)?), "Kararlar");
        if !notu.contains("Kontrol:") {
            return Err("Önce kalite kontrol notu yazılmalı".to_string());
        }
    }
    let kisi = kisiyi_bul("sunucu-gelistirici")?;
    let klasor = calisan_klasoru("sunucu-gelistirici")?;
    let kilit = gonderim_kilidi("sunucu-gelistirici");
    let _tut = kilit.lock().unwrap_or_else(|hata| hata.into_inner());
    let sinir = baslik_oku(
        &defter_metni(&calisan_klasoru("gelistirme-lideri")?),
        "Şu anki görev",
    );
    let sistem = format!(
        "Sen {ad} adlı sunucu geliştiricisisin. Yalnız bu projeyi, verilen adres ve tünelle yayına al. Ofis uygulamasının dosyalarına dokunma. Geliştirme liderinin sınırı dışına çıkma. Bitince şu JSON'u yaz: {{\"sonuc\":\"...\"}}",
        ad = kisi.ad
    );
    let metin = format!(
        "Adres: {adres}\nTünel: {tunel}\n\nGeliştirme liderinin sınırı:\n{sinir}\n\nSRS:\n{srs}",
        srs = kisa(&srs_metni(), 8000)
    );
    let model = secili_model();
    let cevap = claude_iste(&klasor, &metin, &sistem, Izin::Yayin, &proje, "is", None, &model, false)?;
    let sonuc = sonuc_coz(&cevap.metin)?;
    deftere_satir(&klasor, "Kararlar", &format!("Yayın: {sonuc}"))?;
    let _ = konusma_ekle(&klasor, "sen", "Projeyi verilen adres ve tünelle yayına al.");
    let _ = konusma_ekle(&klasor, "calisan", &sonuc);
    if girdi_asildi(cevap.girdi) {
        baglami_kapat(&kisi, &klasor);
    }
    Ok(sonuc)
}

const AGAC_SINIR: usize = 800;
const DOSYA_SINIR: u64 = 1_000_000;

fn editor_koku(proje_id: &str) -> Result<PathBuf, String> {
    let proje = proje_bul(proje_id)?;
    if proje.tur != "klasor" {
        return Err("Editör yalnız yerel klasörde açılır.".to_string());
    }
    proje_yolu_dogrula(&proje.klasor, &proje_kok())
}

fn yol_icinde(kok: &Path, hedef: &Path) -> bool {
    let kok = sade_yol(kok).replace('/', "\\").trim_end_matches('\\').to_lowercase();
    let hedef = sade_yol(hedef).replace('/', "\\").to_lowercase();
    hedef == kok || hedef.starts_with(&format!("{kok}\\"))
}

fn editor_yolu(kok: &Path, goreli: &str) -> Result<PathBuf, String> {
    let goreli = goreli.trim().replace('\\', "/");
    if goreli.is_empty() {
        return Err("Dosya seçilmedi".to_string());
    }
    let mut yol = kok.to_path_buf();
    for parca in goreli.split('/') {
        if parca.is_empty() || parca == "." || parca == ".." {
            return Err("Dosya yolu geçersiz".to_string());
        }
        yol.push(parca);
    }
    let gercek = fs::canonicalize(&yol).map_err(|_| "Dosya bulunamadı".to_string())?;
    if !yol_icinde(kok, &gercek) {
        return Err("Dosya proje klasörünün dışında".to_string());
    }
    Ok(gercek)
}

fn agacta_gizle(ad: &str) -> bool {
    matches!(ad, "node_modules" | "target" | "dist" | ".git" | ".next" | "build")
}

fn agac_oku(dizin: &Path, goreli: &str, derinlik: usize, sayac: &mut usize) -> Vec<Value> {
    if derinlik > 8 || *sayac >= AGAC_SINIR {
        return Vec::new();
    }
    let Ok(okuma) = fs::read_dir(dizin) else {
        return Vec::new();
    };
    let mut kayitlar = Vec::new();
    for giris in okuma.flatten() {
        if *sayac >= AGAC_SINIR {
            break;
        }
        let Ok(tur) = giris.file_type() else {
            continue;
        };
        if tur.is_symlink() {
            continue;
        }
        let ad = giris.file_name().to_string_lossy().to_string();
        if ad.is_empty() {
            continue;
        }
        let yol = if goreli.is_empty() { ad.clone() } else { format!("{goreli}/{ad}") };
        if tur.is_dir() {
            if agacta_gizle(&ad) {
                continue;
            }
            *sayac += 1;
            let cocuklar = agac_oku(&giris.path(), &yol, derinlik + 1, sayac);
            kayitlar.push(json!({ "ad": ad, "yol": yol, "tur": "klasor", "cocuklar": cocuklar }));
        } else if tur.is_file() {
            *sayac += 1;
            kayitlar.push(json!({ "ad": ad, "yol": yol, "tur": "dosya" }));
        }
    }
    kayitlar.sort_by(|sol, sag| {
        let klasor = |dugum: &Value| dugum.get("tur").and_then(Value::as_str) == Some("klasor");
        let ad = |dugum: &Value| dugum.get("ad").and_then(Value::as_str).unwrap_or("").to_lowercase();
        klasor(sag).cmp(&klasor(sol)).then_with(|| ad(sol).cmp(&ad(sag)))
    });
    kayitlar
}

fn dosya_agaci_blok(proje: String) -> Result<String, String> {
    let kok = editor_koku(&proje)?;
    let mut sayac = 0;
    Ok(Value::Array(agac_oku(&kok, "", 0, &mut sayac)).to_string())
}

fn dosya_oku_blok(proje: String, yol: String) -> Result<String, String> {
    let kok = editor_koku(&proje)?;
    let hedef = editor_yolu(&kok, &yol)?;
    if !hedef.is_file() {
        return Err("Bu bir dosya değil".to_string());
    }
    let bilgi = fs::metadata(&hedef).map_err(|_| "Dosya okunamadı".to_string())?;
    if bilgi.len() > DOSYA_SINIR {
        return Err("Dosya editör için çok büyük".to_string());
    }
    let bayt = fs::read(&hedef).map_err(|_| "Dosya okunamadı".to_string())?;
    if bayt.contains(&0) {
        return Err("Bu dosya metin değil".to_string());
    }
    String::from_utf8(bayt).map_err(|_| "Bu dosya metin değil".to_string())
}

fn dosya_kaydet_blok(proje: String, yol: String, metin: String) -> Result<String, String> {
    if metin.len() > DOSYA_SINIR as usize {
        return Err("Metin çok uzun".to_string());
    }
    let kok = editor_koku(&proje)?;
    let hedef = editor_yolu(&kok, &yol)?;
    if !hedef.is_file() {
        return Err("Dosya bulunamadı".to_string());
    }
    fs::write(&hedef, metin.as_bytes()).map_err(|_| "Dosya kaydedilemedi".to_string())?;
    Ok("Kaydedildi".to_string())
}

#[tauri::command]
async fn dosya_agaci(proje: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || dosya_agaci_blok(proje))
        .await
        .map_err(|_| "Dosya listesi yarıda kaldı".to_string())?
}

#[tauri::command]
async fn dosya_oku(proje: String, yol: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || dosya_oku_blok(proje, yol))
        .await
        .map_err(|_| "Dosya okunamadı".to_string())?
}

#[tauri::command]
async fn dosya_kaydet(proje: String, yol: String, metin: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || dosya_kaydet_blok(proje, yol, metin))
        .await
        .map_err(|_| "Dosya kaydedilemedi".to_string())?
}

#[tauri::command]
fn kadroyu_oku() -> Result<String, String> {
    fs::read_to_string(sirket_kok().join("kadrolar.json")).map_err(|_| "Kadro dosyası okunamadı".to_string())
}

#[tauri::command]
fn defteri_oku(kimlik: String) -> Result<String, String> {
    let yol = calisan_klasoru(&kimlik)?.join("defter.md");
    fs::read_to_string(yol).map_err(|_| "Defter okunamadı".to_string())
}

fn sikli_soruya_cevir(satir: &mut Value) -> bool {
    if satir.get("tur").and_then(Value::as_str).is_some() {
        return false;
    }
    if satir.get("kim").and_then(Value::as_str) != Some("calisan") {
        return false;
    }
    let Some(metin) = satir.get("metin").and_then(Value::as_str) else {
        return false;
    };
    let (kalan, sorular) = metinden_sorular(metin);
    let Some(sorular) = sorular else {
        return false;
    };
    satir["metin"] = json!(kalan);
    satir["tur"] = json!("soru");
    satir["sorular"] = sorular;
    true
}

#[tauri::command]
fn konusmayi_oku(proje: String) -> Result<String, String> {
    let yol = sohbet_klasoru(&proje)?.join("konusma.jsonl");
    let metin = fs::read_to_string(&yol).unwrap_or_default();
    let mut satirlar: Vec<Value> = metin
        .lines()
        .filter_map(|satir| serde_json::from_str(satir).ok())
        .collect();
    let mut degisti = false;
    for satir in &mut satirlar {
        if sikli_soruya_cevir(satir) {
            degisti = true;
        }
    }
    if degisti {
        let mut dosya = fs::File::create(&yol).map_err(|_| "Konuşma yazılamadı".to_string())?;
        for satir in &satirlar {
            writeln!(dosya, "{satir}").map_err(|_| "Konuşma yazılamadı".to_string())?;
        }
    }
    serde_json::to_string(&satirlar).map_err(|_| "Konuşma okunamadı".to_string())
}

#[tauri::command]
fn srs_oku() -> Result<String, String> {
    serde_json::to_string(&json!({ "durum": srs_durum(), "metin": srs_metni() }))
        .map_err(|_| "SRS okunamadı".to_string())
}

#[tauri::command]
fn srs_onayla() -> Result<(), String> {
    if srs_metni().trim().is_empty() {
        return Err("Önce bir taslak oluşmalı".to_string());
    }
    let govde = json!({ "durum": "onayli" }).to_string();
    fs::write(srs_durum_yolu(), govde).map_err(|_| "SRS onaylanamadı".to_string())
}

#[tauri::command]
fn proje_oku() -> Result<String, String> {
    let liste = projeleri_yukle();
    let klasor = liste
        .projeler
        .iter()
        .find(|proje| proje.id == liste.secili)
        .map(|proje| proje.klasor.clone())
        .unwrap_or_default();
    serde_json::to_string(&json!({ "klasor": klasor })).map_err(|_| "Proje okunamadı".to_string())
}

#[tauri::command]
fn projeleri_oku() -> Result<String, String> {
    projeleri_json(&projeleri_yukle())
}

fn klasor_adi_gecerli(ad: &str) -> bool {
    let ad = ad.trim();
    !ad.is_empty()
        && ad.len() <= 80
        && ad != "."
        && ad != ".."
        && !ad.chars().any(|c| {
            matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|') || c.is_control()
        })
}

fn ssh_parcasi(metin: &str, uzun: usize) -> bool {
    !metin.is_empty()
        && metin.len() <= uzun
        && metin
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-')
}

fn uzak_yol_mi(metin: &str) -> bool {
    metin.is_empty()
        || (metin.len() <= 240
            && metin.starts_with('/')
            && !metin.contains("..")
            && metin
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || "/._-~".contains(c)))
}

fn ssh_girdi_gecerli(kullanici: &str, adres: &str, uzak: &str, port: u16) -> Result<(), String> {
    if !ssh_parcasi(kullanici, 64) {
        return Err("Kullanıcı adı geçersiz".to_string());
    }
    if !ssh_parcasi(adres, 253) || adres.starts_with('.') || adres.ends_with('.') || adres.contains("..") {
        return Err("Adres geçersiz".to_string());
    }
    if port == 0 {
        return Err("Port geçersiz".to_string());
    }
    if !uzak_yol_mi(uzak) {
        return Err("Uzak klasör geçersiz".to_string());
    }
    Ok(())
}

fn ssh_yolu() -> PathBuf {
    #[cfg(windows)]
    {
        let yerel = PathBuf::from(r"C:\Windows\System32\OpenSSH\ssh.exe");
        if yerel.exists() {
            return yerel;
        }
    }
    PathBuf::from(if cfg!(windows) { "ssh.exe" } else { "ssh" })
}

fn kisa_hata(metin: &str) -> String {
    let satir = metin.lines().find(|satir| !satir.trim().is_empty()).unwrap_or("").trim();
    satir.chars().take(180).collect()
}

fn ssh_dene(kullanici: &str, adres: &str, uzak: &str, port: u16) -> Result<(), String> {
    let mut komut = Command::new(ssh_yolu());
    komut
        .arg("-o")
        .arg("BatchMode=yes")
        .arg("-o")
        .arg("ConnectTimeout=8")
        .arg("-o")
        .arg("StrictHostKeyChecking=accept-new")
        .arg("-p")
        .arg(port.to_string())
        .arg(format!("{kullanici}@{adres}"));
    if uzak.is_empty() {
        komut.arg("echo").arg("ok");
    } else {
        komut.arg(format!("test -d {uzak} && echo ok"));
    }
    komut.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    #[cfg(windows)]
    komut.creation_flags(PENCERE_YOK);
    let mut cocuk = komut.spawn().map_err(|_| "SSH bulunamadı".to_string())?;
    let stdout = cocuk.stdout.take();
    let stderr = cocuk.stderr.take();
    let cikis_okuma = thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(mut pipe) = stdout {
            let _ = pipe.read_to_end(&mut buf);
        }
        buf
    });
    let hata_okuma = thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(mut pipe) = stderr {
            let _ = pipe.read_to_end(&mut buf);
        }
        buf
    });
    let baslangic = std::time::Instant::now();
    loop {
        if baslangic.elapsed() > Duration::from_secs(15) {
            let _ = cocuk.kill();
            let _ = cocuk.wait();
            let _ = cikis_okuma.join();
            let _ = hata_okuma.join();
            return Err("SSH bağlantısı zaman aşımına uğradı".to_string());
        }
        match cocuk.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) => thread::sleep(Duration::from_millis(150)),
            Err(hata) => return Err(hata.to_string()),
        }
    }
    let _ = cocuk.wait();
    let cikis = String::from_utf8_lossy(&cikis_okuma.join().unwrap_or_default()).to_string();
    let hata = String::from_utf8_lossy(&hata_okuma.join().unwrap_or_default()).to_string();
    if cikis.lines().any(|satir| satir.trim() == "ok") {
        return Ok(());
    }
    let not = kisa_hata(&hata);
    if not.is_empty() {
        Err("SSH bağlantısı kurulamadı".to_string())
    } else {
        Err(format!("SSH bağlantısı kurulamadı: {not}"))
    }
}

fn ssh_kaydet(kullanici: &str, adres: &str, uzak: &str, port: u16) -> Result<String, String> {
    let hedef = format!("{kullanici}@{adres}");
    let mut liste = projeleri_yukle();
    if let Some(var_olan) = liste.projeler.iter().find(|proje| {
        proje.tur == "ssh" && proje.ssh == hedef && proje.uzak == uzak && proje.port == port
    }) {
        liste.secili = var_olan.id.clone();
    } else {
        let id = Uuid::new_v4().to_string();
        let ad = if uzak.is_empty() {
            adres.to_string()
        } else {
            klasor_adi(uzak)
        };
        liste.projeler.push(ProjeKaydi {
            id: id.clone(),
            ad,
            klasor: String::new(),
            tur: "ssh".to_string(),
            ssh: hedef,
            uzak: uzak.to_string(),
            port,
        });
        liste.secili = id;
    }
    projeleri_yaz(&liste)?;
    projeleri_json(&liste)
}

#[tauri::command]
fn klasor_olustur(ust: String, ad: String) -> Result<String, String> {
    let ad = ad.trim();
    if !klasor_adi_gecerli(ad) {
        return Err("Klasör adı geçersiz".to_string());
    }
    if ust.trim().is_empty() {
        return Err("Konum seç".to_string());
    }
    let ust_yol = fs::canonicalize(PathBuf::from(ust.trim())).map_err(|_| "Konum bulunamadı".to_string())?;
    if !ust_yol.is_dir() {
        return Err("Konum bir klasör değil".to_string());
    }
    let hedef = ust_yol.join(ad);
    if hedef.exists() {
        return Err("Bu klasör zaten var".to_string());
    }
    fs::create_dir(&hedef).map_err(|_| "Klasör oluşturulamadı".to_string())?;
    match proje_yolu_dogrula(&sade_yol(&hedef), &proje_kok()) {
        Ok(gercek) => proje_ekle(sade_yol(&gercek)),
        Err(hata) => {
            let _ = fs::remove_dir(&hedef);
            Err(hata)
        }
    }
}

#[tauri::command]
async fn ssh_baglan(kullanici: String, adres: String, uzak: String, port: u16) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let kullanici = kullanici.trim().to_string();
        let adres = adres.trim().to_string();
        let uzak = uzak.trim().to_string();
        ssh_girdi_gecerli(&kullanici, &adres, &uzak, port)?;
        ssh_dene(&kullanici, &adres, &uzak, port)?;
        ssh_kaydet(&kullanici, &adres, &uzak, port)
    })
    .await
    .map_err(|_| "SSH bağlantısı yarıda kaldı".to_string())?
}

#[tauri::command]
fn proje_ekle(yol: String) -> Result<String, String> {
    let gercek = proje_yolu_dogrula(&yol, &proje_kok())?;
    let klasor = sade_yol(&gercek);
    let mut liste = projeleri_yukle();
    if let Some(var_olan) = liste
        .projeler
        .iter()
        .find(|proje| proje.klasor.eq_ignore_ascii_case(&klasor))
    {
        liste.secili = var_olan.id.clone();
    } else {
        let id = Uuid::new_v4().to_string();
        liste.projeler.push(yerel_kayit(id.clone(), klasor_adi(&klasor), klasor));
        liste.secili = id;
    }
    projeleri_yaz(&liste)?;
    projeleri_json(&liste)
}

#[tauri::command]
fn proje_sec(id: String) -> Result<String, String> {
    let mut liste = projeleri_yukle();
    if !liste.projeler.iter().any(|proje| proje.id == id) {
        return Err("Proje listede yok".to_string());
    }
    liste.secili = id;
    projeleri_yaz(&liste)?;
    projeleri_json(&liste)
}

#[tauri::command]
fn proje_kaldir(id: String) -> Result<String, String> {
    let mut liste = projeleri_yukle();
    let once = liste.projeler.len();
    if id == OFIS_ID || liste.projeler.iter().any(|proje| proje.id == id && proje.tur == "ofis") {
        return Err("Uygulama reposu listeden çıkmaz".to_string());
    }
    liste.projeler.retain(|proje| proje.id != id);
    if liste.projeler.len() == once {
        return Err("Proje listede yok".to_string());
    }
    if liste.secili == id {
        liste.secili = liste.projeler.first().map(|proje| proje.id.clone()).unwrap_or_default();
    }
    projeleri_yaz(&liste)?;
    projeleri_json(&liste)
}

#[tauri::command]
fn proje_kaydet(yol: String) -> Result<(), String> {
    proje_ekle(yol).map(|_| ())
}

#[tauri::command]
fn sunucu_oku() -> Result<String, String> {
    let (adres, tunel) = sunucu_kaydi().unwrap_or_else(|_| (String::new(), String::new()));
    serde_json::to_string(&json!({ "adres": adres, "tunel": tunel })).map_err(|_| "Sunucu okunamadı".to_string())
}

#[tauri::command]
fn sunucu_kaydet(adres: String, tunel: String) -> Result<(), String> {
    let adres = adres.trim();
    let tunel = tunel.trim();
    if adres.is_empty() || adres.len() > 200 || adres.contains('\n') {
        return Err("Adres geçersiz".to_string());
    }
    if tunel.is_empty() || tunel.chars().count() > 2000 {
        return Err("Tünel geçersiz".to_string());
    }
    let govde = json!({ "adres": adres, "tunel": tunel }).to_string();
    fs::write(sirket_kok().join("sunucu.json"), govde).map_err(|_| "Sunucu kaydedilemedi".to_string())
}

#[tauri::command]
fn gorsel_ekle(proje: String, yollar: Vec<String>) -> Result<Vec<String>, String> {
    if yollar.is_empty() || yollar.len() > 4 {
        return Err("En fazla 4 görsel eklenebilir".to_string());
    }
    let _ = proje_bul(&proje)?;
    let klasor = sohbet_klasoru(&proje)?;
    let mut adlar = Vec::new();
    for yol in &yollar {
        adlar.push(gorsel_kopyala(&klasor, yol)?);
    }
    Ok(adlar)
}

#[tauri::command]
fn gorsel_sil(proje: String, ad: String) -> Result<(), String> {
    let klasor = sohbet_klasoru(&proje)?;
    let yol = gorsel_dosyasi(&klasor, &ad)?;
    fs::remove_file(yol).map_err(|_| "Görsel silinemedi".to_string())
}

#[tauri::command]
fn sohbet_durdur(proje: String) -> Result<String, String> {
    let harita = kosular().lock().unwrap_or_else(|hata| hata.into_inner());
    if let Some(kosu) = harita.get(&proje) {
        kosu.durdur();
    }
    Ok(DURDURULDU.to_string())
}

#[tauri::command]
async fn sohbet_gonder(
    app: tauri::AppHandle,
    proje: String,
    metin: String,
    sohbet_modu: String,
    gorseller: Vec<String>,
    soru_cevaplari: Option<String>,
    plan_onay: Option<bool>,
) -> Result<String, String> {
    let onay = plan_onay.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        sohbet_gonder_blok(proje, metin, sohbet_modu, gorseller, soru_cevaplari, onay, Some(app))
    })
    .await
    .map_err(|_| "Sohbet işlemi yarıda kaldı".to_string())?
}

#[tauri::command]
async fn dagit_liderler() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(dagit_liderler_blok)
        .await
        .map_err(|_| "Dağıtım yarıda kaldı".to_string())?
}

#[tauri::command]
async fn dagit_uzmanlar(lider: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || dagit_uzmanlar_blok(lider))
        .await
        .map_err(|_| "Uzman dağıtımı yarıda kaldı".to_string())?
}

#[tauri::command]
async fn uzman_anlasin(kimlik: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || uzman_anlasin_blok(kimlik))
        .await
        .map_err(|_| "Uzman yanıtı yarıda kaldı".to_string())?
}

#[tauri::command]
async fn kod_yaz(kimlik: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || kod_yaz_blok(kimlik))
        .await
        .map_err(|_| "Kod yazımı yarıda kaldı".to_string())?
}

#[tauri::command]
async fn kalite_notu(kimlik: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || kalite_notu_blok(kimlik))
        .await
        .map_err(|_| "Kontrol notu yarıda kaldı".to_string())?
}

#[tauri::command]
fn model_oku() -> Result<String, String> {
    let id = secili_model();
    let secenekler: Vec<Value> = MODELLER.iter().map(|(kimlik, ad)| json!({ "id": kimlik, "ad": ad })).collect();
    Ok(json!({ "id": id, "ad": model_adi(&id), "secenekler": secenekler }).to_string())
}

#[tauri::command]
fn model_sec(id: String) -> Result<String, String> {
    if !MODELLER.iter().any(|(aday, _)| *aday == id) {
        return Err("Model listede yok".to_string());
    }
    fs::write(sirket_kok().join("model.json"), json!({ "id": id }).to_string())
        .map_err(|_| "Model kaydedilemedi".to_string())?;
    Ok(model_adi(&id).to_string())
}

#[tauri::command]
async fn sunucuya_al() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(sunucuya_al_blok)
        .await
        .map_err(|_| "Yayın yarıda kaldı".to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            use tauri::Manager;
            if let Ok(dizin) = app.path().app_data_dir() {
                let _ = UYGULAMA_VERI.set(dizin);
            }
            let _ = sirket_kok();
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            kadroyu_oku,
            defteri_oku,
            konusmayi_oku,
            gorsel_ekle,
            gorsel_sil,
            sohbet_gonder,
            sohbet_durdur,
            srs_oku,
            srs_onayla,
            dagit_liderler,
            dagit_uzmanlar,
            uzman_anlasin,
            proje_oku,
            proje_kaydet,
            projeleri_oku,
            proje_ekle,
            klasor_olustur,
            ssh_baglan,
            proje_sec,
            proje_kaldir,
            kod_yaz,
            sunucu_oku,
            sunucu_kaydet,
            kalite_notu,
            sunucuya_al,
            model_oku,
            model_sec,
            dosya_agaci,
            dosya_oku,
            dosya_kaydet,
            onizleme::urun_goster
        ])
        .build(tauri::generate_context!())
        .expect("ofis penceresi açılmadı")
        .run(|_, olay| {
            if let tauri::RunEvent::Exit = olay {
                onizleme::kapat();
            }
        });
}

#[cfg(test)]
mod tests {
    use super::{defteri_oku, guvenli_kimlik, izin_argumanlari, kadroyu_oku, uuid_mi, Izin};
    use crate::akis::{liderler, uzmanlar};

    #[test]
    fn kadro_ve_defter_okunur() {
        let kadro = kadroyu_oku().expect("kadro");
        assert!(kadro.contains("Kerem Aydın"));
        let defter = defteri_oku("genel-mudur".into()).expect("defter");
        assert!(defter.contains("Genel Müdür"));
        assert!(defter.contains("## Şu anki görev"));
        for kimlik in liderler() {
            assert!(kadro.contains(kimlik));
            for uzman in uzmanlar(kimlik) {
                assert!(kadro.contains(uzman));
            }
        }
    }

    #[test]
    fn dilim_ve_yesil_satir() {
        let plan = "Başlık: Örnek\nÖzet: kısa\n\nYapılacaklar:\n1. Giriş ekranı\n2. Liste sayfası\n3. Ayarlar\n";
        let ilk = super::plan_dilimi(plan, 0);
        assert!(ilk.contains("Giriş ekranı"));
        assert!(!ilk.contains("Liste"));
        let ikinci = super::plan_dilimi(plan, 1);
        assert!(ikinci.contains("Liste sayfası"));
        assert!(!ikinci.contains("Ayarlar"));
        let (ek, sil, satirlar) = super::fark("a\nb\nc", "a\nx\nc");
        assert_eq!((ek, sil), (1, 1));
        assert_eq!(satirlar, vec![2]);
        assert_eq!(super::aralik_yaz(&[1, 2, 3, 5]), "1-3,5");
    }

    #[test]
    fn sis_oturum_surdurulmez() {
        let damga = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis();
        let kok = std::env::temp_dir().join(format!("oturum-sis-{damga}"));
        std::fs::create_dir_all(&kok).unwrap();
        let dolu = r#"{"amac":"ekip","session_id":"8d0ab1da-c4d6-452c-87c7-11c109c25e32","girdi":1700000,"komut":false}"#;
        std::fs::write(kok.join("oturum.json"), dolu).unwrap();
        assert!(super::oturum_devam_amac(&kok, "ekip", false, false).is_none());
        let kucuk = r#"{"amac":"ekip","session_id":"8d0ab1da-c4d6-452c-87c7-11c109c25e32","girdi":40,"komut":false}"#;
        std::fs::write(kok.join("oturum.json"), kucuk).unwrap();
        assert!(super::oturum_devam_amac(&kok, "ekip", false, false).is_some());
        assert!(super::oturum_devam_amac(&kok, "ekip", false, true).is_none());
        let _ = std::fs::remove_dir_all(&kok);
    }

    #[test]
    fn derleme_komutu_onceden_izinli() {
        let mut args = Vec::new();
        izin_argumanlari(&Izin::Derleme, &mut args);
        let metin = args.join(" ");
        assert!(metin.contains("Bash(cargo *)"));
        assert!(metin.contains("Bash(npm *)"));
        assert!(metin.contains("Bash(npx *)"));
        assert!(metin.contains("Bash(tsc *)"));
        assert!(!metin.contains("bypassPermissions"));
    }

    #[test]
    fn kimlik_kacisi_yok() {
        assert!(!guvenli_kimlik("../gizli"));
        assert!(!guvenli_kimlik(""));
        assert!(guvenli_kimlik("genel-mudur"));
        assert!(uuid_mi("8d0ab1da-c4d6-452c-87c7-11c109c25e32"));
        assert!(!uuid_mi("oturum"));
    }

    #[test]
    fn eski_proje_liste_olur() {
        let klasor = if cfg!(windows) { "D:\\is\\site" } else { "/is/site" };
        let liste = super::projeleri_coz(&serde_json::json!({ "klasor": klasor }));
        assert_eq!(liste.projeler.len(), 1);
        assert_eq!(liste.projeler[0].ad, "site");
        assert_eq!(liste.secili, liste.projeler[0].id);
        let bos = super::projeleri_coz(&serde_json::json!({}));
        assert!(bos.projeler.is_empty());
    }

    #[test]
    fn klasor_adi_kacisi_yok() {
        assert!(super::klasor_adi_gecerli("site"));
        assert!(!super::klasor_adi_gecerli(".."));
        assert!(!super::klasor_adi_gecerli("a/b"));
        assert!(!super::klasor_adi_gecerli(r"a\b"));
    }

    #[test]
    fn ssh_girdi_kacisi_yok() {
        assert!(super::ssh_girdi_gecerli("deploy", "ornek.com", "/home/deploy/app", 22).is_ok());
        assert!(super::ssh_girdi_gecerli("a;b", "host", "", 22).is_err());
        assert!(super::ssh_girdi_gecerli("deploy", "host", "/tmp/../etc", 22).is_err());
        assert!(super::ssh_girdi_gecerli("deploy", "host", "goreli", 22).is_err());
        assert!(super::gorsel_goreli_mi(
            "gorseller/8d0ab1da-c4d6-452c-87c7-11c109c25e32.png"
        ));
        assert!(!super::gorsel_goreli_mi("../defter.md"));
        assert!(!super::gorsel_goreli_mi("gorseller/../defter.md"));
        assert!(!super::gorsel_goreli_mi("gorseller/not.png"));
    }

    #[test]
    fn ofis_reposu_ve_sohbet_ayri() {
        let mut liste = super::ProjeListesi {
            secili: String::new(),
            projeler: Vec::new(),
        };
        assert!(super::ofis_projesini_ekle(&mut liste));
        assert_eq!(liste.secili, super::OFIS_ID);
        assert_eq!(liste.projeler[0].tur, "ofis");
        assert!(!super::ofis_projesini_ekle(&mut liste));
        let bir = super::sohbet_klasoru(super::OFIS_ID).expect("ofis sohbet");
        let iki = super::sohbet_klasoru("8d0ab1da-c4d6-452c-87c7-11c109c25e32").expect("diger");
        assert_ne!(bir, iki);
        assert!(super::sohbet_klasoru("../gizli").is_err());
        let cozulen = super::projeleri_coz(&serde_json::json!({
            "secili": super::OFIS_ID,
            "projeler": [{
                "id": super::OFIS_ID,
                "ad": "Studiolo",
                "klasor": "C:\\ofis",
                "tur": "ofis",
                "ssh": "",
                "uzak": "",
                "port": 22
            }]
        }));
        assert_eq!(cozulen.projeler[0].tur, "ofis");
    }

    #[test]
    fn ssh_kaydi_durur() {
        let liste = super::projeleri_coz(&serde_json::json!({
            "secili": "8d0ab1da-c4d6-452c-87c7-11c109c25e32",
            "projeler": [{
                "id": "8d0ab1da-c4d6-452c-87c7-11c109c25e32",
                "ad": "app",
                "klasor": "",
                "tur": "ssh",
                "ssh": "deploy@ornek.com",
                "uzak": "/home/deploy/app",
                "port": 22
            }]
        }));
        assert_eq!(liste.projeler.len(), 1);
        assert_eq!(liste.projeler[0].tur, "ssh");
        assert_eq!(liste.projeler[0].ssh, "deploy@ornek.com");
    }

    #[test]
    #[ignore = "hesaba bağlı claude çağırır"]
    fn canli_merhaba() {
        let cevap = super::sohbet_gonder_blok(
            super::OFIS_ID.to_string(),
            "Merhaba. Tek cümleyle kim olduğunu söyle.".to_string(),
            "agent".to_string(),
            Vec::new(),
            None,
            false,
            None,
        )
        .expect("cevap");
        assert!(cevap.chars().count() > 1, "{cevap}");
        let konusma = super::konusmayi_oku(super::OFIS_ID.to_string()).expect("konusma");
        assert!(konusma.contains("Merhaba"));
        let defter = defteri_oku("genel-mudur".to_string()).expect("defter");
        assert!(defter.contains("## Konuşma"));
    }
}
