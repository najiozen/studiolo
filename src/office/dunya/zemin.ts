import Phaser from "phaser";
import { DUNYA_H, DUNYA_W, DUVAR_H, DUVAR_KALINLIK, KAT_KALINLIK, YARIM_H, YARIM_W, karoMerkezi } from "../projection";
import type { DuvarSusu, Kat, Oda, ZeminTipi } from "../plan";
import { type Ctx, type Nokta2, acik, doldur, koyu, rastgele, saydam, tuvalYap, yol, yuvarlakDikdortgen } from "./ciz";

const ZEMIN_OLCEK = 1.6;
const EKSEN = Math.hypot(YARIM_W, YARIM_H);

const ZEMIN_RENK: Record<ZeminTipi, string> = {
  "parke-koyu": "#9a6440",
  parke: "#dcb58a",
  "hali-mavi": "#86a9d6",
  karo: "#efe8dc",
  vinil: "#e8e2ee",
  dama: "#f6ead3",
  "hali-turuncu": "#eaa874",
};

function kose(u: number, v: number): Nokta2 {
  return karoMerkezi(u - 0.5, v - 0.5);
}

function dortgen(u0: number, v0: number, u1: number, v1: number): Nokta2[] {
  return [kose(u0, v0), kose(u1, v0), kose(u1, v1), kose(u0, v1)];
}

function karoCiz(ctx: Ctx, tip: ZeminTipi, x: number, y: number, rnd: () => number) {
  const taban = ZEMIN_RENK[tip];
  const elmas = dortgen(x, y, x + 1, y + 1);
  ctx.save();
  yol(ctx, elmas);
  ctx.clip();
  if (tip === "parke" || tip === "parke-koyu") {
    for (let k = 0; k < 3; k += 1) {
      const v0 = y + k / 3;
      const v1 = y + (k + 1) / 3;
      const dikis = x + ((x * 0.37 + y * 0.61 + k * 0.43) % 1);
      for (const [a, b] of [
        [x, dikis],
        [dikis, x + 1],
      ]) {
        const ton = (rnd() - 0.5) * 0.12;
        const renk = ton > 0 ? acik(taban, ton) : koyu(taban, 1 + ton);
        doldur(ctx, dortgen(a, v0, b, v1), renk);
        ctx.strokeStyle = saydam(koyu(taban, 0.6), 0.35);
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      const p = kose(x + rnd(), v0 + rnd() / 3);
      ctx.strokeStyle = saydam(koyu(taban, 0.75), 0.18);
      ctx.beginPath();
      ctx.moveTo(p.x - 10, p.y - 5);
      ctx.lineTo(p.x + 10, p.y + 5);
      ctx.stroke();
    }
  } else if (tip === "karo") {
    doldur(ctx, elmas, (x + y) % 2 === 0 ? taban : koyu(taban, 0.965));
    doldur(ctx, [kose(x, y), kose(x + 1, y), kose(x, y + 1)], "rgba(255,255,255,0.12)");
    yol(ctx, elmas);
    ctx.strokeStyle = "#d2c6b4";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (tip === "dama") {
    for (let j = 0; j < 2; j += 1) {
      for (let i = 0; i < 2; i += 1) {
        const koyuMu = (i + j) % 2 === 0;
        doldur(ctx, dortgen(x + i / 2, y + j / 2, x + (i + 1) / 2, y + (j + 1) / 2), koyuMu ? "#e7b49b" : taban);
      }
    }
    yol(ctx, elmas);
    ctx.strokeStyle = "rgba(160,110,90,0.25)";
    ctx.stroke();
  } else {
    doldur(ctx, elmas, taban);
    const benek = tip === "vinil" ? 10 : 22;
    for (let i = 0; i < benek; i += 1) {
      const p = kose(x + rnd(), y + rnd());
      ctx.fillStyle = rnd() > 0.5 ? saydam(acik(taban, 0.4), 0.5) : saydam(koyu(taban, 0.8), 0.35);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 1.4 + rnd() * 1.4, 0.8 + rnd() * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (tip !== "vinil") {
      yol(ctx, elmas);
      ctx.strokeStyle = saydam(koyu(taban, 0.85), 0.18);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function haliCiz(ctx: Ctx, kat: Kat) {
  for (const hali of kat.halilar) {
    const { x, y, w, d } = hali;
    ctx.save();
    ctx.filter = `blur(${3 * ZEMIN_OLCEK}px)`;
    doldur(ctx, dortgen(x + 0.05, y + 0.08, x + w + 0.05, y + d + 0.08), "rgba(40,24,40,0.22)");
    ctx.restore();
    doldur(ctx, dortgen(x, y, x + w, y + d), hali.kenar);
    doldur(ctx, dortgen(x + 0.12, y + 0.12, x + w - 0.12, y + d - 0.12), hali.renk);
    yol(ctx, dortgen(x + 0.3, y + 0.3, x + w - 0.3, y + d - 0.3));
    ctx.strokeStyle = saydam(hali.kenar, 0.75);
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    const orta = kose(x + w / 2, y + d / 2);
    ctx.beginPath();
    ctx.ellipse(orta.x, orta.y, Math.min(w, d) * 22, Math.min(w, d) * 11, 0, 0, Math.PI * 2);
    ctx.strokeStyle = saydam(hali.kenar, 0.5);
    ctx.lineWidth = 2;
    ctx.stroke();
    const g = ctx.createLinearGradient(kose(x, y).x, kose(x, y).y, kose(x + w, y + d).x, kose(x + w, y + d).y);
    g.addColorStop(0, "rgba(255,255,255,0.14)");
    g.addColorStop(1, "rgba(0,0,0,0.08)");
    doldur(ctx, dortgen(x, y, x + w, y + d), g);
  }
}

function golgeSeridi(ctx: Ctx, a: Nokta2[], yonu: Nokta2, alfa: number) {
  const [p, q] = a;
  const g = ctx.createLinearGradient(p.x, p.y, p.x + yonu.x, p.y + yonu.y);
  g.addColorStop(0, `rgba(60,36,40,${alfa})`);
  g.addColorStop(1, "rgba(60,36,40,0)");
  doldur(ctx, [p, q, { x: q.x + yonu.x, y: q.y + yonu.y }, { x: p.x + yonu.x, y: p.y + yonu.y }], g);
}

function ortamGolgesi(ctx: Ctx, kat: Kat) {
  const W = kat.genislik;
  const H = kat.yukseklik;
  golgeSeridi(ctx, [kose(0, 0), kose(W, 0)], { x: -YARIM_W * 0.8, y: YARIM_H * 0.8 }, 0.3);
  golgeSeridi(ctx, [kose(0, 0), kose(0, H)], { x: YARIM_W * 0.8, y: YARIM_H * 0.8 }, 0.26);
  for (const bolme of kat.bolmeler) {
    if (bolme.yon === "yatay") {
      const a = [kose(bolme.bas, bolme.sabit), kose(bolme.son + 1, bolme.sabit)];
      golgeSeridi(ctx, a, { x: -YARIM_W * 0.3, y: YARIM_H * 0.3 }, 0.12);
      golgeSeridi(ctx, a, { x: YARIM_W * 0.25, y: -YARIM_H * 0.25 }, 0.1);
    } else {
      const a = [kose(bolme.sabit, bolme.bas), kose(bolme.sabit, bolme.son + 1)];
      golgeSeridi(ctx, a, { x: YARIM_W * 0.3, y: YARIM_H * 0.3 }, 0.12);
      golgeSeridi(ctx, a, { x: -YARIM_W * 0.25, y: -YARIM_H * 0.25 }, 0.1);
    }
  }
}

function pencereIsigi(ctx: Ctx, kat: Kat) {
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const p of kat.pencereler) {
    const u0 = p.konum + 0.14;
    const u1 = p.konum + 0.86;
    const nokta = p.duvar === "kuzey" ? [kose(u0 + 0.3, 0), kose(u1 + 0.3, 0), kose(u1 + 1.1, 2.8), kose(u0 + 1.1, 2.8)] : [kose(0, u0 + 0.3), kose(0, u1 + 0.3), kose(2.8, u1 + 1.1), kose(2.8, u0 + 1.1)];
    const bas = p.duvar === "kuzey" ? kose(p.konum + 0.5, 0) : kose(0, p.konum + 0.5);
    const son = p.duvar === "kuzey" ? kose(p.konum + 1.2, 2.8) : kose(2.8, p.konum + 1.2);
    const g = ctx.createLinearGradient(bas.x, bas.y, son.x, son.y);
    g.addColorStop(0, "rgba(255,240,200,0.42)");
    g.addColorStop(1, "rgba(255,240,200,0)");
    ctx.filter = `blur(${2 * ZEMIN_OLCEK}px)`;
    doldur(ctx, nokta, g);
  }
  ctx.restore();
}

function odaYazilari(ctx: Ctx, kat: Kat) {
  for (const oda of kat.odalar) {
    if (!oda.ad) {
      continue;
    }
    const o = kose(oda.x + 0.35, oda.y + oda.h - 0.3);
    ctx.save();
    ctx.transform(YARIM_W / EKSEN, YARIM_H / EKSEN, -YARIM_W / EKSEN, YARIM_H / EKSEN, o.x, o.y);
    ctx.font = "800 24px 'Segoe UI', sans-serif";
    ctx.fillStyle = "rgba(70,44,36,0.2)";
    ctx.fillText(oda.ad.toLocaleUpperCase("tr-TR"), 0, 0);
    ctx.restore();
  }
}

function katDilimi(ctx: Ctx, kat: Kat) {
  const W = kat.genislik;
  const H = kat.yukseklik;
  const asagi = (n: Nokta2, k = KAT_KALINLIK): Nokta2 => ({ x: n.x, y: n.y + k });
  const cevre = [kose(0, 0), kose(W, 0), kose(W, H), kose(0, H)];
  ctx.save();
  ctx.filter = `blur(${26 * ZEMIN_OLCEK}px)`;
  doldur(
    ctx,
    cevre.map((n) => asagi(n, KAT_KALINLIK + 34)),
    "rgba(18,10,46,0.42)",
  );
  ctx.restore();
  const solYuz = [kose(0, H), kose(W, H), asagi(kose(W, H)), asagi(kose(0, H))];
  const sagYuz = [kose(W, 0), kose(W, H), asagi(kose(W, H)), asagi(kose(W, 0))];
  const g1 = ctx.createLinearGradient(0, kose(0, H).y, 0, asagi(kose(W, H)).y);
  g1.addColorStop(0, "#c6ad92");
  g1.addColorStop(1, "#8f7660");
  doldur(ctx, solYuz, g1);
  const g2 = ctx.createLinearGradient(0, kose(W, 0).y, 0, asagi(kose(W, H)).y);
  g2.addColorStop(0, "#a88f77");
  g2.addColorStop(1, "#7a6350");
  doldur(ctx, sagYuz, g2);
  ctx.strokeStyle = "rgba(255,248,236,0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(kose(0, H).x, kose(0, H).y);
  ctx.lineTo(kose(W, H).x, kose(W, H).y);
  ctx.lineTo(kose(W, 0).x, kose(W, 0).y);
  ctx.stroke();
  ctx.strokeStyle = "rgba(60,40,30,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(asagi(kose(0, H)).x, asagi(kose(0, H)).y);
  ctx.lineTo(asagi(kose(W, H)).x, asagi(kose(W, H)).y);
  ctx.lineTo(asagi(kose(W, 0)).x, asagi(kose(W, 0)).y);
  ctx.stroke();
}

function duvarYerel(ctx: Ctx, duvar: "kuzey" | "bati", bas: number, son: number): number {
  ctx.save();
  if (duvar === "kuzey") {
    const o = karoMerkezi(bas, -0.5);
    ctx.transform(YARIM_W / EKSEN, YARIM_H / EKSEN, 0, 1, o.x, o.y);
  } else {
    const o = karoMerkezi(-0.5, son);
    ctx.transform(YARIM_W / EKSEN, -YARIM_H / EKSEN, 0, 1, o.x, o.y);
  }
  return (son - bas) * EKSEN;
}

function duvarYuzu(ctx: Ctx, duvar: "kuzey" | "bati", oda: Oda, bas: number, son: number, ilk: boolean) {
  const boy = duvarYerel(ctx, duvar, bas, son);
  const g = ctx.createLinearGradient(0, -DUVAR_H, 0, 0);
  g.addColorStop(0, acik(oda.boya, 0.35));
  g.addColorStop(0.6, oda.boya);
  g.addColorStop(1, koyu(oda.boya, 0.94));
  ctx.fillStyle = g;
  ctx.fillRect(0, -DUVAR_H, boy, DUVAR_H);
  ctx.fillStyle = saydam(koyu(oda.boya, 0.9), 0.55);
  ctx.fillRect(0, -54, boy, 42);
  ctx.fillStyle = "#fffaf1";
  ctx.fillRect(0, -56, boy, 3);
  ctx.fillStyle = "#b98d66";
  ctx.fillRect(0, -13, boy, 13);
  ctx.fillStyle = "rgba(255,240,220,0.55)";
  ctx.fillRect(0, -13, boy, 2);
  ctx.fillStyle = "#fffaf2";
  ctx.fillRect(0, -DUVAR_H, boy, 8);
  ctx.fillStyle = "rgba(120,90,70,0.25)";
  ctx.fillRect(0, -DUVAR_H + 8, boy, 2);
  if (duvar === "bati") {
    ctx.fillStyle = "rgba(50,30,70,0.07)";
    ctx.fillRect(0, -DUVAR_H, boy, DUVAR_H);
  }
  if (!ilk) {
    const x = duvar === "kuzey" ? 0 : boy;
    ctx.fillStyle = "rgba(110,80,60,0.22)";
    ctx.fillRect(x - 3, -DUVAR_H, 6, DUVAR_H);
  }
  ctx.restore();
}

function pencereCiz(ctx: Ctx, duvar: "kuzey" | "bati", konum: number, rnd: () => number) {
  const bas = konum - 0.5 + 0.13;
  const son = konum + 0.5 - 0.13;
  const boy = duvarYerel(ctx, duvar, bas, son);
  const ust = -132;
  const alt = -44;
  ctx.fillStyle = "rgba(60,40,30,0.18)";
  yuvarlakDikdortgen(ctx, -2, ust + 2, boy + 4, alt - ust + 4, 5);
  ctx.fill();
  ctx.fillStyle = "#fbf8f2";
  yuvarlakDikdortgen(ctx, -3, ust - 3, boy + 6, alt - ust + 6, 5);
  ctx.fill();
  ctx.save();
  yuvarlakDikdortgen(ctx, 3, ust + 3, boy - 6, alt - ust - 6, 3);
  ctx.clip();
  const g = ctx.createLinearGradient(0, ust, 0, alt);
  g.addColorStop(0, "#8ccaff");
  g.addColorStop(1, "#e4f4ff");
  ctx.fillStyle = g;
  ctx.fillRect(0, ust, boy, alt - ust);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < 2; i += 1) {
    const bx = rnd() * boy;
    const by = ust + 14 + rnd() * 24;
    ctx.beginPath();
    ctx.ellipse(bx, by, 12, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(bx + 9, by - 3, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#b7d3ea";
  let x = 2;
  while (x < boy) {
    const w = 6 + rnd() * 10;
    const h = 10 + rnd() * 26;
    ctx.fillRect(x, alt - h, w, h);
    x += w + 1 + rnd() * 3;
  }
  ctx.fillStyle = "rgba(255,255,255,0.32)";
  ctx.beginPath();
  ctx.moveTo(boy * 0.15, alt);
  ctx.lineTo(boy * 0.45, ust);
  ctx.lineTo(boy * 0.6, ust);
  ctx.lineTo(boy * 0.3, alt);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#fbf8f2";
  ctx.fillRect(boy / 2 - 1.6, ust, 3.2, alt - ust);
  ctx.fillRect(0, (ust + alt) / 2 - 1.5, boy, 3);
  ctx.fillStyle = "#efe6d8";
  ctx.fillRect(-6, alt, boy + 12, 5);
  ctx.fillStyle = "rgba(90,60,40,0.25)";
  ctx.fillRect(-6, alt + 5, boy + 12, 1.5);
  ctx.restore();
}

function susCiz(ctx: Ctx, sus: DuvarSusu, rnd: () => number) {
  const boy = duvarYerel(ctx, sus.duvar, sus.bas, sus.son);
  if (sus.id === "tahta") {
    ctx.fillStyle = "rgba(40,30,30,0.2)";
    ctx.fillRect(2, -122, boy, 64);
    ctx.fillStyle = "#c3c8d1";
    yuvarlakDikdortgen(ctx, 0, -126, boy, 66, 3);
    ctx.fill();
    ctx.fillStyle = "#fdfdfd";
    ctx.fillRect(4, -122, boy - 8, 58);
    ctx.lineWidth = 2;
    const kalemler = ["#3a86ff", "#e63946", "#2a9d8f"];
    for (let i = 0; i < 4; i += 1) {
      ctx.strokeStyle = kalemler[i % 3];
      ctx.beginPath();
      const y = -112 + i * 12;
      ctx.moveTo(12, y);
      for (let k = 12; k < boy * (0.4 + rnd() * 0.4); k += 6) {
        ctx.lineTo(k, y + Math.sin(k * 0.4 + i) * 1.6);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = "#3a86ff";
    ctx.strokeRect(boy * 0.68, -112, boy * 0.2, 16);
    ctx.strokeStyle = "#e63946";
    ctx.beginPath();
    ctx.moveTo(boy * 0.62, -86);
    ctx.lineTo(boy * 0.86, -86);
    ctx.lineTo(boy * 0.82, -90);
    ctx.stroke();
    ctx.fillStyle = "#a9afb9";
    ctx.fillRect(boy * 0.1, -62, boy * 0.8, 4);
    ctx.fillStyle = "#e63946";
    ctx.fillRect(boy * 0.2, -64, 10, 2.5);
    ctx.fillStyle = "#3a86ff";
    ctx.fillRect(boy * 0.3, -64, 10, 2.5);
  } else if (sus.id === "pano") {
    ctx.fillStyle = "#a66d42";
    yuvarlakDikdortgen(ctx, 0, -122, boy, 58, 4);
    ctx.fill();
    ctx.fillStyle = "#d9a96f";
    ctx.fillRect(4, -118, boy - 8, 50);
    for (let i = 0; i < 40; i += 1) {
      ctx.fillStyle = rnd() > 0.5 ? "rgba(140,90,40,0.35)" : "rgba(255,230,190,0.4)";
      ctx.fillRect(6 + rnd() * (boy - 12), -116 + rnd() * 46, 1.5, 1.5);
    }
    const renkler = ["#ffe066", "#ff8fab", "#9bf6ff", "#caffbf", "#ffd6a5"];
    const adet = Math.max(3, Math.floor(boy / 16));
    for (let i = 0; i < adet; i += 1) {
      const x = 8 + (i * (boy - 28)) / Math.max(1, adet - 1);
      const y = -112 + (i % 2) * 20 + rnd() * 6;
      ctx.save();
      ctx.translate(x + 7, y + 7);
      ctx.rotate((rnd() - 0.5) * 0.25);
      ctx.fillStyle = "rgba(60,30,20,0.2)";
      ctx.fillRect(-6, -5, 14, 14);
      ctx.fillStyle = renkler[i % renkler.length];
      ctx.fillRect(-7, -7, 14, 14);
      ctx.fillStyle = "rgba(60,60,80,0.35)";
      ctx.fillRect(-4, -2, 8, 1.2);
      ctx.fillRect(-4, 1, 6, 1.2);
      ctx.fillStyle = "#e63946";
      ctx.beginPath();
      ctx.arc(0, -6, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (sus.id === "saat") {
    const r = Math.min(boy / 2, 14);
    const cx = boy / 2;
    const cy = -128;
    ctx.fillStyle = "rgba(40,30,30,0.22)";
    ctx.beginPath();
    ctx.arc(cx + 1.5, cy + 1.5, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3d405b";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fffdf7";
    ctx.beginPath();
    ctx.arc(cx, cy, r - 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#3d405b";
    ctx.lineWidth = 1;
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
      ctx.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
      ctx.stroke();
    }
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - 5, cy - 4);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 6, cy - 6);
    ctx.stroke();
  } else if (sus.id === "tablo") {
    ctx.fillStyle = "rgba(40,30,30,0.22)";
    ctx.fillRect(3, -120, boy, 50);
    ctx.fillStyle = "#3d3b4f";
    ctx.fillRect(0, -123, boy, 50);
    ctx.fillStyle = "#fff8ee";
    ctx.fillRect(3, -120, boy - 6, 44);
    const g = ctx.createLinearGradient(0, -116, 0, -80);
    g.addColorStop(0, "#ffd6a5");
    g.addColorStop(1, "#ffadad");
    ctx.fillStyle = g;
    ctx.fillRect(7, -116, boy - 14, 36);
    ctx.fillStyle = "#ffe066";
    ctx.beginPath();
    ctx.arc(boy * 0.65, -104, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6a994e";
    ctx.beginPath();
    ctx.moveTo(7, -80);
    ctx.quadraticCurveTo(boy * 0.3, -102, boy * 0.55, -86);
    ctx.quadraticCurveTo(boy * 0.75, -96, boy - 7, -84);
    ctx.lineTo(boy - 7, -80);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#386641";
    ctx.beginPath();
    ctx.moveTo(7, -80);
    ctx.quadraticCurveTo(boy * 0.5, -92, boy - 7, -80);
    ctx.closePath();
    ctx.fill();
  } else if (sus.id === "asansor") {
    ctx.fillStyle = "#9aa3ae";
    ctx.fillRect(-4, -122, boy + 8, 122);
    ctx.fillStyle = "#c8ced6";
    ctx.fillRect(0, -116, boy, 116);
    const g = ctx.createLinearGradient(0, 0, boy, 0);
    g.addColorStop(0, "#e2e7ec");
    g.addColorStop(0.5, "#cdd4dc");
    g.addColorStop(1, "#e9edf1");
    ctx.fillStyle = g;
    ctx.fillRect(4, -110, boy / 2 - 5, 110);
    ctx.fillRect(boy / 2 + 1, -110, boy / 2 - 5, 110);
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillRect(8, -106, 3, 100);
    ctx.fillRect(boy / 2 + 5, -106, 3, 100);
    ctx.fillStyle = "#2b2d42";
    ctx.fillRect(boy / 2 - 14, -136, 28, 11);
    ctx.fillStyle = "#ffb703";
    ctx.beginPath();
    ctx.moveTo(boy / 2 - 4, -128);
    ctx.lineTo(boy / 2, -133);
    ctx.lineTo(boy / 2 + 4, -128);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#8d99ae";
    ctx.fillRect(boy + 8, -70, 7, 16);
    ctx.fillStyle = "#ffb703";
    ctx.beginPath();
    ctx.arc(boy + 11.5, -62, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function duvarlar(ctx: Ctx, kat: Kat) {
  const W = kat.genislik;
  const H = kat.yukseklik;
  const T = DUVAR_KALINLIK;
  const kuzeyOdalari = kat.odalar.filter((oda) => oda.y === 0).sort((a, b) => a.x - b.x);
  const batiOdalari = kat.odalar.filter((oda) => oda.x === 0).sort((a, b) => a.y - b.y);
  kuzeyOdalari.forEach((oda, i) => duvarYuzu(ctx, "kuzey", oda, oda.x - 0.5, oda.x + oda.w - 0.5, i === 0));
  batiOdalari.forEach((oda, i) => duvarYuzu(ctx, "bati", oda, oda.y - 0.5, oda.y + oda.h - 0.5, i === 0));
  const rnd = rastgele(77);
  for (const p of kat.pencereler) {
    pencereCiz(ctx, p.duvar, p.konum, rnd);
  }
  for (const sus of kat.duvarSusleri) {
    susCiz(ctx, sus, rnd);
  }
  const yukari = (n: Nokta2): Nokta2 => ({ x: n.x, y: n.y - DUVAR_H });
  const geri = (n: Nokta2, dx: number, dy: number): Nokta2 => ({ x: n.x + dx * YARIM_W * T * 2, y: n.y + dy * YARIM_H * T * 2 });
  const kuzeyBas = yukari(kose(0, 0));
  const kuzeySon = yukari(kose(W, 0));
  const batiSon = yukari(kose(0, H));
  const kapak = "#fffaf2";
  const kapakKenar = "#d9cbb8";
  const kuzeyKapak = [kuzeyBas, kuzeySon, geri(kuzeySon, 1, -1), geri(kuzeyBas, 1, -1)];
  const batiKapak = [kuzeyBas, batiSon, geri(batiSon, -1, -1), geri(kuzeyBas, -1, -1)];
  doldur(ctx, kuzeyKapak, kapak, kapakKenar);
  doldur(ctx, batiKapak, kapak, kapakKenar);
  doldur(ctx, [kuzeyBas, geri(kuzeyBas, 1, -1), { x: kuzeyBas.x, y: kuzeyBas.y - YARIM_H * T * 4 }, geri(kuzeyBas, -1, -1)], kapak, kapakKenar);
  const sagUc = [kose(W, 0), geri(kose(W, 0), 1, -1), geri(kuzeySon, 1, -1), kuzeySon];
  doldur(ctx, sagUc, "#d4c4ae", kapakKenar);
  const solUc = [kose(0, H), geri(kose(0, H), -1, -1), geri(batiSon, -1, -1), batiSon];
  doldur(ctx, solUc, "#c4b39c", kapakKenar);
}

export function zeminiPisir(scene: Phaser.Scene, kat: Kat): Phaser.GameObjects.Image {
  const { tuval, ctx } = tuvalYap(DUNYA_W, DUNYA_H, ZEMIN_OLCEK);
  katDilimi(ctx, kat);
  const rnd = rastgele(2024);
  for (let y = 0; y < kat.yukseklik; y += 1) {
    for (let x = 0; x < kat.genislik; x += 1) {
      const karo = kat.karolar[y * kat.genislik + x];
      const oda = kat.odalar.find((aday) => aday.id === karo?.oda);
      karoCiz(ctx, oda?.zemin ?? "karo", x, y, rnd);
    }
  }
  haliCiz(ctx, kat);
  ortamGolgesi(ctx, kat);
  pencereIsigi(ctx, kat);
  odaYazilari(ctx, kat);
  duvarlar(ctx, kat);
  scene.textures.addCanvas("zemin-katmani", tuval);
  const img = scene.add.image(0, 0, "zemin-katmani");
  img.setOrigin(0, 0);
  img.setScale(1 / ZEMIN_OLCEK);
  img.setDepth(-100000);
  return img;
}
