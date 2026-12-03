use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};

pub(crate) const GIRDI_ESIGI: u64 = 100_000;

const BASLIKLAR: [&str; 6] = [
    "Şu anki görev",
    "Kararlar",
    "Değişen dosyalar",
    "Yarım kalan",
    "Sonraki adım",
    "Beklenen",
];

pub(crate) fn liderler() -> [&'static str; 3] {
    ["urun-lideri", "gelistirme-lideri", "kalite-lideri"]
}

pub(crate) fn uzmanlar(lider: &str) -> &'static [&'static str] {
    match lider {
        "urun-lideri" => &["deneyim-tasarimcisi"],
        "gelistirme-lideri" => &["istemci-gelistirici", "sunucu-gelistirici"],
        "kalite-lideri" => &["test-uzmani"],
        _ => &[],
    }
}

pub(crate) fn kod_yazabilir(kimlik: &str) -> bool {
    matches!(
        kimlik,
        "deneyim-tasarimcisi" | "istemci-gelistirici" | "sunucu-gelistirici" | "test-uzmani"
    )
}

pub(crate) fn kalite_mi(kimlik: &str) -> bool {
    matches!(kimlik, "kalite-lideri" | "test-uzmani")
}

pub(crate) struct PlanYaniti {
    pub metin: String,
    pub plan_modu: bool,
    pub sorular: Option<Value>,
    pub plan_karti: Option<Value>,
}

fn cit_turu(satir: &str) -> Option<&'static str> {
    match satir.trim().to_ascii_lowercase().as_str() {
        "```ys-mod" => Some("mod"),
        "```ys-soru" => Some("soru"),
        "```ys-plan" => Some("plan"),
        _ => None,
    }
}

fn kimlik_mi(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 40
        && id
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

fn kirp_metin(metin: &str, sinir: usize) -> String {
    metin.trim().chars().take(sinir).collect()
}

fn sorulari_coz(ham: &str) -> Option<Value> {
    let deger: Value = serde_json::from_str(ham.trim()).ok()?;
    let dizi = deger.get("sorular")?.as_array()?;
    if dizi.is_empty() || dizi.len() > 4 {
        return None;
    }
    let mut sorular = Vec::new();
    let mut idler = Vec::new();
    for soru in dizi {
        let id = soru.get("id")?.as_str()?.trim();
        if !kimlik_mi(id) || idler.iter().any(|kayit| kayit == id) {
            return None;
        }
        idler.push(id.to_string());
        let yazi = kirp_metin(soru.get("soru")?.as_str()?, 300);
        if yazi.is_empty() {
            return None;
        }
        let coklu = soru.get("coklu").and_then(Value::as_bool).unwrap_or(false);
        let secenekler = soru.get("secenekler")?.as_array()?;
        if secenekler.len() < 2 || secenekler.len() > 5 {
            return None;
        }
        let mut temiz = Vec::new();
        let mut sec_idler = Vec::new();
        for secenek in secenekler {
            let sec_id = secenek.get("id")?.as_str()?.trim();
            let sec_yazi = kirp_metin(secenek.get("yazi")?.as_str()?, 200);
            if !kimlik_mi(sec_id) || sec_id == "diger" || sec_yazi.is_empty() || sec_idler.iter().any(|kayit| kayit == sec_id)
            {
                return None;
            }
            sec_idler.push(sec_id.to_string());
            temiz.push(json_secenek(sec_id, &sec_yazi));
        }
        sorular.push(serde_json::json!({
            "id": id,
            "soru": yazi,
            "coklu": coklu,
            "secenekler": temiz,
        }));
    }
    Some(Value::Array(sorular))
}

fn json_secenek(id: &str, yazi: &str) -> Value {
    serde_json::json!({ "id": id, "yazi": yazi })
}

fn plani_coz(ham: &str) -> Option<Value> {
    let deger: Value = serde_json::from_str(ham.trim()).ok()?;
    let baslik = kirp_metin(deger.get("baslik")?.as_str()?, 120);
    let ozet = kirp_metin(deger.get("ozet")?.as_str()?, 600);
    if baslik.is_empty() || ozet.is_empty() {
        return None;
    }
    let govde = kirp_metin(deger.get("govde").and_then(Value::as_str).unwrap_or(""), 8000);
    let adimlar = deger.get("adimlar")?.as_array()?;
    if adimlar.is_empty() || adimlar.len() > 8 {
        return None;
    }
    let mut temiz = Vec::new();
    let mut idler = Vec::new();
    for adim in adimlar {
        let id = adim.get("id")?.as_str()?.trim();
        let icerik = kirp_metin(adim.get("icerik")?.as_str()?, 240);
        if !kimlik_mi(id) || icerik.is_empty() || idler.iter().any(|kayit| kayit == id) {
            return None;
        }
        idler.push(id.to_string());
        temiz.push(serde_json::json!({ "id": id, "icerik": icerik }));
    }
    Some(serde_json::json!({
        "baslik": baslik,
        "ozet": ozet,
        "govde": govde,
        "adimlar": temiz,
    }))
}

pub(crate) fn yanit_ayikla(cevap: &str) -> PlanYaniti {
    let mut gorunen = Vec::new();
    let mut tur: Option<&str> = None;
    let mut ic = Vec::new();
    let mut plan_modu = false;
    let mut sorular = None;
    let mut plan_karti = None;
    let citi_kapat = |tur: &str,
                      ic: &str,
                      gorunen: &mut Vec<String>,
                      plan_modu: &mut bool,
                      sorular: &mut Option<Value>,
                      plan_karti: &mut Option<Value>| {
        match tur {
            "mod" => {
                if ic.trim().eq_ignore_ascii_case("plan") {
                    *plan_modu = true;
                } else {
                    gorunen.push(ic.to_string());
                }
            }
            "soru" => match sorulari_coz(ic) {
                Some(deger) => *sorular = Some(deger),
                None => gorunen.push(ic.to_string()),
            },
            "plan" => match plani_coz(ic) {
                Some(deger) => *plan_karti = Some(deger),
                None => gorunen.push(ic.to_string()),
            },
            _ => {}
        }
    };
    for satir in cevap.lines() {
        if tur.is_none() {
            if let Some(yeni) = cit_turu(satir) {
                tur = Some(yeni);
                ic.clear();
                continue;
            }
            gorunen.push(satir.to_string());
            continue;
        }
        if satir.trim() == "```" {
            if let Some(acik) = tur.take() {
                citi_kapat(
                    acik,
                    &ic.join("\n"),
                    &mut gorunen,
                    &mut plan_modu,
                    &mut sorular,
                    &mut plan_karti,
                );
            }
            ic.clear();
            continue;
        }
        ic.push(satir.to_string());
    }
    if let Some(acik) = tur {
        gorunen.push(format!("```ys-{acik}"));
        gorunen.extend(ic);
    }
    if sorular.is_some() {
        plan_karti = None;
    }
    let mut metin = gorunen.join("\n").trim().to_string();
    if sorular.is_none() {
        let (kalan, bulunan) = metinden_sorular(&metin);
        if bulunan.is_some() {
            metin = kalan;
            sorular = bulunan;
        }
    }
    PlanYaniti {
        metin,
        plan_modu,
        sorular,
        plan_karti,
    }
}

fn soru_basligi(satir: &str) -> Option<String> {
    let s = satir.trim().trim_matches('*').trim();
    let (etiket, soru) = s.split_once([':', '：'])?;
    let etiket: String = etiket.trim().chars().flat_map(|c| c.to_lowercase()).collect();
    if etiket != "soru" && !etiket.starts_with("soru ") {
        return None;
    }
    let soru = soru.trim().trim_matches('*').trim();
    if soru.is_empty() {
        None
    } else {
        Some(soru.to_string())
    }
}

fn secenek_satiri(satir: &str) -> Option<(String, String)> {
    let mut s = satir.trim();
    if let Some(kalan) = s.strip_prefix("- ").or_else(|| s.strip_prefix("* ")) {
        s = kalan.trim();
    }
    s = s.trim_matches('*').trim();
    let mut karakterler = s.chars();
    let harf = karakterler.next()?.to_ascii_lowercase();
    if !('a'..='e').contains(&harf) {
        return None;
    }
    let sonra = karakterler.as_str().strip_prefix(')')?;
    let yazi = sonra.trim().trim_matches('*').trim();
    if yazi.is_empty() {
        None
    } else {
        Some((harf.to_string(), yazi.to_string()))
    }
}

pub(crate) fn metinden_sorular(metin: &str) -> (String, Option<Value>) {
    let satirlar: Vec<&str> = metin.lines().collect();
    let mut gorunen = Vec::new();
    let mut sorular = Vec::new();
    let mut i = 0;
    while i < satirlar.len() {
        if sorular.len() < 4 {
            if let Some(baslik) = soru_basligi(satirlar[i]) {
                let mut j = i + 1;
                while j < satirlar.len() && satirlar[j].trim().is_empty() {
                    j += 1;
                }
                let mut secenekler = Vec::new();
                while j < satirlar.len() && secenekler.len() < 5 {
                    if let Some((id, yazi)) = secenek_satiri(satirlar[j]) {
                        if secenekler.iter().any(|(eski, _): &(String, String)| eski == &id) {
                            break;
                        }
                        secenekler.push((id, yazi));
                        j += 1;
                        continue;
                    }
                    break;
                }
                if secenekler.len() >= 2 {
                    let id = format!("s{}", sorular.len() + 1);
                    sorular.push(serde_json::json!({
                        "id": id,
                        "soru": kirp_metin(&baslik, 300),
                        "coklu": false,
                        "secenekler": secenekler
                            .into_iter()
                            .map(|(sec_id, yazi)| serde_json::json!({ "id": sec_id, "yazi": kirp_metin(&yazi, 200) }))
                            .collect::<Vec<_>>(),
                    }));
                    i = j;
                    continue;
                }
            }
        }
        gorunen.push(satirlar[i].to_string());
        i += 1;
    }
    let bulunan = if sorular.is_empty() {
        None
    } else {
        Some(Value::Array(sorular))
    };
    (gorunen.join("\n").trim().to_string(), bulunan)
}

pub(crate) fn srs_ayikla(cevap: &str) -> (String, Option<String>) {
    let mut gorunen = Vec::new();
    let mut taslak = Vec::new();
    let mut icerde = false;
    let mut bitti = false;
    for satir in cevap.lines() {
        if !icerde && satir.trim().eq_ignore_ascii_case("```srs") {
            icerde = true;
            continue;
        }
        if icerde && satir.trim() == "```" {
            icerde = false;
            bitti = true;
            continue;
        }
        if icerde {
            taslak.push(satir);
        } else {
            gorunen.push(satir);
        }
    }
    let metin = gorunen.join("\n").trim().to_string();
    if !bitti {
        return (cevap.trim().to_string(), None);
    }
    let taslak = taslak.join("\n").trim().to_string();
    if taslak.is_empty() {
        return (if metin.is_empty() { cevap.trim().to_string() } else { metin }, None);
    }
    let metin = if metin.is_empty() {
        "Taslağı güncelledim.".to_string()
    } else {
        metin
    };
    (metin, Some(taslak))
}

pub(crate) fn baslik_yaz(defter: &str, baslik: &str, icerik: &str) -> Result<String, String> {
    let satirlar: Vec<&str> = defter.lines().collect();
    let bas = satirlar
        .iter()
        .position(|satir| *satir == format!("## {baslik}"))
        .ok_or_else(|| format!("Başlık yok: {baslik}"))?;
    let son = satirlar
        .iter()
        .skip(bas + 1)
        .position(|satir| satir.starts_with("## "))
        .map(|uzaklik| bas + 1 + uzaklik)
        .unwrap_or(satirlar.len());
    let mut yeni = Vec::new();
    yeni.extend_from_slice(&satirlar[..=bas]);
    yeni.push("");
    let govde = icerik.trim();
    if !govde.is_empty() {
        yeni.push(govde);
        yeni.push("");
    }
    if son < satirlar.len() {
        yeni.extend_from_slice(&satirlar[son..]);
    }
    Ok(yeni.join("\n"))
}

pub(crate) fn baslik_oku(defter: &str, baslik: &str) -> String {
    let satirlar: Vec<&str> = defter.lines().collect();
    let Some(bas) = satirlar.iter().position(|satir| *satir == format!("## {baslik}")) else {
        return String::new();
    };
    let son = satirlar
        .iter()
        .skip(bas + 1)
        .position(|satir| satir.starts_with("## "))
        .map(|uzaklik| bas + 1 + uzaklik)
        .unwrap_or(satirlar.len());
    satirlar[bas + 1..son].join("\n").trim().to_string()
}

pub(crate) fn baslik_ekle(defter: &str, baslik: &str, satir: &str) -> Result<String, String> {
    let satir = satir.trim();
    if satir.is_empty() {
        return Ok(defter.to_string());
    }
    let mevcut = baslik_oku(defter, baslik);
    if mevcut.lines().any(|satir_eski| satir_eski.trim() == satir) {
        return Ok(defter.to_string());
    }
    let birlesik = if mevcut.is_empty() {
        satir.to_string()
    } else {
        format!("{mevcut}\n{satir}")
    };
    baslik_yaz(defter, baslik, &birlesik)
}

pub(crate) fn gorev_ozeti(defter: &str) -> String {
    let mut satirlar = Vec::new();
    for baslik in BASLIKLAR {
        let govde = baslik_oku(defter, baslik);
        if !govde.is_empty() {
            satirlar.push(format!("{baslik}: {govde}"));
        }
    }
    satirlar.join("\n")
}

fn json_govde(metin: &str) -> Result<Value, String> {
    let kirpilmis = metin.trim();
    if let Ok(deger) = serde_json::from_str::<Value>(kirpilmis) {
        return Ok(deger);
    }
    if let Some(bas) = kirpilmis.find("```json") {
        let geri = &kirpilmis[bas + 7..];
        if let Some(bitis) = geri.find("```") {
            let ic = geri[..bitis].trim();
            if let Ok(deger) = serde_json::from_str::<Value>(ic) {
                return Ok(deger);
            }
        }
    }
    if let (Some(bas), Some(son)) = (kirpilmis.find('{'), kirpilmis.rfind('}')) {
        if bas < son {
            if let Ok(deger) = serde_json::from_str::<Value>(&kirpilmis[bas..=son]) {
                return Ok(deger);
            }
        }
    }
    Err("JSON okunamadı".to_string())
}

#[derive(Debug)]
pub(crate) struct Gorev {
    pub kimlik: String,
    pub gorev: String,
    pub beklenen: String,
}

pub(crate) fn gorevleri_coz(metin: &str, izin: &[&str]) -> Result<Vec<Gorev>, String> {
    let deger = json_govde(metin)?;
    let dizi = deger
        .get("gorevler")
        .and_then(Value::as_array)
        .ok_or("gorevler listesi yok")?;
    let mut gelen = Vec::new();
    for oge in dizi {
        let kimlik = oge
            .get("kimlik")
            .and_then(Value::as_str)
            .unwrap_or("")
            .trim()
            .to_string();
        let gorev = oge.get("gorev").and_then(Value::as_str).unwrap_or("").trim().to_string();
        let beklenen = oge
            .get("beklenen")
            .and_then(Value::as_str)
            .unwrap_or("")
            .trim()
            .to_string();
        if !izin.iter().any(|aday| *aday == kimlik) {
            return Err(format!("Bu görev listesinde olamaz: {kimlik}"));
        }
        if gelen.iter().any(|eski: &Gorev| eski.kimlik == kimlik) {
            return Err(format!("{kimlik} iki kez yazılmış"));
        }
        if gorev.is_empty() || beklenen.is_empty() {
            continue;
        }
        gelen.push(Gorev {
            kimlik,
            gorev,
            beklenen,
        });
    }
    Ok(gelen)
}

pub(crate) fn sonraki_coz(metin: &str) -> Result<String, String> {
    let deger = json_govde(metin)?;
    let sonraki = deger
        .get("sonraki")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string();
    if sonraki.is_empty() {
        return Err("Sonraki adım boş".to_string());
    }
    Ok(sonraki)
}

pub(crate) fn karar_coz(metin: &str) -> Result<String, String> {
    let deger = json_govde(metin)?;
    let karar = deger.get("karar").and_then(Value::as_str).unwrap_or("").trim().to_string();
    if karar.is_empty() {
        return Err("Kontrol notu boş".to_string());
    }
    Ok(karar)
}

pub(crate) fn sonuc_coz(metin: &str) -> Result<String, String> {
    let deger = json_govde(metin)?;
    let sonuc = deger.get("sonuc").and_then(Value::as_str).unwrap_or("").trim().to_string();
    if sonuc.is_empty() {
        return Err("Yayın sonucu boş".to_string());
    }
    Ok(sonuc)
}

pub(crate) fn dosyalari_coz(metin: &str) -> Result<Vec<String>, String> {
    let deger = json_govde(metin)?;
    let dizi = deger
        .get("dosyalar")
        .and_then(Value::as_array)
        .ok_or("dosyalar listesi yok")?;
    let mut yollar = Vec::new();
    for oge in dizi {
        let yol = oge.as_str().unwrap_or("").trim().replace('\\', "/");
        if yol.is_empty() || yol.starts_with('/') || yol.contains("..") || yol.contains(':') {
            return Err(format!("Dosya yolu proje içinde kalmalı: {yol}"));
        }
        yollar.push(yol);
    }
    Ok(yollar)
}

pub(crate) fn defter_alanlari(metin: &str) -> Result<Vec<(&'static str, String)>, String> {
    let deger = json_govde(metin)?;
    let ciftler = [
        ("su_anki_gorev", "Şu anki görev"),
        ("kararlar", "Kararlar"),
        ("degisen_dosyalar", "Değişen dosyalar"),
        ("yarim_kalan", "Yarım kalan"),
        ("sonraki_adim", "Sonraki adım"),
        ("beklenen", "Beklenen"),
    ];
    let mut dolu = Vec::new();
    for (anahtar, baslik) in ciftler {
        let govde = deger.get(anahtar).and_then(Value::as_str).unwrap_or("").trim().to_string();
        if !govde.is_empty() {
            dolu.push((baslik, govde));
        }
    }
    if dolu.is_empty() {
        return Err("Defter alanları boş".to_string());
    }
    Ok(dolu)
}

pub(crate) fn baglam_doldu(mesaj: &str) -> bool {
    let kucuk = mesaj.to_lowercase();
    [
        "context length",
        "prompt is too long",
        "too many tokens",
        "input is too long",
        "maximum context",
        "context window",
    ]
    .iter()
    .any(|iz| kucuk.contains(iz))
}

pub(crate) fn girdi_asildi(girdi: u64) -> bool {
    girdi >= GIRDI_ESIGI
}

pub(crate) fn girdi_oku(deger: &Value) -> u64 {
    let Some(kullanim) = deger.get("usage") else {
        return 0;
    };
    let alan = |ad: &str| kullanim.get(ad).and_then(Value::as_u64).unwrap_or(0);
    alan("input_tokens") + alan("cache_creation_input_tokens") + alan("cache_read_input_tokens")
}

pub(crate) fn proje_yolu_dogrula(yol: &str, ofis: &Path) -> Result<PathBuf, String> {
    let aday = PathBuf::from(yol.trim());
    if yol.trim().is_empty() {
        return Err("Proje klasörü boş".to_string());
    }
    let gercek = fs::canonicalize(&aday).map_err(|_| "Proje klasörü bulunamadı".to_string())?;
    if !gercek.is_dir() {
        return Err("Proje klasörü bir dizin değil".to_string());
    }
    let ofis = fs::canonicalize(ofis).map_err(|_| "Ofis klasörü bulunamadı".to_string())?;
    if gercek.starts_with(&ofis) || ofis.starts_with(&gercek) {
        return Err("Proje klasörü ofis uygulamasının içinde ya da onu kapsayamaz".to_string());
    }
    Ok(gercek)
}

#[cfg(test)]
mod tests {
    use super::{
        baglam_doldu, baslik_ekle, baslik_oku, baslik_yaz, dosyalari_coz, girdi_asildi, girdi_oku,
        gorev_ozeti, gorevleri_coz, karar_coz, kod_yazabilir, liderler, proje_yolu_dogrula,
        metinden_sorular, sonraki_coz, srs_ayikla, uzmanlar, yanit_ayikla,
        GIRDI_ESIGI,
    };
    use serde_json::json;
    use std::fs;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn ornek_defter() -> &'static str {
        "# Defter\n\n## Kimlik\n\nAd: Deneme\n\n## Şu anki görev\n\n## Kararlar\n\n## Değişen dosyalar\n\n## Yarım kalan\n\n## Sonraki adım\n\n## Beklenen\n\n## Konuşma\n\nSen: merhaba\n"
    }

    #[test]
    fn srs_citi_ayrilir() {
        let (gorunen, taslak) = srs_ayikla("Kimin kullanacağı?\n```srs\n# SRS\nTaslak\n```\n");
        assert_eq!(gorunen, "Kimin kullanacağı?");
        assert_eq!(taslak.as_deref(), Some("# SRS\nTaslak"));
    }

    #[test]
    fn plan_citleri_ayrilir() {
        let soru = yanit_ayikla(
            "Bunu planlayalım.\n```ys-mod\nplan\n```\n```ys-soru\n{\"sorular\":[{\"id\":\"hedef\",\"soru\":\"Ne olsun?\",\"coklu\":false,\"secenekler\":[{\"id\":\"a\",\"yazi\":\"Sohbet\"},{\"id\":\"b\",\"yazi\":\"Rutin\"}]}]}\n```\n```ys-plan\n{\"baslik\":\"X\",\"ozet\":\"Y\",\"govde\":\"Z\",\"adimlar\":[{\"id\":\"adim-1\",\"icerik\":\"İş\"}]}\n```",
        );
        assert!(soru.plan_modu);
        assert!(soru.sorular.is_some());
        assert!(soru.plan_karti.is_none());
        assert_eq!(soru.metin, "Bunu planlayalım.");
        let plan = yanit_ayikla(
            "```ys-plan\n{\"baslik\":\"Grokbot\",\"ozet\":\"İzole botlar\",\"govde\":\"## Yaklaşım\\nAyrı alan\",\"adimlar\":[{\"id\":\"adim-1\",\"icerik\":\"Alan aç\"}]}\n```",
        );
        assert!(!plan.plan_modu);
        assert!(plan.plan_karti.is_some());
        assert_eq!(plan.metin, "");
        let bozuk = yanit_ayikla("```ys-soru\n{bozuk}\n```");
        assert!(bozuk.sorular.is_none());
        assert!(bozuk.metin.contains("bozuk"));
        let (metin, sorular) = metinden_sorular(
            "Planı SRS'ye çeviriyorum.\n\n**Soru 1:** Bot başına varsayılan Claude modeli hangisi olsun?\n- a) Aboneliğin varsayılanı, yani `--model` verilmez\n- b) Sonnet sınıfı bir model\n- c) Opus sınıfı bir model",
        );
        assert_eq!(metin, "Planı SRS'ye çeviriyorum.");
        let dizi = sorular.expect("şıklar");
        assert_eq!(dizi.as_array().map(|liste| liste.len()), Some(1));
        assert_eq!(dizi[0]["secenekler"].as_array().map(|liste| liste.len()), Some(3));
    }

    #[test]
    fn cit_yoksa_taslak_yok() {
        let (gorunen, taslak) = srs_ayikla("Yalnız soru");
        assert_eq!(gorunen, "Yalnız soru");
        assert!(taslak.is_none());
    }

    #[test]
    fn baslik_konusmayi_silmez() {
        let yeni = baslik_yaz(ornek_defter(), "Şu anki görev", "Liderliği böl").expect("yaz");
        assert!(yeni.contains("Sen: merhaba"));
        assert_eq!(baslik_oku(&yeni, "Şu anki görev"), "Liderliği böl");
        assert!(baslik_oku(&yeni, "Kararlar").is_empty());
        let ekli = baslik_ekle(&yeni, "Değişen dosyalar", "src/ana.ts").expect("ek");
        assert_eq!(baslik_oku(&ekli, "Değişen dosyalar"), "src/ana.ts");
        assert!(gorev_ozeti(&ekli).contains("Şu anki görev: Liderliği böl"));
        assert!(!gorev_ozeti(&ekli).contains("merhaba"));
    }

    #[test]
    fn gorev_kimligi_reddedilir() {
        let metin = r#"{"gorevler":[
            {"kimlik":"genel-mudur","gorev":"x","beklenen":"y"},
            {"kimlik":"urun-lideri","gorev":"a","beklenen":"b"},
            {"kimlik":"gelistirme-lideri","gorev":"c","beklenen":"d"}
        ]}"#;
        let hata = gorevleri_coz(metin, &liderler()).expect_err("red");
        assert!(hata.contains("genel-mudur"));
    }

    #[test]
    fn lider_yalniz_kendi_uzmanini_alir() {
        let metin = r#"{"gorevler":[{"kimlik":"istemci-gelistirici","gorev":"ekran","beklenen":"sayfa"}]}"#;
        assert!(gorevleri_coz(metin, uzmanlar("urun-lideri")).is_err());
        let tek = gorevleri_coz(metin, uzmanlar("gelistirme-lideri")).expect("tek uzman");
        assert_eq!(tek.len(), 1);
        let bos = gorevleri_coz(r#"{"gorevler":[]}"#, uzmanlar("gelistirme-lideri")).expect("bos");
        assert!(bos.is_empty());
        let atlanan = gorevleri_coz(
            r#"{"gorevler":[{"kimlik":"istemci-gelistirici","gorev":"","beklenen":""},{"kimlik":"sunucu-gelistirici","gorev":"api","beklenen":"uç"}]}"#,
            uzmanlar("gelistirme-lideri"),
        )
        .expect("bos gorev atlanir");
        assert_eq!(atlanan.len(), 1);
        assert_eq!(atlanan[0].kimlik, "sunucu-gelistirici");
        let tam = r#"{"gorevler":[
            {"kimlik":"istemci-gelistirici","gorev":"ekran","beklenen":"sayfa"},
            {"kimlik":"sunucu-gelistirici","gorev":"api","beklenen":"uç"}
        ]}"#;
        let liste = gorevleri_coz(tam, uzmanlar("gelistirme-lideri")).expect("tam");
        assert_eq!(liste.len(), 2);
        assert!(kod_yazabilir("test-uzmani"));
        assert!(!kod_yazabilir("genel-mudur"));
    }

    #[test]
    fn sonraki_ve_dosya_yolu() {
        assert_eq!(sonraki_coz(r#"{"sonraki":"Önce akışı yazarım"}"#).unwrap(), "Önce akışı yazarım");
        assert!(karar_coz(r#"Not: {"karar":"Eksik var"}"#).unwrap().contains("Eksik"));
        assert!(dosyalari_coz(r#"{"dosyalar":["../defter.md"]}"#).is_err());
        assert!(dosyalari_coz(r#"{"dosyalar":["src/ana.ts"]}"#).is_ok());
    }

    #[test]
    fn baglam_esigi() {
        assert!(baglam_doldu("prompt is too long for the context window"));
        assert!(!baglam_doldu("bağlantı koptu"));
        assert!(!girdi_asildi(GIRDI_ESIGI - 1));
        assert!(girdi_asildi(GIRDI_ESIGI));
        let deger = json!({
            "usage": {"input_tokens": 10, "cache_creation_input_tokens": 20, "cache_read_input_tokens": 30}
        });
        assert_eq!(girdi_oku(&deger), 60);
    }

    #[test]
    fn proje_ofisin_disinda_olmali() {
        let damga = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis();
        let kok = std::env::temp_dir().join(format!("ofis-kok-{damga}"));
        let dis = std::env::temp_dir().join(format!("ofis-dis-{damga}"));
        let ic = kok.join("ic");
        fs::create_dir_all(&ic).unwrap();
        fs::create_dir_all(&dis).unwrap();
        assert!(proje_yolu_dogrula(dis.to_str().unwrap(), &kok).is_ok());
        assert!(proje_yolu_dogrula(ic.to_str().unwrap(), &kok).is_err());
        assert!(proje_yolu_dogrula(kok.to_str().unwrap(), &ic).is_err());
        let _ = fs::remove_dir_all(&kok);
        let _ = fs::remove_dir_all(&dis);
    }
}
