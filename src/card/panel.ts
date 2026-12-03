import { listen } from "@tauri-apps/api/event";
import { editoruKur } from "../editor/editor";
import { EKIP_AD, type KisiKaydi } from "../domain/types";
import { durumKisalt, type OfisHareket } from "../office/kontrol";
import { portreUret } from "../people/kukla/parcalar";
import {
  acikMod,
  aralikCoz,
  calisanGovdesi,
  dosyaGrubu,
  hataMetni,
  markdownEkle,
  planKarti,
  sonGruptaMod,
  soruFormu,
  soruFormunuAc,
  type DosyaFarki,
} from "./planGorunum";
import {
  gorselEkle,
  gorselSec,
  gorselSil,
  klasorOlustur,
  klasorSec,
  konusmayiOku,
  masaustuMu,
  modelOku,
  modelSec,
  projeEkle,
  projeKaldir,
  projeleriOku,
  projeSec,
  sohbetDurdur,
  sohbetGonder,
  sshBaglan,
  urunGoster,
  type KonusmaSatiri,
  type ProjeKaydi,
  type ProjeListesi,
  type SohbetModu,
} from "../veri/dosyalar";

function gorselAdresi(proje: string, ad: string): string {
  return `/sirket/sohbetler/${proje}/${ad}`;
}

function raporSatiri(metin: string): boolean {
  return (
    metin.includes("liderlere iş bölüyor") ||
    metin.includes("adlı lidere iş verdi") ||
    metin.includes("uzmanlarına iş veriyor") ||
    metin.includes("adlı uzmana iş verdi") ||
    metin.includes("kendi alanında çalışıyor") ||
    (metin.includes("notunu ") && metin.includes("iletti")) ||
    metin.includes("görevi bölemedi")
  );
}

function yavasYaz(kok: HTMLElement, kaydir: () => void) {
  const walker = document.createTreeWalker(kok, NodeFilter.SHOW_TEXT);
  const parcalar: { dugum: Text; tam: string }[] = [];
  while (walker.nextNode()) {
    const dugum = walker.currentNode as Text;
    if (dugum.parentElement?.closest(".dosya-grup, .kart-alt, button")) {
      continue;
    }
    if (!dugum.data) {
      continue;
    }
    parcalar.push({ dugum, tam: dugum.data });
    dugum.data = "";
  }
  const gizle = [...kok.querySelectorAll<HTMLElement>(".dosya-grup, .kart-alt")];
  for (const oge of gizle) {
    oge.style.display = "none";
  }
  if (parcalar.length === 0) {
    for (const oge of gizle) {
      oge.style.display = "";
    }
    return;
  }
  const toplam = parcalar.reduce((sayi, parca) => sayi + parca.tam.length, 0);
  const hiz = toplam > 900 ? 8 : toplam > 400 ? 4 : 2;
  let sira = 0;
  let harf = 0;
  const adim = () => {
    if (!kok.isConnected) {
      return;
    }
    let kalan = hiz;
    while (kalan > 0 && sira < parcalar.length) {
      const parca = parcalar[sira];
      const dilim = parca.tam.slice(harf, harf + kalan);
      parca.dugum.data += dilim;
      harf += dilim.length;
      kalan -= dilim.length;
      if (harf >= parca.tam.length) {
        sira += 1;
        harf = 0;
      }
    }
    kaydir();
    if (sira < parcalar.length) {
      window.setTimeout(adim, 20);
    } else {
      for (const oge of gizle) {
        oge.style.display = "";
      }
      kaydir();
    }
  };
  adim();
}

function sade(satir: KonusmaSatiri): { ozet: string; detay: string } {
  if (satir.detay) {
    return { ozet: satir.metin, detay: satir.detay };
  }
  const metin = satir.metin;
  const dosya = metin.match(/^(.+?) ((?:[\w.-]+\/)+[\w.-]+) dosyasını (yazıyor|düzenliyor)\.?$/);
  if (dosya) {
    const fiil = dosya[3] === "düzenliyor" ? "bir dosyayı düzenliyor" : "bir dosya yazıyor";
    return { ozet: `${dosya[1]} ${fiil}`, detay: dosya[2] };
  }
  const bakis = metin.match(/^(.+?) ((?:[\w.-]+\/)+[\w.-]+) dosyasına bakıyor\.?$/);
  if (bakis) {
    return { ozet: `${bakis[1]} bir dosyaya bakıyor`, detay: bakis[2] };
  }
  const ok = metin.indexOf(": ");
  if ((metin.includes("→") || metin.includes("bölemedi")) && ok > 0) {
    return { ozet: metin.slice(0, ok), detay: metin.slice(ok + 2) };
  }
  return { ozet: metin, detay: "" };
}

function isSatiri(satir: KonusmaSatiri): HTMLElement {
  const { ozet, detay } = sade(satir);
  const kutu = document.createElement("div");
  kutu.className = "is-satir";
  const dugme = document.createElement("button");
  dugme.type = "button";
  dugme.className = "is-ozet";
  dugme.textContent = ozet;
  kutu.append(dugme);
  if (detay.trim()) {
    dugme.classList.add("acilir");
    const govde = document.createElement("p");
    govde.className = "is-detay";
    govde.hidden = true;
    govde.textContent = detay;
    dugme.addEventListener("click", () => {
      govde.hidden = !govde.hidden;
      dugme.classList.toggle("acik", !govde.hidden);
    });
    kutu.append(govde);
  }
  return kutu;
}

type AsamaTuru = "bak" | "yaz" | "duzen" | "tek";

function asamaTuru(ozet: string): AsamaTuru {
  if (/ bir dosyaya bakıyor$/.test(ozet)) {
    return "bak";
  }
  if (/ bir dosya yazıyor$/.test(ozet)) {
    return "yaz";
  }
  if (/ bir dosyayı (?:düzenliyor|değiştiriyor)$/.test(ozet)) {
    return "duzen";
  }
  return "tek";
}

function asamaOzeti(ad: string, tur: Exclude<AsamaTuru, "tek">, adet: number): string {
  if (tur === "bak") {
    return adet <= 1 ? `${ad} bir dosyaya bakıyor` : `${ad} ${adet} dosyaya bakıyor`;
  }
  if (tur === "yaz") {
    return adet <= 1 ? `${ad} bir dosya yazıyor` : `${ad} ${adet} dosya yazıyor`;
  }
  return adet <= 1 ? `${ad} bir dosyayı düzenliyor` : `${ad} ${adet} dosyayı düzenliyor`;
}

function asamayiEkle(grup: HTMLElement, satir: KonusmaSatiri) {
  const govde = grup.querySelector<HTMLElement>(".is-liste");
  if (!govde) {
    return;
  }
  const sadeSatir = sade(satir);
  const tur = asamaTuru(sadeSatir.ozet);
  const ad = sadeSatir.ozet.split(" ")[0] ?? "";
  const son = govde.lastElementChild as HTMLElement | null;
  if (tur !== "tek" && son?.dataset.asama === tur && son.dataset.ad === ad) {
    const yollar = (son.dataset.yollar ?? "").split("\n").filter(Boolean);
    if (!sadeSatir.detay || yollar.includes(sadeSatir.detay)) {
      return;
    }
    yollar.push(sadeSatir.detay);
    son.dataset.yollar = yollar.join("\n");
    const ozet = son.querySelector(".is-ozet");
    if (ozet) {
      ozet.textContent = asamaOzeti(ad, tur, yollar.length);
    }
    const detay = son.querySelector(".is-detay");
    if (detay) {
      detay.textContent = yollar.join("\n");
    }
  } else if (
    tur === "tek" &&
    son?.querySelector(".is-ozet")?.textContent === sadeSatir.ozet &&
    (son.querySelector(".is-detay")?.textContent ?? "") === sadeSatir.detay
  ) {
    return;
  } else {
    const kutu = isSatiri({ ...satir, metin: sadeSatir.ozet, detay: sadeSatir.detay });
    kutu.dataset.asama = tur;
    kutu.dataset.ad = ad;
    if (tur !== "tek" && sadeSatir.detay) {
      kutu.dataset.yollar = sadeSatir.detay;
    }
    govde.append(kutu);
  }
  const baslik = grup.querySelector(".is-bas-metin");
  const sayi = grup.querySelector(".is-sayi");
  const sonOzet = govde.lastElementChild?.querySelector(".is-ozet")?.textContent ?? sadeSatir.ozet;
  if (baslik) {
    baslik.textContent = sonOzet;
  }
  if (sayi) {
    sayi.textContent = String(govde.childElementCount);
  }
}

function dosyaKayitlari(veri: unknown): DosyaFarki[] {
  if (!Array.isArray(veri)) {
    return [];
  }
  const liste: DosyaFarki[] = [];
  for (const oge of veri) {
    if (!oge || typeof oge !== "object") {
      continue;
    }
    const kayit = oge as { yol?: unknown; eklenen?: unknown; silinen?: unknown; satirlar?: unknown };
    if (typeof kayit.yol !== "string" || !kayit.yol.trim()) {
      continue;
    }
    liste.push({
      yol: kayit.yol,
      eklenen: typeof kayit.eklenen === "number" ? kayit.eklenen : 0,
      silinen: typeof kayit.silinen === "number" ? kayit.silinen : 0,
      sayili: true,
      satirlar: typeof kayit.satirlar === "string" ? aralikCoz(kayit.satirlar) : [],
    });
  }
  return liste;
}

function dosyaListesiniCiz(liste: HTMLElement, dosyalar: DosyaFarki[]) {
  if (dosyalar.length === 0) {
    return;
  }
  const eski = liste.querySelector<HTMLElement>(".dosya-grup.canli");
  const acik = eski?.dataset.kullanici === "1" ? eski.querySelector(".dosya-liste")?.hasAttribute("hidden") === false : undefined;
  const grup = dosyaGrubu(dosyalar, acik);
  grup.classList.add("canli");
  if (eski) {
    eski.replaceWith(grup);
  } else {
    liste.append(grup);
  }
}

function dusunceSatiri(metin: string): HTMLElement {
  const kutu = document.createElement("div");
  kutu.className = "dusunce";
  const bas = document.createElement("button");
  bas.type = "button";
  bas.className = "dusunce-bas";
  bas.textContent = "Thought";
  const govde = document.createElement("p");
  govde.className = "dusunce-metin";
  govde.hidden = true;
  govde.textContent = metin;
  if (metin.trim()) {
    bas.addEventListener("click", () => {
      govde.hidden = !govde.hidden;
      bas.classList.toggle("acik", !govde.hidden);
    });
  }
  kutu.append(bas, govde);
  return kutu;
}

// Çalışanın kullanıcıya yazdığı açıklama; metni detay alanında gelir.
const ANLATIM = "Anlatım";

function anlatimSatiri(ad: string, metin: string): HTMLElement {
  const kutu = document.createElement("div");
  kutu.className = "anlatim";
  const kim = document.createElement("span");
  kim.className = "anlatim-kim";
  kim.textContent = ad;
  const govde = document.createElement("div");
  govde.className = "anlatim-metin";
  markdownEkle(govde, metin);
  kutu.append(kim, govde);
  return kutu;
}

function isGrubu(satirlar: KonusmaSatiri[], acik: boolean): HTMLElement {
  const grup = document.createElement("div");
  grup.className = "is-grup";
  const bas = document.createElement("button");
  bas.type = "button";
  bas.className = "is-bas";
  const yazi = document.createElement("span");
  yazi.className = "is-bas-metin";
  yazi.textContent = "Ekip çalışıyor";
  const sayi = document.createElement("span");
  sayi.className = "is-sayi";
  sayi.textContent = "0";
  bas.append(yazi, sayi);
  const govde = document.createElement("div");
  govde.className = "is-liste";
  govde.hidden = !acik;
  bas.setAttribute("aria-expanded", acik ? "true" : "false");
  grup.append(bas, govde);
  for (const satir of satirlar) {
    asamayiEkle(grup, satir);
  }
  bas.addEventListener("click", () => {
    govde.hidden = !govde.hidden;
    bas.setAttribute("aria-expanded", govde.hidden ? "false" : "true");
    grup.dataset.kullanici = "1";
  });
  return grup;
}

function balon(
  proje: string,
  satir: KonusmaSatiri,
  baglam: {
    soruAktif: boolean;
    planAktif: boolean;
    mesgul: boolean;
    soruGonder: (metin: string, cevaplar: string) => void;
    planUygula: () => void;
    raporAktif: boolean;
    onayla: (yollar: string[]) => void;
    devamEt: (metin: string) => void;
  },
): HTMLElement {
  if (satir.tur === "mod") {
    const gecis = document.createElement("p");
    gecis.className = "mod-gecis";
    gecis.textContent = satir.metin || "Plan moduna geçildi";
    return gecis;
  }
  const kutu = document.createElement("div");
  kutu.className = satir.kim === "sen" ? "balon sen" : satir.kim === "sistem" ? "balon bekliyor" : "balon calisan";
  if (satir.gorseller.length > 0) {
    const serit = document.createElement("div");
    serit.className = "balon-gorseller";
    for (const ad of satir.gorseller) {
      const resim = document.createElement("img");
      resim.src = gorselAdresi(proje, ad);
      resim.alt = "";
      serit.append(resim);
    }
    kutu.append(serit);
  }
  if (satir.metin) {
    if (satir.kim === "calisan") {
      kutu.append(calisanGovdesi(satir.metin, baglam.raporAktif && !baglam.mesgul, baglam.onayla, baglam.devamEt));
    } else {
      const p = document.createElement("p");
      p.textContent = satir.metin;
      kutu.append(p);
    }
  }
  if (satir.tur === "soru" && satir.sorular) {
    kutu.append(soruFormu(satir.sorular, satir.cevaplar, baglam.soruAktif && !baglam.mesgul, baglam.soruGonder));
  }
  if (satir.tur === "plan" && satir.plan) {
    kutu.append(
      planKarti(satir.plan, satir.durum === "onaylandi", baglam.planAktif && !baglam.mesgul, baglam.planUygula),
    );
  }
  return kutu;
}

function projeBasligi(proje: ProjeKaydi): string {
  if (proje.tur !== "ssh") {
    return proje.klasor;
  }
  const port = proje.port === 22 ? "" : `:${proje.port}`;
  const uzak = proje.uzak ? ` ${proje.uzak}` : "";
  return `${proje.ssh}${port}${uzak}`;
}

function yerlesimiBildir(solAcik: boolean, sohbetAcik: boolean) {
  document.body.classList.toggle("sol-kapali", !solAcik);
  document.body.classList.toggle("sag-acik", sohbetAcik);
  requestAnimationFrame(() => window.dispatchEvent(new Event("yerlesim")));
}

export function kartiKur(kadro: KisiKaydi[], hareket: OfisHareket) {
  const mudur = kadro.find((kisi) => kisi.id === "genel-mudur");
  const sol = document.querySelector<HTMLElement>("#sol");
  const solAc = document.querySelector<HTMLButtonElement>("#sol-ac");
  const sohbetAc = document.querySelector<HTMLButtonElement>("#sohbet-ac");
  const workspace = document.querySelector<HTMLElement>("#workspace");
  const workspaceAc = document.querySelector<HTMLButtonElement>("#workspace-ac");
  const workspaceMenu = document.querySelector<HTMLElement>("#workspace-menu");
  const yeniForm = document.querySelector<HTMLFormElement>("#yeni-form");
  const yeniAd = document.querySelector<HTMLInputElement>("#yeni-ad");
  const yeniKonum = document.querySelector<HTMLButtonElement>("#yeni-konum");
  const yeniUst = document.querySelector<HTMLElement>("#yeni-ust");
  const sshForm = document.querySelector<HTMLFormElement>("#ssh-form");
  const sshKullanici = document.querySelector<HTMLInputElement>("#ssh-kullanici");
  const sshAdres = document.querySelector<HTMLInputElement>("#ssh-adres");
  const sshPort = document.querySelector<HTMLInputElement>("#ssh-port");
  const sshUzak = document.querySelector<HTMLInputElement>("#ssh-uzak");
  const projeListe = document.querySelector<HTMLElement>("#proje-liste");
  const solDurum = document.querySelector<HTMLElement>("#sol-durum");
  const kok = document.querySelector<HTMLElement>("#kart");
  const ad = document.querySelector<HTMLElement>("#kart-ad");
  const rol = document.querySelector<HTMLElement>("#kart-rol");
  const liste = document.querySelector<HTMLElement>("#konusma-liste");
  const form = document.querySelector<HTMLFormElement>("#konusma-form");
  const yazi = document.querySelector<HTMLTextAreaElement>("#konusma-yazi");
  const gonder = document.querySelector<HTMLButtonElement>("#konusma-gonder");
  const gorselOnizleme = document.querySelector<HTMLElement>("#gorsel-onizleme");
  const gorselDugme = document.querySelector<HTMLButtonElement>("#gorsel-ekle");
  const modAc = document.querySelector<HTMLButtonElement>("#mod-ac");
  const modMenu = document.querySelector<HTMLElement>("#mod-menu");
  const modelAc = document.querySelector<HTMLButtonElement>("#model-ac");
  const modelMenu = document.querySelector<HTMLElement>("#model-menu");
  const kisiPencere = document.querySelector<HTMLElement>("#kisi-pencere");
  const kisiAd = document.querySelector<HTMLElement>("#kisi-ad");
  const kisiRol = document.querySelector<HTMLElement>("#kisi-rol");
  const kisiListe = document.querySelector<HTMLElement>("#kisi-liste");
  const kisiKapat = document.querySelector<HTMLButtonElement>("#kisi-kapat");
  const yaziciDurum = document.querySelector<HTMLElement>("#yazici-durum");
  const kapat = document.querySelector<HTMLButtonElement>("#kart-kapat");
  const repoAd = document.querySelector<HTMLElement>("#repo-ad");
  const kisiPortre = document.querySelector<HTMLImageElement>("#kisi-portre");
  const kisiEkip = document.querySelector<HTMLElement>("#kisi-ekip");
  const kisiYaz = document.querySelector<HTMLButtonElement>("#kisi-yaz");
  const urunDugme = document.querySelector<HTMLButtonElement>("#urun-goster");
  if (
    !mudur ||
    !sol ||
    !solAc ||
    !sohbetAc ||
    !workspace ||
    !workspaceAc ||
    !workspaceMenu ||
    !yeniForm ||
    !yeniAd ||
    !yeniKonum ||
    !yeniUst ||
    !sshForm ||
    !sshKullanici ||
    !sshAdres ||
    !sshPort ||
    !sshUzak ||
    !projeListe ||
    !solDurum ||
    !kok ||
    !ad ||
    !rol ||
    !liste ||
    !form ||
    !yazi ||
    !gonder ||
    !gorselOnizleme ||
    !gorselDugme ||
    !modAc ||
    !modMenu ||
    !modelAc ||
    !modelMenu ||
    !kisiPencere ||
    !kisiAd ||
    !kisiRol ||
    !kisiListe ||
    !kisiKapat ||
    !yaziciDurum ||
    !kapat ||
    !repoAd ||
    !kisiPortre ||
    !kisiEkip ||
    !kisiYaz ||
    !urunDugme
  ) {
    throw new Error("Arayüz öğeleri bulunamadı");
  }

  let solAcik = false;
  let sohbetAcik = true;
  let yeniKonumYol = "";
  let istek = 0;
  let mod: SohbetModu = "agent";
  let elle = false;
  let ekler: string[] = [];
  let seciliId = "";
  const editor = editoruKur();
  const bekleyen = new Set<string>();
  const kimlik = mudur.id;

  const moduYaz = () => {
    modAc.textContent = mod === "plan" ? "Plan" : "Agent";
    modAc.classList.toggle("plan", mod === "plan");
    yazi.placeholder = seciliId ? (mod === "plan" ? "Plan iste…" : "Müdüre yaz…") : "Bir repository aç";
    for (const dugme of modMenu.querySelectorAll("button")) {
      dugme.classList.toggle("secili", dugme.dataset.mod === mod);
    }
  };
  const cipCiz = () => {
    gorselOnizleme.replaceChildren();
    for (const ad of ekler) {
      const cip = document.createElement("div");
      cip.className = "gorsel-cip";
      const resim = document.createElement("img");
      resim.src = gorselAdresi(seciliId, ad);
      resim.alt = "";
      const sil = document.createElement("button");
      sil.type = "button";
      sil.textContent = "×";
      sil.title = "Görseli çıkar";
      sil.addEventListener("click", () => {
        ekler = ekler.filter((kayit) => kayit !== ad);
        cipCiz();
        gorselSil(seciliId, ad).catch(() => undefined);
      });
      cip.append(resim, sil);
      gorselOnizleme.append(cip);
    }
  };
  const gorselAl = (yollar: string[]) => {
    if (!seciliId) {
      yaziciDurum.textContent = "Önce bir repository aç.";
      return;
    }
    const kalan = 4 - ekler.length;
    if (kalan <= 0) {
      yaziciDurum.textContent = "En fazla 4 görsel eklenebilir.";
      return;
    }
    const secilen = yollar.slice(0, kalan);
    if (secilen.length === 0) {
      return;
    }
    yaziciDurum.textContent = "";
    gorselEkle(seciliId, secilen)
      .then((adlar) => {
        ekler.push(...adlar);
        cipCiz();
        if (yollar.length > kalan) {
          yaziciDurum.textContent = "En fazla 4 görsel eklenebilir.";
        }
      })
      .catch((hata: unknown) => {
        yaziciDurum.textContent = hata instanceof Error ? hata.message : "Görsel eklenemedi.";
      });
  };

  const durumYaz = (metin: string) => {
    solDurum.textContent = metin;
  };
  const yerles = () => {
    solAc.classList.toggle("acik", solAcik);
    solAc.setAttribute("aria-pressed", String(solAcik));
    sohbetAc.classList.toggle("acik", sohbetAcik);
    sohbetAc.setAttribute("aria-pressed", String(sohbetAcik));
    yerlesimiBildir(solAcik, sohbetAcik);
  };

  const gonderDurumu = () => {
    const mesgul = Boolean(seciliId) && bekleyen.has(seciliId);
    gonder.classList.toggle("durdur", mesgul);
    gonder.title = mesgul ? "Durdur" : "Gönder";
    gonder.disabled = !seciliId;
  };

  const isiDurdur = () => {
    if (!seciliId || !bekleyen.has(seciliId)) {
      return;
    }
    sohbetDurdur(seciliId).catch(() => undefined);
  };

  const sohbetiBagla = (kayit: ProjeListesi) => {
    const onceki = seciliId;
    const proje = kayit.projeler.find((kayitProje) => kayitProje.id === kayit.secili);
    if (onceki && onceki !== kayit.secili) {
      for (const ad of ekler) {
        gorselSil(onceki, ad).catch(() => undefined);
      }
      ekler = [];
      cipCiz();
    }
    if (onceki !== (proje?.id ?? "")) {
      elle = false;
    }
    seciliId = proje?.id ?? "";
    editor.bagla(proje ?? null);
    if (proje && onceki !== seciliId) {
      sohbetAcik = true;
      yerles();
    } else if (!proje && !solAcik) {
      solAcik = true;
      yerles();
    }
    rol.textContent = proje ? `Genel Müdür · ${proje.ad}` : "Repository seçilmedi";
    repoAd.textContent = proje ? proje.ad : "Repository seç";
    repoAd.title = proje ? projeBasligi(proje) : "";
    yazi.disabled = !proje;
    gonderDurumu();
    moduYaz();
    if (onceki !== seciliId) {
      dibeYapis = true;
    }
    konusmayiYukle(++istek);
  };

  const projeleriCiz = (kayit: ProjeListesi) => {
    projeListe.replaceChildren();
    if (kayit.projeler.length === 0) {
      const bos = document.createElement("li");
      bos.className = "bos";
      bos.textContent = "Henüz repository yok";
      projeListe.append(bos);
      sohbetiBagla(kayit);
      return;
    }
    for (const proje of kayit.projeler) {
      const satir = document.createElement("li");
      const dugme = document.createElement("button");
      dugme.type = "button";
      dugme.textContent = proje.ad;
      dugme.title = projeBasligi(proje);
      dugme.classList.toggle("secili", proje.id === kayit.secili);
      dugme.addEventListener("click", () => {
        if (proje.id !== seciliId && !editor.ayrilabilir()) {
          return;
        }
        projeSec(proje.id)
          .then((liste) => {
            sohbetAcik = true;
            solAcik = false;
            yerles();
            projeleriCiz(liste);
            yazi.focus();
          })
          .catch((hata: unknown) => durumYaz(hata instanceof Error ? hata.message : "Seçilemedi"));
      });
      satir.append(dugme);
      if (proje.tur !== "ofis") {
        const sil = document.createElement("button");
        sil.type = "button";
        sil.className = "sil";
        sil.textContent = "×";
        sil.title = "Listeden çıkar";
        sil.addEventListener("click", () => {
          if (proje.id === seciliId && !editor.ayrilabilir()) {
            return;
          }
          projeKaldir(proje.id)
            .then(projeleriCiz)
            .catch((hata: unknown) => durumYaz(hata instanceof Error ? hata.message : "Çıkarılamadı"));
        });
        satir.append(sil);
      }
      projeListe.append(satir);
    }
    sohbetiBagla(kayit);
  };

  let dibeYapis = true;
  liste.addEventListener("scroll", () => {
    dibeYapis = liste.scrollHeight - liste.scrollTop - liste.clientHeight < 48;
  });
  const asagiKaydir = () => {
    if (dibeYapis) {
      liste.scrollTop = liste.scrollHeight;
    }
  };

  const ayakta = new Set<string>();
  const masayaYuru = (kisi: string) => {
    if (ayakta.has(kisi)) {
      return;
    }
    ayakta.add(kisi);
    hareket.iseBasla(kisi);
  };
  const masadanDon = () => {
    for (const kisi of ayakta) {
      hareket.isiBitir(kisi);
    }
    ayakta.clear();
  };
  const akisDurumu = (metin: string) => {
    let satir = liste.querySelector<HTMLElement>(".durum-satir");
    if (!satir) {
      satir = document.createElement("p");
      satir.className = "durum-satir";
      const yazi = document.createElement("span");
      yazi.className = "durum-yazi";
      satir.append(yazi);
    }
    const yazi = satir.querySelector(".durum-yazi");
    if (yazi) {
      yazi.textContent = metin;
    }
    liste.append(satir);
    asagiKaydir();
  };
  if (masaustuMu()) {
    void listen<{ proje: string; kimlik: string; metin: string; detay?: string; bitti: boolean; dosyalar?: unknown; tur?: string }>("is-akisi", (olay) => {
      const { proje, kimlik: kisi, metin, bitti } = olay.payload;
      if (!kisi || proje !== seciliId) {
        return;
      }
      if (bitti) {
        if (ayakta.delete(kisi)) {
          hareket.isiBitir(kisi);
        }
        return;
      }
      if (!bekleyen.has(proje)) {
        return;
      }
      const tur = olay.payload.tur ?? "";
      if (tur === "plan" || tur === "dusun" || metin === "Planning next moves" || metin === "Thinking") {
        const dusun = tur === "dusun" || metin === "Thinking";
        akisDurumu(dusun ? "Thinking" : "Planning next moves");
        hareket.durum(kisi, { hal: "dusunuyor", metin: dusun ? "Düşünüyor" : "Sıradaki adımı planlıyor" });
        return;
      }
      if (raporSatiri(metin)) {
        return;
      }
      const detay = typeof olay.payload.detay === "string" ? olay.payload.detay : "";
      if (tur === "dusunce" || metin === "Thought") {
        hareket.durum(kisi, { hal: "dusunuyor", metin: "Düşünüyor" });
        const satir = dusunceSatiri(detay);
        const durum = liste.querySelector(".durum-satir");
        if (durum) {
          durum.before(satir);
        } else {
          liste.append(satir);
        }
        akisDurumu("Planning next moves");
        return;
      }
      const calisan = kadro.find((aday) => aday.id === kisi);
      if (tur === "anlatim" || metin === ANLATIM) {
        if (!detay.trim()) {
          return;
        }
        masayaYuru(kisi);
        hareket.durum(kisi, { hal: "calisiyor", metin: durumKisalt(calisan?.ad ?? "", detay.split("\n")[0] ?? "", 48) });
        // Açıklamadan sonraki adımlar yeni bir grupta toplansın, sıra okunur kalsın.
        liste.querySelector(".is-grup.canli")?.classList.remove("canli");
        const satir = anlatimSatiri(calisan?.ad ?? kisi, detay);
        const durum = liste.querySelector(".durum-satir");
        if (durum) {
          durum.before(satir);
        } else {
          liste.append(satir);
        }
        akisDurumu("Planning next moves");
        return;
      }
      masayaYuru(kisi);
      const ozet = sade({ kim: "sistem", metin, gorseller: [], tur: "ileti", detay, kimlik: kisi });
      const dosyaAdi = /[\w.-]+\.[\w]+$/.exec(ozet.detay)?.[0];
      const kisaOzet = durumKisalt(calisan?.ad ?? "", ozet.ozet, 48);
      hareket.durum(kisi, { hal: "calisiyor", metin: dosyaAdi ? `${kisaOzet} · ${dosyaAdi}` : kisaOzet });
      let grup = liste.querySelector<HTMLElement>(".is-grup.canli");
      if (!grup) {
        grup = isGrubu([], true);
        grup.classList.add("canli");
        const durum = liste.querySelector(".durum-satir");
        if (durum) {
          durum.before(grup);
        } else {
          liste.append(grup);
        }
      }
      asamayiEkle(grup, { kim: "sistem", metin, gorseller: [], tur: "ileti", detay, kimlik: kisi });
      if (!grup.dataset.kullanici) {
        const listeGovde = grup.querySelector<HTMLElement>(".is-liste");
        if (listeGovde) {
          listeGovde.hidden = false;
        }
        grup.querySelector(".is-bas")?.setAttribute("aria-expanded", "true");
      }
      dosyaListesiniCiz(liste, dosyaKayitlari(olay.payload.dosyalar));
      akisDurumu("Planning next moves");
    });
  }

  const gonderMetin = (
    metin: string,
    gorseller: string[],
    ek: { soruCevaplari?: string | null; planOnay?: boolean; mod?: SohbetModu },
  ) => {
    const gonderilen = seciliId;
    if ((!metin && gorseller.length === 0) || !gonderilen || bekleyen.has(gonderilen)) {
      return;
    }
    if (ek.mod) {
      mod = ek.mod;
      elle = ek.mod === "agent";
      moduYaz();
    }
    const gonderilenMod = ek.planOnay ? "agent" : mod;
    yazi.value = "";
    ekler = [];
    cipCiz();
    yaziciDurum.textContent = "";
    bekleyen.add(gonderilen);
    gonderDurumu();
    masayaYuru(kimlik);
    hareket.durum(kimlik, { hal: "dusunuyor", metin: "Mesajını okuyor" });
    const sen = balon(
      gonderilen,
      { kim: "sen", metin, gorseller },
      {
        soruAktif: false,
        planAktif: false,
        mesgul: true,
        raporAktif: false,
        soruGonder: () => undefined,
        planUygula: () => undefined,
        onayla: () => undefined,
        devamEt: () => undefined,
      },
    );
    sen.dataset.bekleyen = "1";
    dibeYapis = true;
    liste.querySelector(".durum-satir")?.remove();
    liste.append(sen);
    akisDurumu("Planning next moves");
    sohbetGonder(gonderilen, metin, gonderilenMod, gorseller, ek.soruCevaplari, ek.planOnay)
      .then((cevap) => {
        bekleyen.delete(gonderilen);
        if (seciliId !== gonderilen) {
          return;
        }
        gonderDurumu();
        konusmayiYukle(istek, true);
        // Ekip dosya değiştirdiyse ürünün son hali önizleme penceresinde açılır.
        if (/^# Değişen dosyalar\s*$/m.test(cevap)) {
          urunGoster(gonderilen, false).catch(() => undefined);
        }
      })
      .catch((hata: unknown) => {
        bekleyen.delete(gonderilen);
        if (seciliId !== gonderilen) {
          return;
        }
        gonderDurumu();
        liste.querySelector("[data-bekleyen]")?.remove();
        liste.querySelector(".durum-satir")?.remove();
        liste.querySelectorAll(".balon.bekliyor").forEach((dugum) => dugum.remove());
        if (!ek.soruCevaplari && !ek.planOnay) {
          yazi.value = metin;
          ekler = gorseller;
          cipCiz();
        }
        const acikSoru = liste.querySelector<HTMLFormElement>(".soru-karti.canli-kilit");
        if (acikSoru) {
          acikSoru.classList.remove("canli-kilit");
          soruFormunuAc(acikSoru);
        }
        liste.querySelectorAll<HTMLElement>(".calisan-govde.kilitli, .rapor-kart.kilitli").forEach((kart) => {
          kart.classList.remove("kilitli");
          kart.querySelectorAll("button").forEach((dugme) => {
            dugme.disabled = false;
          });
        });
        const satir = document.createElement("p");
        satir.className = "balon hata";
        satir.textContent = hataMetni(hata, "Mesaj gönderilemedi.");
        liste.append(satir);
      })
      .finally(() => {
        masadanDon();
      });
  };

  const ciz = (satirlar: KonusmaSatiri[], akan = false) => {
    if (satirlar.length === 0 && !bekleyen.has(seciliId)) {
      const bos = document.createElement("p");
      bos.className = "balon bekliyor";
      bos.textContent = seciliId ? "Bu repoda henüz mesaj yok." : "Bir repository aç.";
      liste.replaceChildren(bos);
      return;
    }
    let soruSira = -1;
    let planSira = -1;
    satirlar.forEach((satir, sira) => {
      if (satir.tur === "soru" && !satir.cevaplar) {
        soruSira = sira;
      }
      if (satir.tur === "plan" && satir.durum !== "onaylandi") {
        planSira = sira;
      }
    });
    if (planSira > soruSira) {
      soruSira = -1;
    }
    if (soruSira > planSira) {
      planSira = -1;
    }
    const mesgul = bekleyen.has(seciliId);
    let raporSira = -1;
    for (let sira = satirlar.length - 1; sira >= 0; sira -= 1) {
      const satir = satirlar[sira];
      if (satir.kim === "sen") {
        break;
      }
      if (satir.kim === "calisan" && !satir.tur) {
        raporSira = sira;
        break;
      }
    }
    const onayla = (yollar: string[]) => {
      const dosya = yollar.length > 0 ? `${yollar.map((yol) => `\`${yol}\``).join(", ")} yazımına izin veriyorum. ` : "";
      gonderMetin(`${dosya}Sıradaki adıma da onay veriyorum. Bir daha onay isteme.`, [], { mod: "agent" });
    };
    const devamEt = (metin: string) => gonderMetin(metin, [], { mod: "agent" });
    const parcalar: HTMLElement[] = [];
    let sira = 0;
    while (sira < satirlar.length) {
      if (satirlar[sira].tur === "ileti") {
        const grup: KonusmaSatiri[] = [];
        while (sira < satirlar.length && satirlar[sira].tur === "ileti") {
          const satir = satirlar[sira];
          sira += 1;
          if (raporSatiri(satir.metin)) {
            continue;
          }
          if (satir.metin === "Thought") {
            if (grup.length > 0) {
              parcalar.push(isGrubu(grup.splice(0), false));
            }
            parcalar.push(dusunceSatiri(satir.detay ?? ""));
            continue;
          }
          if (satir.metin === ANLATIM) {
            if (grup.length > 0) {
              parcalar.push(isGrubu(grup.splice(0), false));
            }
            if (satir.detay?.trim()) {
              const ad = kadro.find((aday) => aday.id === satir.kimlik)?.ad ?? satir.kimlik ?? "";
              parcalar.push(anlatimSatiri(ad, satir.detay));
            }
            continue;
          }
          grup.push(satir);
        }
        if (grup.length > 0) {
          parcalar.push(isGrubu(grup, false));
        }
        continue;
      }
      parcalar.push(
        balon(seciliId, satirlar[sira], {
          soruAktif: sira === soruSira,
          planAktif: sira === planSira,
          mesgul,
          raporAktif: sira === raporSira,
          soruGonder: (metin, cevaplar) => gonderMetin(metin, [], { soruCevaplari: cevaplar, mod: "plan" }),
          planUygula: () => gonderMetin("Planı uygula.", [], { planOnay: true, mod: "agent" }),
          onayla,
          devamEt,
        }),
      );
      sira += 1;
    }
    const oncekiKonum = liste.scrollTop;
    const dipteydi = dibeYapis;
    liste.replaceChildren(...parcalar);
    if (akan) {
      const govdeler = liste.querySelectorAll<HTMLElement>(".balon.calisan .calisan-govde");
      const govde = govdeler[govdeler.length - 1];
      if (govde) {
        yavasYaz(govde, asagiKaydir);
      }
    }
    if (mesgul) {
      akisDurumu("Planning next moves");
    }
    if (dipteydi) {
      liste.scrollTop = liste.scrollHeight;
    } else {
      liste.scrollTop = oncekiKonum;
    }
  };

  const konusmayiYukle = (bu: number, akan = false) => {
    const proje = seciliId;
    if (!proje) {
      ciz([]);
      return;
    }
    konusmayiOku(proje)
      .then((satirlar) => {
        if (bu !== istek) {
          return;
        }
        if (sonGruptaMod(satirlar)) {
          elle = false;
        }
        if (!elle) {
          const karar = acikMod(satirlar);
          if (karar) {
            mod = karar;
            moduYaz();
          }
        }
        ciz(satirlar, akan);
      })
      .catch(() => {
        if (bu !== istek) {
          return;
        }
        const hata = document.createElement("p");
        hata.className = "balon hata";
        hata.textContent = "Konuşma okunamadı.";
        liste.replaceChildren(hata);
      });
  };

  ad.textContent = mudur.ad;
  rol.textContent = mudur.rol;

  solAc.addEventListener("click", () => {
    solAcik = !solAcik;
    yerles();
  });
  sohbetAc.addEventListener("click", () => {
    sohbetAcik = !sohbetAcik;
    yerles();
    if (sohbetAcik) {
      yazi.focus();
    }
  });
  kapat.addEventListener("click", () => {
    sohbetAcik = false;
    yerles();
  });
  const formlariKapat = () => {
    workspaceMenu.hidden = true;
    yeniForm.hidden = true;
    sshForm.hidden = true;
  };
  const masaustuYok = () => {
    durumYaz("Bu işlem masaüstü pencerede çalışır.");
  };

  document.addEventListener("keydown", (olay) => {
    if (olay.key !== "Escape") {
      return;
    }
    if (!modMenu.hidden) {
      modMenu.hidden = true;
      modAc.setAttribute("aria-expanded", "false");
      return;
    }
    if (!modelMenu.hidden) {
      modelMenu.hidden = true;
      modelAc.setAttribute("aria-expanded", "false");
      return;
    }
    if (!kisiPencere.hidden) {
      kisiPencere.hidden = true;
      return;
    }
    if (!workspaceMenu.hidden || !yeniForm.hidden || !sshForm.hidden) {
      formlariKapat();
      return;
    }
    if (solAcik && seciliId) {
      solAcik = false;
      yerles();
      return;
    }
    if (!document.querySelector<HTMLElement>("#editor")?.hidden) {
      return;
    }
    if (sohbetAcik) {
      sohbetAcik = false;
      yerles();
    }
  });
  document.addEventListener("click", (olay) => {
    if (!workspace.contains(olay.target as Node)) {
      workspaceMenu.hidden = true;
    }
    if (!modAc.parentElement?.contains(olay.target as Node)) {
      modMenu.hidden = true;
      modAc.setAttribute("aria-expanded", "false");
    }
    if (!modelAc.parentElement?.contains(olay.target as Node)) {
      modelMenu.hidden = true;
      modelAc.setAttribute("aria-expanded", "false");
    }
  });
  modAc.addEventListener("click", (olay) => {
    olay.stopPropagation();
    modMenu.hidden = !modMenu.hidden;
    modAc.setAttribute("aria-expanded", String(!modMenu.hidden));
  });
  modMenu.addEventListener("click", (olay) => {
    olay.stopPropagation();
    const hedef = (olay.target as HTMLElement).closest("button");
    const secim = hedef?.dataset.mod;
    if (secim === "agent" || secim === "plan") {
      mod = secim;
      elle = true;
      moduYaz();
    }
    modMenu.hidden = true;
    modAc.setAttribute("aria-expanded", "false");
  });
  gorselDugme.addEventListener("click", () => {
    if (!masaustuMu()) {
      yaziciDurum.textContent = "Görsel ekleme masaüstü pencerede çalışır.";
      return;
    }
    gorselSec()
      .then((yollar) => gorselAl(yollar))
      .catch((hata: unknown) => {
        yaziciDurum.textContent = hata instanceof Error ? hata.message : "Görsel seçilemedi.";
      });
  });
  form.addEventListener("dragover", (olay) => {
    olay.preventDefault();
  });
  form.addEventListener("drop", (olay) => {
    olay.preventDefault();
    const yollar: string[] = [];
    for (const dosya of Array.from(olay.dataTransfer?.files ?? [])) {
      const yol = (dosya as File & { path?: string }).path;
      if (yol) {
        yollar.push(yol);
      }
    }
    if (yollar.length === 0) {
      yaziciDurum.textContent = "Görseli bu pencerede resim düğmesiyle ekle.";
      return;
    }
    gorselAl(yollar);
  });
  workspaceAc.addEventListener("click", (olay) => {
    olay.stopPropagation();
    const acik = workspaceMenu.hidden;
    formlariKapat();
    workspaceMenu.hidden = !acik;
  });
  workspaceMenu.addEventListener("click", (olay) => {
    olay.stopPropagation();
    const hedef = (olay.target as HTMLElement).closest("button");
    const secim = hedef?.dataset.is;
    workspaceMenu.hidden = true;
    if (secim === "yeni") {
      sshForm.hidden = true;
      yeniForm.hidden = false;
      yeniAd.focus();
      return;
    }
    if (secim === "ssh") {
      yeniForm.hidden = true;
      sshForm.hidden = false;
      sshKullanici.focus();
      return;
    }
    if (secim !== "ac") {
      return;
    }
    if (!masaustuMu()) {
      masaustuYok();
      return;
    }
    klasorSec("Klasör aç")
      .then((yol) => {
        if (!yol) {
          return;
        }
        if (!editor.ayrilabilir()) {
          return;
        }
        durumYaz("Ekleniyor…");
        return projeEkle(yol).then((liste) => {
          projeleriCiz(liste);
          durumYaz("");
        });
      })
      .catch((hata: unknown) => durumYaz(hata instanceof Error ? hata.message : "Klasör açılamadı"));
  });
  yeniKonum.addEventListener("click", () => {
    if (!masaustuMu()) {
      masaustuYok();
      return;
    }
    klasorSec("Konum seç")
      .then((yol) => {
        if (!yol) {
          return;
        }
        yeniKonumYol = yol;
        yeniUst.textContent = yol;
        yeniUst.title = yol;
      })
      .catch((hata: unknown) => durumYaz(hata instanceof Error ? hata.message : "Konum seçilemedi"));
  });
  yeniForm.addEventListener("submit", (olay) => {
    olay.preventDefault();
    if (!masaustuMu()) {
      masaustuYok();
      return;
    }
    const ad = yeniAd.value.trim();
    if (!ad || !yeniKonumYol) {
      durumYaz("Klasör adı ve konum gerekli.");
      return;
    }
    if (!editor.ayrilabilir()) {
      return;
    }
    durumYaz("Klasör oluşturuluyor…");
    klasorOlustur(yeniKonumYol, ad)
      .then((liste) => {
        yeniAd.value = "";
        yeniKonumYol = "";
        yeniUst.textContent = "";
        yeniForm.hidden = true;
        projeleriCiz(liste);
        durumYaz("");
      })
      .catch((hata: unknown) => durumYaz(hata instanceof Error ? hata.message : "Klasör oluşturulamadı"));
  });
  sshForm.addEventListener("submit", (olay) => {
    olay.preventDefault();
    if (!masaustuMu()) {
      masaustuYok();
      return;
    }
    const port = Number(sshPort.value.trim() || "22");
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      durumYaz("Port geçersiz.");
      return;
    }
    if (!editor.ayrilabilir()) {
      return;
    }
    durumYaz("Bağlanılıyor…");
    sshBaglan(sshKullanici.value.trim(), sshAdres.value.trim(), sshUzak.value.trim(), port)
      .then((liste) => {
        sshForm.hidden = true;
        projeleriCiz(liste);
        durumYaz("");
      })
      .catch((hata: unknown) => durumYaz(hata instanceof Error ? hata.message : "Bağlanılamadı"));
  });

  yazi.addEventListener("keydown", (olay) => {
    if (olay.key === "Enter" && !olay.shiftKey) {
      olay.preventDefault();
      if (!gonder.disabled || gonder.classList.contains("durdur")) {
        form.requestSubmit();
      }
    }
  });
  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    if (bekleyen.has(seciliId)) {
      isiDurdur();
      return;
    }
    gonderMetin(yazi.value.trim(), ekler.slice(), {});
  });

  if (!masaustuMu()) {
    durumYaz("Repository listesi masaüstü pencerede kaydedilir.");
    projeleriCiz({ secili: "", projeler: [] });
  } else {
    projeleriOku()
      .then(projeleriCiz)
      .catch((hata: unknown) => durumYaz(hata instanceof Error ? hata.message : "Liste okunamadı"));
  }

  moduYaz();
  yerles();

  const kisiPenceresiniAc = (kisi: KisiKaydi) => {
    kisiAd.textContent = kisi.ad;
    kisiRol.textContent = kisi.rol;
    kisiEkip.textContent = EKIP_AD[kisi.ekip] ?? kisi.ekip;
    kisiEkip.dataset.ekip = kisi.ekip;
    kisiPortre.src = portreUret(kisi);
    kisiYaz.textContent = kisi.id === kimlik ? "Sohbeti aç" : "Müdüre sor";
    kisiPencere.dataset.kimlik = kisi.id;
    kisiPencere.hidden = false;
    kisiListe.replaceChildren();
    const bekle = document.createElement("p");
    bekle.className = "kisi-bos";
    bekle.textContent = "İşler okunuyor…";
    kisiListe.append(bekle);
    const proje = seciliId;
    const doldur = (satirlar: KonusmaSatiri[]) => {
      if (kisiPencere.hidden || kisiAd.textContent !== kisi.ad) {
        return;
      }
      const isler = satirlar.filter(
        (satir) => satir.tur === "ileti" && (satir.kimlik === kisi.id || (!satir.kimlik && satir.metin.startsWith(kisi.ad))),
      );
      kisiListe.replaceChildren();
      if (isler.length === 0) {
        const bos = document.createElement("p");
        bos.className = "kisi-bos";
        bos.textContent = proje ? "Bu repoda henüz bir işi yok." : "Önce bir repository aç.";
        kisiListe.append(bos);
        return;
      }
      const grup = document.createElement("div");
      const govde = document.createElement("div");
      govde.className = "is-liste";
      grup.append(govde);
      for (const is of isler) {
        asamayiEkle(grup, is.metin === ANLATIM ? { ...is, metin: is.detay ?? "", detay: "" } : is);
      }
      kisiListe.append(...Array.from(govde.children));
    };
    if (!proje || !masaustuMu()) {
      doldur([]);
      return;
    }
    konusmayiOku(proje)
      .then(doldur)
      .catch(() => doldur([]));
  };
  urunDugme.addEventListener("click", () => {
    if (!masaustuMu()) {
      yaziciDurum.textContent = "Ürün önizlemesi masaüstü pencerede çalışır.";
      return;
    }
    if (!seciliId) {
      yaziciDurum.textContent = "Önce bir repository aç.";
      return;
    }
    urunDugme.classList.add("yukleniyor");
    yaziciDurum.textContent = "Ürün açılıyor…";
    urunGoster(seciliId, true)
      .then(() => {
        yaziciDurum.textContent = "";
      })
      .catch((hata: unknown) => {
        yaziciDurum.textContent = hataMetni(hata, "Ürün açılamadı.");
      })
      .finally(() => {
        urunDugme.classList.remove("yukleniyor");
      });
  });
  kisiKapat.addEventListener("click", () => {
    kisiPencere.hidden = true;
  });
  kisiYaz.addEventListener("click", () => {
    const hedef = kadro.find((aday) => aday.id === kisiPencere.dataset.kimlik);
    sohbetAcik = true;
    yerles();
    if (hedef && hedef.id !== kimlik && !yazi.value.trim()) {
      yazi.value = `${hedef.ad} (${hedef.rol}) için: `;
    }
    yazi.focus();
    yazi.setSelectionRange(yazi.value.length, yazi.value.length);
  });
  modelAc.addEventListener("click", (olay) => {
    olay.stopPropagation();
    modelMenu.hidden = !modelMenu.hidden;
    modelAc.setAttribute("aria-expanded", String(!modelMenu.hidden));
  });
  modelMenu.addEventListener("click", (olay) => {
    olay.stopPropagation();
    const hedef = (olay.target as HTMLElement).closest("button");
    const secim = hedef?.dataset.model;
    if (!secim) {
      return;
    }
    modelSec(secim)
      .then(() => modelOku())
      .then((durum) => {
        modelAc.textContent = durum.ad;
        modelMenu.querySelectorAll("button").forEach((dugme) => dugme.classList.toggle("secili", dugme.dataset.model === durum.id));
      })
      .catch((hata: unknown) => {
        yaziciDurum.textContent = hata instanceof Error ? hata.message : "Model seçilemedi.";
      });
    modelMenu.hidden = true;
    modelAc.setAttribute("aria-expanded", "false");
  });
  if (masaustuMu()) {
    modelOku()
      .then((durum) => {
        modelAc.textContent = durum.ad;
        modelMenu.replaceChildren(
          ...durum.secenekler.map((secenek) => {
            const dugme = document.createElement("button");
            dugme.type = "button";
            dugme.dataset.model = secenek.id;
            dugme.textContent = secenek.ad;
            dugme.classList.toggle("secili", secenek.id === durum.id);
            return dugme;
          }),
        );
      })
      .catch(() => undefined);
  }

  return {
    ac(tiklanan: string) {
      const kisi = kadro.find((aday) => aday.id === tiklanan);
      if (!kisi) {
        return;
      }
      if (tiklanan === kimlik) {
        sohbetAcik = true;
        yerles();
        yazi.focus();
      }
      kisiPenceresiniAc(kisi);
    },
  };
}
