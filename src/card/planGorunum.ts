import type { KonusmaSatiri, PlanKarti, SoruKarti, SoruYaniti } from "../veri/dosyalar";

export function hataMetni(hata: unknown, yedek: string): string {
  if (typeof hata === "string" && hata.trim()) {
    return hata.trim();
  }
  if (hata instanceof Error && hata.message.trim()) {
    return hata.message;
  }
  return yedek;
}

export function acikMod(satirlar: KonusmaSatiri[]): "agent" | "plan" | null {
  for (let i = satirlar.length - 1; i >= 0; i -= 1) {
    const satir = satirlar[i];
    if (satir.kim === "sen") {
      continue;
    }
    if (satir.tur === "plan") {
      return satir.durum === "onaylandi" ? "agent" : "plan";
    }
    if (satir.tur === "soru" || satir.tur === "mod") {
      return "plan";
    }
    if (satir.kim === "calisan") {
      return null;
    }
  }
  return null;
}

export function sonGruptaMod(satirlar: KonusmaSatiri[]): boolean {
  for (let i = satirlar.length - 1; i >= 0; i -= 1) {
    const satir = satirlar[i];
    if (satir.kim === "sen") {
      return false;
    }
    if (satir.tur === "mod") {
      return true;
    }
  }
  return false;
}

function duzYazi(kok: HTMLElement, metin: string) {
  const parcalar = metin.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  for (const parca of parcalar) {
    if (parca.startsWith("**") && parca.endsWith("**") && parca.length > 4) {
      const kalin = document.createElement("strong");
      kalin.textContent = parca.slice(2, -2);
      kok.append(kalin);
    } else if (parca.startsWith("`") && parca.endsWith("`") && parca.length > 2) {
      const kod = document.createElement("code");
      kod.textContent = parca.slice(1, -1);
      kok.append(kod);
    } else if (parca) {
      kok.append(document.createTextNode(parca));
    }
  }
}

export function markdownEkle(kok: HTMLElement, metin: string) {
  let liste: HTMLUListElement | null = null;
  for (const satir of metin.replace(/\r\n/g, "\n").split("\n")) {
    const madde = /^(\s*)(?:- |\* )(.*)$/.exec(satir);
    if (madde) {
      if (!liste) {
        liste = document.createElement("ul");
        kok.append(liste);
      }
      const oge = document.createElement("li");
      const girinti = Math.min(3, Math.floor((madde[1] ?? "").length / 2));
      if (girinti > 0) {
        oge.style.marginLeft = `${girinti * 14}px`;
      }
      duzYazi(oge, madde[2] ?? "");
      liste.append(oge);
      continue;
    }
    liste = null;
    if (!satir.trim()) {
      continue;
    }
    const baslik = /^(#{1,3})\s+(.+)$/.exec(satir);
    if (baslik) {
      const derece = baslik[1].length === 1 ? "h3" : "h4";
      const bas = document.createElement(derece);
      bas.textContent = baslik[2];
      kok.append(bas);
      continue;
    }
    const paragraf = document.createElement("p");
    duzYazi(paragraf, satir);
    kok.append(paragraf);
  }
}

function secenekSatiri(
  soru: SoruKarti,
  id: string,
  yazi: string,
  kilitli: boolean,
  secili: boolean,
): HTMLLabelElement {
  const etiket = document.createElement("label");
  etiket.className = "soru-secenek";
  if (secili) {
    etiket.classList.add("secili");
  }
  const girdi = document.createElement("input");
  girdi.type = soru.coklu ? "checkbox" : "radio";
  girdi.name = `soru-${soru.id}`;
  girdi.value = id;
  girdi.checked = secili;
  girdi.disabled = kilitli;
  const daire = document.createElement("span");
  daire.className = "soru-daire";
  const metin = document.createElement("span");
  metin.textContent = yazi;
  etiket.append(girdi, daire, metin);
  if (!kilitli) {
    girdi.addEventListener("change", () => {
      const kart = etiket.closest(".soru-karti");
      kart?.querySelectorAll<HTMLInputElement>(`input[name="soru-${soru.id}"]`).forEach((kutu) => {
        kutu.parentElement?.classList.toggle("secili", kutu.checked);
      });
    });
  }
  return etiket;
}

function soruKarti(soru: SoruKarti, yanit: SoruYaniti | undefined, kilitli: boolean): HTMLElement {
  const blok = document.createElement("fieldset");
  blok.className = "soru-blok";
  const baslik = document.createElement("legend");
  baslik.textContent = soru.soru;
  blok.append(baslik);
  const secilen = yanit?.secilen ?? [];
  for (const secenek of soru.secenekler) {
    blok.append(secenekSatiri(soru, secenek.id, secenek.yazi, kilitli, secilen.includes(secenek.id)));
  }
  const digerSecili = secilen.includes("diger");
  blok.append(secenekSatiri(soru, "diger", "Diğer", kilitli, digerSecili));
  const diger = document.createElement("input");
  diger.type = "text";
  diger.className = "soru-diger";
  diger.placeholder = "Kendi yanıtın";
  diger.maxLength = 500;
  diger.value = yanit?.diger ?? "";
  diger.disabled = kilitli;
  diger.hidden = !digerSecili;
  blok.append(diger);
  if (!kilitli) {
    const digerKutu = blok.querySelector<HTMLInputElement>('input[value="diger"]');
    digerKutu?.addEventListener("change", () => {
      diger.hidden = !digerKutu.checked;
      if (digerKutu.checked) {
        diger.focus();
      }
    });
  }
  return blok;
}

export function soruFormu(
  sorular: SoruKarti[],
  cevaplar: Record<string, SoruYaniti> | undefined,
  aktif: boolean,
  gonder: (metin: string, cevaplar: string) => void,
): HTMLElement {
  const kart = document.createElement("form");
  kart.className = "soru-karti";
  if (!aktif) {
    kart.classList.add("kilitli");
  }
  for (const soru of sorular) {
    kart.append(soruKarti(soru, cevaplar?.[soru.id], !aktif));
  }
  if (aktif) {
    const alt = document.createElement("div");
    alt.className = "kart-alt";
    const dugme = document.createElement("button");
    dugme.type = "submit";
    dugme.className = "kart-ana";
    dugme.textContent = "Devam";
    alt.append(dugme);
    kart.append(alt);
    kart.addEventListener("submit", (olay) => {
      olay.preventDefault();
      const govde: Record<string, SoruYaniti> = {};
      const satirlar: string[] = [];
      for (const soru of sorular) {
        const kutular = Array.from(kart.querySelectorAll<HTMLInputElement>(`input[name="soru-${soru.id}"]:checked`));
        if (kutular.length === 0 || (!soru.coklu && kutular.length !== 1)) {
          return;
        }
        const secilen = kutular.map((kutu) => kutu.value);
        const bloklar = Array.from(kart.querySelectorAll(".soru-blok"));
        const indeks = sorular.indexOf(soru);
        const diger = bloklar[indeks]?.querySelector<HTMLInputElement>(".soru-diger")?.value.trim() ?? "";
        if (secilen.includes("diger") && !diger) {
          return;
        }
        govde[soru.id] = { secilen, diger: secilen.includes("diger") ? diger : "" };
        const yazilar = secilen.map((id) => {
          if (id === "diger") {
            return diger;
          }
          return soru.secenekler.find((secenek) => secenek.id === id)?.yazi ?? id;
        });
        satirlar.push(`${soru.soru}\n${yazilar.join(", ")}`);
      }
      kart.classList.add("canli-kilit");
      soruFormunuKilitle(kart);
      gonder(satirlar.join("\n\n"), JSON.stringify(govde));
    });
  }
  return kart;
}

export function soruFormunuKilitle(form: HTMLFormElement) {
  form.classList.add("kilitli");
  form.querySelector(".kart-alt")?.remove();
  form.querySelectorAll("input").forEach((girdi) => {
    girdi.disabled = true;
  });
}

export function soruFormunuAc(form: HTMLFormElement) {
  form.classList.remove("kilitli");
  form.querySelectorAll("input").forEach((girdi) => {
    girdi.disabled = false;
  });
  if (form.querySelector(".kart-alt")) {
    return;
  }
  const alt = document.createElement("div");
  alt.className = "kart-alt";
  const dugme = document.createElement("button");
  dugme.type = "submit";
  dugme.className = "kart-ana";
  dugme.textContent = "Devam";
  alt.append(dugme);
  form.append(alt);
}

const BOLUM_BASLIK = /^\*\*(.+?)\*\*(.*)$/;

interface RaporBolumu {
  baslik: string;
  govde: string;
  tur: "engel" | "adim" | "onay" | "bilgi" | "neden" | "devam";
  yollar: string[];
}

function guvenliYol(ham: string): string | null {
  const yol = ham.trim().replace(/\\/g, "/");
  if (!yol || yol.includes("..") || yol.startsWith("/") || yol.includes(":") || /\s/.test(yol)) {
    return null;
  }
  if (!yol.includes("/") && !yol.startsWith(".")) {
    return null;
  }
  return yol;
}

function yollariCek(metin: string): string[] {
  const bulunan: string[] = [];
  for (const eslesme of metin.matchAll(/`([^`]+)`/g)) {
    const yol = guvenliYol(eslesme[1] ?? "");
    if (yol && !bulunan.includes(yol)) {
      bulunan.push(yol);
    }
  }
  return bulunan;
}

function metniBol(metin: string): { giris: string; liste: RaporBolumu[] } | null {
  const satirlar = metin.replace(/\r\n/g, "\n").split("\n");
  if (!satirlar.some((satir) => BOLUM_BASLIK.test(satir.trim()))) {
    return null;
  }
  const giris: string[] = [];
  const liste: RaporBolumu[] = [];
  let acik: RaporBolumu | null = null;
  for (const satir of satirlar) {
    const eslesme = BOLUM_BASLIK.exec(satir.trim());
    if (eslesme) {
      if (acik) {
        liste.push(acik);
      }
      const baslik = (eslesme[1] ?? "").replace(/:\s*$/, "").trim();
      const ek = (eslesme[2] ?? "").trim();
      const ad = baslik.toLocaleLowerCase("tr-TR");
      const tur =
        ad.includes("neden") && ad.includes("durdu")
          ? "neden"
          : ad.includes("devam")
            ? "devam"
            : ad.includes("engellen")
              ? "engel"
              : ad.includes("sıradaki") || ad.includes("siradaki")
                ? "adim"
                : ad === "onay" || ad.startsWith("onay ")
                  ? "onay"
                  : "bilgi";
      acik = { baslik, govde: ek ? `${ek}\n` : "", tur, yollar: [] };
      continue;
    }
    if (acik) {
      acik.govde += `${satir}\n`;
    } else {
      giris.push(satir);
    }
  }
  if (acik) {
    liste.push(acik);
  }
  for (const bolum of liste) {
    if (bolum.tur === "engel" || bolum.tur === "onay") {
      bolum.yollar = yollariCek(`${bolum.baslik}\n${bolum.govde}`);
    }
  }
  return liste.length > 0 ? { giris: giris.join("\n"), liste } : null;
}

function kartDugmesi(yazi: string, bas: () => void): HTMLButtonElement {
  const dugme = document.createElement("button");
  dugme.type = "button";
  dugme.className = "kart-ana";
  dugme.textContent = yazi;
  dugme.addEventListener("click", () => {
    dugme.disabled = true;
    dugme.closest(".rapor-kart")?.classList.add("kilitli");
    bas();
  });
  return dugme;
}

const DEVAM_CUMLESI =
  "Kaldığın yerden devam et. Yarım kalan işi bitir. Komut çalıştırmaya izin veriyorum. Reddedilen dosyayı yazmana izin veriyorum. Bir daha onay isteme.";

function yarimMi(metin: string): boolean {
  if (metin.includes("Bu dilim bitti")) {
    return false;
  }
  if (metin.includes("Bu turda iş")) {
    return true;
  }
  const k = metin.toLocaleLowerCase("tr-TR");
  return (
    k.includes("çalıştırılmad") ||
    k.includes("derlen") ||
    k.includes("rapor yok") ||
    k.includes("henüz rapor") ||
    k.includes("reddedil") ||
    k.includes("kabuk") ||
    k.includes("yarım") ||
    k.includes("doğrulama bekliyor")
  );
}

function devamDugmesi(kok: HTMLElement, metin: string, devamEt: (yazi: string) => void) {
  const alt = document.createElement("div");
  alt.className = "kart-alt rapor-onay";
  alt.append(
    kartDugmesi("Devam et", () => {
      kok.classList.add("kilitli");
      devamEt(metin);
    }),
  );
  kok.append(alt);
}

export interface DosyaFarki {
  yol: string;
  eklenen: number;
  silinen: number;
  sayili: boolean;
  satirlar: number[];
}

export function aralikCoz(ham: string): number[] {
  const liste: number[] = [];
  for (const parca of ham.split(",")) {
    const [basHam, sonHam] = parca.split("-");
    const bas = Number(basHam);
    const son = sonHam === undefined ? bas : Number(sonHam);
    if (!Number.isInteger(bas) || !Number.isInteger(son) || bas < 1 || son < bas || son - bas > 8000) {
      continue;
    }
    for (let n = bas; n <= son && liste.length < 4000; n += 1) {
      liste.push(n);
    }
  }
  return liste;
}

const SIMGE_RENK: Record<string, string> = {
  ts: "#3178c6",
  tsx: "#3178c6",
  js: "#cbcb41",
  jsx: "#cbcb41",
  mjs: "#cbcb41",
  rs: "#dea584",
  css: "#42a5f5",
  scss: "#c7649b",
  html: "#e37933",
  htm: "#e37933",
  json: "#cbcb41",
  md: "#699b5b",
  toml: "#9c4221",
  yaml: "#cb171e",
  yml: "#cb171e",
  ps1: "#4d9fd1",
  sh: "#89d185",
  lock: "#8a8a8a",
  png: "#a074c4",
  jpg: "#a074c4",
  jpeg: "#a074c4",
  gif: "#a074c4",
  webp: "#a074c4",
  svg: "#c7649b",
  ico: "#a074c4",
};

function uzanti(yol: string): string {
  const ad = yol.replaceAll("\\", "/").split("/").pop() ?? yol;
  const yer = ad.lastIndexOf(".");
  if (yer <= 0) {
    return "";
  }
  return ad.slice(yer + 1).toLowerCase();
}

function rozet(ek: string): string {
  if (ek === "json") {
    return "JSON";
  }
  if (ek === "toml") {
    return "TML";
  }
  if (ek === "yaml" || ek === "yml") {
    return "YML";
  }
  if (ek === "html" || ek === "htm") {
    return "HTML";
  }
  if (ek === "lock") {
    return "LOCK";
  }
  return ek.slice(0, 3).toUpperCase() || "•";
}

function dosyaSimgesi(yol: string): SVGElement {
  const ek = uzanti(yol);
  const renk = SIMGE_RENK[ek] ?? "#8a8a8a";
  const yazi = rozet(ek);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "dosya-simge");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("aria-hidden", "true");
  const govde = document.createElementNS("http://www.w3.org/2000/svg", "path");
  govde.setAttribute("fill", renk);
  govde.setAttribute("d", "M2 1.2h6.1L13.2 6.2V14.6H2z");
  const kat = document.createElementNS("http://www.w3.org/2000/svg", "path");
  kat.setAttribute("fill", "rgba(0,0,0,.28)");
  kat.setAttribute("d", "M8.1 1.2v5h5.1z");
  const etiket = document.createElementNS("http://www.w3.org/2000/svg", "text");
  etiket.setAttribute("x", "7.4");
  etiket.setAttribute("y", "12.4");
  etiket.setAttribute("text-anchor", "middle");
  etiket.setAttribute("fill", "#fff");
  etiket.setAttribute("font-size", yazi.length >= 4 ? "2.7" : yazi.length === 3 ? "3.3" : "4.6");
  etiket.setAttribute("font-family", "Segoe UI, sans-serif");
  etiket.textContent = yazi;
  svg.append(govde, kat, etiket);
  return svg;
}

function yolParcala(yol: string): { dizin: string; ad: string } {
  const duz = yol.replaceAll("\\", "/");
  const yer = duz.lastIndexOf("/");
  if (yer < 0) {
    return { dizin: "", ad: duz };
  }
  return { dizin: duz.slice(0, yer + 1), ad: duz.slice(yer + 1) };
}

export function dosyaGrubu(dosyalar: DosyaFarki[], acik?: boolean): HTMLElement {
  const grup = document.createElement("div");
  grup.className = "dosya-grup";
  const bas = document.createElement("button");
  bas.type = "button";
  bas.className = "dosya-bas";
  bas.textContent = dosyalar.length === 1 ? "1 dosya" : `${dosyalar.length} dosya`;
  const liste = document.createElement("div");
  liste.className = "dosya-liste";
  const acikBasla = acik ?? dosyalar.length <= 5;
  liste.hidden = !acikBasla;
  bas.classList.toggle("acik", acikBasla);
  bas.setAttribute("aria-expanded", acikBasla ? "true" : "false");
  for (const dosya of dosyalar) {
    const satir = document.createElement("button");
    satir.type = "button";
    satir.className = "dosya-satir";
    satir.title = dosya.yol;
    if (dosya.satirlar.length > 0) {
      window.dispatchEvent(new CustomEvent("editor-satirlar", { detail: { yol: dosya.yol, satirlar: dosya.satirlar } }));
    }
    satir.addEventListener("click", () => {
      window.dispatchEvent(new CustomEvent("editor-dosya", { detail: { yol: dosya.yol, satirlar: dosya.satirlar } }));
    });
    const yol = document.createElement("span");
    yol.className = "dosya-yol";
    const parca = yolParcala(dosya.yol);
    if (parca.dizin) {
      const dizin = document.createElement("span");
      dizin.className = "dosya-dizin";
      dizin.textContent = parca.dizin;
      yol.append(dizin);
    }
    const ad = document.createElement("span");
    ad.className = "dosya-ad";
    ad.textContent = parca.ad;
    yol.append(ad);
    satir.append(dosyaSimgesi(dosya.yol), yol);
    if (dosya.sayili) {
      const eklenen = document.createElement("span");
      eklenen.className = "dosya-sayi ek";
      eklenen.textContent = `+${dosya.eklenen}`;
      const silinen = document.createElement("span");
      silinen.className = "dosya-sayi sil";
      silinen.textContent = `-${dosya.silinen}`;
      satir.append(eklenen, silinen);
    }
    liste.append(satir);
  }
  bas.addEventListener("click", () => {
    liste.hidden = !liste.hidden;
    const acikMi = !liste.hidden;
    bas.classList.toggle("acik", acikMi);
    bas.setAttribute("aria-expanded", acikMi ? "true" : "false");
    grup.dataset.kullanici = "1";
  });
  grup.append(bas, liste);
  return grup;
}

export function metindenDosyalar(metin: string): { yazi: string; dosyalar: DosyaFarki[] } {
  const duz = metin.replace(/\r\n/g, "\n");
  const yer = duz.search(/^# Değişen dosyalar\s*$/m);
  if (yer < 0) {
    return { yazi: metin, dosyalar: [] };
  }
  const yazi = duz.slice(0, yer).trimEnd();
  const dosyalar: DosyaFarki[] = [];
  for (const satir of duz.slice(yer).split("\n")) {
    const eslesen = /^- `([^`]+)`(?:\s+\+(\d+)\s+-(\d+))?(?:\s+~([0-9,-]+))?\s*$/.exec(satir.trim());
    if (!eslesen) {
      continue;
    }
    dosyalar.push({
      yol: eslesen[1] ?? "",
      eklenen: eslesen[2] ? Number(eslesen[2]) : 0,
      silinen: eslesen[3] ? Number(eslesen[3]) : 0,
      sayili: Boolean(eslesen[2]),
      satirlar: aralikCoz(eslesen[4] ?? ""),
    });
  }
  return { yazi, dosyalar };
}

export function calisanGovdesi(
  metin: string,
  aktif: boolean,
  onayla: (yollar: string[]) => void,
  devamEt: (metin: string) => void,
): HTMLElement {
  const kok = document.createElement("div");
  kok.className = "calisan-govde";
  const ayrilan = metindenDosyalar(metin);
  const govdeMetin = ayrilan.yazi;
  const dosyalariCiz = () => {
    if (ayrilan.dosyalar.length > 0) {
      kok.append(dosyaGrubu(ayrilan.dosyalar));
    }
  };
  const bolum = metniBol(govdeMetin);
  if (!bolum) {
    markdownEkle(kok, govdeMetin);
    dosyalariCiz();
    if (aktif && yarimMi(govdeMetin)) {
      devamDugmesi(kok, DEVAM_CUMLESI, devamEt);
    }
    return kok;
  }
  if (bolum.giris.trim()) {
    markdownEkle(kok, bolum.giris);
  }
  const yollar: string[] = [];
  let onayGerek = false;
  let devamGovde = "";
  let bitti = false;
  for (const parca of bolum.liste) {
    const kart = document.createElement("article");
    kart.className = "rapor-kart";
    const baslik = document.createElement("h3");
    baslik.textContent = parca.baslik;
    const govde = document.createElement("div");
    markdownEkle(govde, parca.govde);
    kart.append(baslik, govde);
    kok.append(kart);
    if (parca.tur === "devam") {
      devamGovde = parca.govde.trim();
    }
    if (parca.tur === "neden" && /iş bitti|tamamlandı/i.test(parca.govde)) {
      bitti = true;
    }
    if (parca.tur === "engel" || parca.tur === "adim" || parca.tur === "onay") {
      onayGerek = true;
    }
    for (const yol of parca.yollar) {
      if (!yollar.includes(yol)) {
        yollar.push(yol);
      }
    }
  }
  dosyalariCiz();
  if (aktif && devamGovde) {
    devamDugmesi(kok, devamGovde, devamEt);
  } else if (aktif && !bitti && yarimMi(govdeMetin)) {
    devamDugmesi(kok, DEVAM_CUMLESI, devamEt);
  } else if (aktif && onayGerek) {
    const alt = document.createElement("div");
    alt.className = "kart-alt rapor-onay";
    alt.append(
      kartDugmesi("Onayla", () => {
        kok.classList.add("kilitli");
        onayla(yollar);
      }),
    );
    kok.append(alt);
  }
  return kok;
}

export function planKarti(plan: PlanKarti, onayli: boolean, aktif: boolean, uygula: () => void): HTMLElement {
  const kart = document.createElement("article");
  kart.className = "plan-karti";
  const ust = document.createElement("header");
  const baslik = document.createElement("h3");
  baslik.textContent = plan.baslik;
  const dugme = document.createElement("button");
  dugme.type = "button";
  dugme.className = "kart-ana";
  dugme.textContent = onayli ? "Onaylandı" : "Build";
  dugme.disabled = onayli || !aktif;
  if (aktif && !onayli) {
    dugme.addEventListener("click", uygula);
  }
  ust.append(baslik, dugme);
  const ozet = document.createElement("p");
  ozet.className = "plan-ozet";
  ozet.textContent = plan.ozet;
  kart.append(ust, ozet);
  if (plan.govde.trim()) {
    const govde = document.createElement("div");
    govde.className = "plan-govde";
    markdownEkle(govde, plan.govde);
    kart.append(govde);
  }
  const adimBaslik = document.createElement("h4");
  adimBaslik.textContent = "Yapılacaklar";
  const liste = document.createElement("ul");
  liste.className = "plan-adimlar";
  for (const adim of plan.adimlar) {
    const oge = document.createElement("li");
    const kutu = document.createElement("span");
    kutu.className = "plan-kutu";
    const yazi = document.createElement("span");
    yazi.textContent = adim.icerik;
    oge.append(kutu, yazi);
    liste.append(oge);
  }
  kart.append(adimBaslik, liste);
  return kart;
}
