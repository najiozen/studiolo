import Phaser from "phaser";
import { YARIM_H, YARIM_W } from "../projection";
import type { MobilyaId } from "../plan";
import {
  type Ctx,
  type DokuBilgi,
  type Nokta2,
  P,
  acik,
  doldur,
  dokuEkle,
  golge,
  koyu,
  kure,
  kutu,
  rastgele,
  silindir,
  yuvarlakGolge,
  yuz,
} from "./ciz";

interface Tanim {
  w: number;
  d: number;
  yukseklik: number;
  ciz: (ctx: Ctx) => void;
}

export const EKIP_RENK: Record<string, string> = {
  yonetim: "#d1495b",
  urun: "#f4a259",
  gelistirme: "#2a9d8f",
  kalite: "#8f6bd1",
};

export const KAHVE_BUHAR = P(-0.12, -0.02, 62);
export const TV_EKRAN = yuz("y", -0.225, -0.41, 0.41, 34, 85);
export const LAPTOP_ISIK = P(0, 0.07, 54);
export const KOD_CIKIS = P(0, -0.06, 72);
export const SUNUCU_LED: Nokta2[] = [16, 28, 40, 52, 64, 76, 88].flatMap((z, i) => [
  P(-0.3 + (i % 3) * 0.05, -0.025, z + 5),
  P(-0.18 + (i % 2) * 0.04, -0.025, z + 5),
]);

function yaprak(ctx: Ctx, x: number, y: number, aci: number, boy: number, en: number, renk: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(aci);
  const g = ctx.createLinearGradient(0, -en, 0, en);
  g.addColorStop(0, acik(renk, 0.25));
  g.addColorStop(1, koyu(renk, 0.8));
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(boy * 0.5, -en, boy, 0);
  ctx.quadraticCurveTo(boy * 0.5, en, 0, 0);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.lineTo(boy * 0.85, 0);
  ctx.stroke();
  ctx.restore();
}

function masaCiz(ctx: Ctx, aksan: string) {
  golge(ctx, -0.46, -0.38, 0.92, 0.8, 0.3, 5);
  const tabla = "#d8b088";
  const ayak = "#5b4a42";
  kutu(ctx, 0.34, -0.33, 0, 0.05, 0.05, 34, ayak);
  kutu(ctx, -0.43, -0.33, 0, 0.3, 0.63, 34, "#f3eee6");
  for (const z of [12, 23]) {
    const a = P(-0.41, 0.3, z);
    const b = P(-0.15, 0.3, z);
    ctx.strokeStyle = "rgba(120,100,90,0.45)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    const t = P(-0.28, 0.3, z + 5);
    ctx.fillStyle = "#9aa0a6";
    ctx.fillRect(t.x - 3, t.y - 1, 6, 2);
  }
  kutu(ctx, 0.34, 0.25, 0, 0.05, 0.05, 34, ayak);
  kutu(ctx, -0.12, 0.27, 9, 0.48, 0.03, 25, aksan);
  kutu(ctx, -0.46, -0.37, 34, 0.92, 0.74, 5, tabla, { ust: "#e8c7a2" });
  kutu(ctx, -0.4, -0.3, 39, 0.17, 0.22, 1, "#ffffff", { kontur: false });
  kutu(ctx, -0.38, -0.27, 40, 0.17, 0.22, 1, "#fdf7e3", { kontur: false });
  kutu(ctx, -0.17, -0.22, 39, 0.34, 0.25, 2, "#cfd4db");
  kutu(ctx, -0.13, -0.18, 41, 0.26, 0.12, 0.3, "#454b57", { kontur: false, parlak: false });
  kutu(ctx, -0.17, 0.035, 39, 0.34, 0.03, 28, "#bfc6cf", { ust: "#d9dee4" });
  const logo = P(0, 0.065, 54);
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.ellipse(logo.x, logo.y, 3, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  silindir(ctx, 0.3, 0.15, 39, 4.2, 8, aksan, "#4a2c1d");
  silindir(ctx, -0.34, 0.2, 39, 4.5, 6, "#e07a5f");
  const kaktus = P(-0.34, 0.2, 45);
  kure(ctx, kaktus.x, kaktus.y - 6, 4.5, "#52b788", 7);
}

function sandalyeCiz(ctx: Ctx, renk: string) {
  yuvarlakGolge(ctx, 0, 2, 24, 11, 0.3, 3);
  const merkez = P(0, 0, 3);
  ctx.strokeStyle = "#3b3d4a";
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const uc = P(Math.cos(a) * 0.22, Math.sin(a) * 0.22, 2);
    ctx.beginPath();
    ctx.moveTo(merkez.x, merkez.y);
    ctx.lineTo(uc.x, uc.y);
    ctx.stroke();
    ctx.fillStyle = "#22232c";
    ctx.beginPath();
    ctx.arc(uc.x, uc.y + 1.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  silindir(ctx, 0, 0, 3, 2.6, 17, "#6c7080");
  kutu(ctx, -0.04, -0.27, 22, 0.08, 0.05, 10, "#3b3d4a");
  kutu(ctx, -0.2, -0.29, 30, 0.4, 0.07, 32, koyu(renk, 0.92), { ust: acik(renk, 0.2) });
  kutu(ctx, -0.21, -0.21, 20, 0.42, 0.42, 6, renk, { ust: acik(renk, 0.22) });
}

function toplantiSandalyeCiz(ctx: Ctx) {
  yuvarlakGolge(ctx, 0, 2, 18, 8, 0.25, 3);
  const renk = "#3d5a80";
  for (const [x, y] of [
    [-0.15, -0.15],
    [0.12, -0.15],
    [-0.15, 0.12],
    [0.12, 0.12],
  ]) {
    kutu(ctx, x, y, 0, 0.03, 0.03, 20, "#2b2d42", { parlak: false });
  }
  kutu(ctx, -0.17, -0.22, 24, 0.34, 0.05, 20, koyu(renk, 0.9));
  kutu(ctx, -0.17, -0.17, 20, 0.34, 0.34, 4, renk, { ust: acik(renk, 0.25) });
}

function toplantiMasasiCiz(ctx: Ctx) {
  golge(ctx, -0.5, -0.42, 2, 0.84, 0.3, 6);
  silindir(ctx, 0.15, 0, 0, 7, 30, "#8d99ae");
  silindir(ctx, 0.85, 0, 0, 7, 30, "#8d99ae");
  kutu(ctx, -0.46, -0.38, 30, 1.92, 0.76, 5, "#efe3cf", { ust: "#f8efe0" });
  kutu(ctx, -0.1, -0.08, 35, 1.2, 0.16, 0.5, "#cbb89d", { kontur: false, parlak: false });
  kutu(ctx, -0.3, -0.25, 35, 0.22, 0.16, 1.5, "#cfd4db");
  kutu(ctx, -0.3, -0.1, 35, 0.22, 0.02, 15, "#bfc6cf");
  kutu(ctx, 1.05, 0.05, 35, 0.2, 0.15, 1.2, "#ffffff", { kontur: false });
  kutu(ctx, 0.35, 0.1, 35, 0.16, 0.12, 1.2, "#ffe066", { kontur: false });
  silindir(ctx, 0.6, -0.2, 35, 3, 12, "#90e0ef");
  silindir(ctx, 0.75, 0.18, 35, 3, 12, "#90e0ef");
  const hop = P(0.45, -0.02, 36);
  ctx.fillStyle = "#2b2d42";
  ctx.beginPath();
  ctx.ellipse(hop.x, hop.y, 9, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#4cc9f0";
  ctx.beginPath();
  ctx.ellipse(hop.x, hop.y - 1, 2, 1, 0, 0, Math.PI * 2);
  ctx.fill();
}

function kitaplikCiz(ctx: Ctx) {
  golge(ctx, -0.48, -0.48, 0.96, 0.5, 0.25, 4);
  const ahsap = "#a3724c";
  kutu(ctx, -0.45, -0.45, 0, 0.9, 0.4, 100, ahsap, { ust: "#bf8c63" });
  const rnd = rastgele(11);
  const renkler = ["#e63946", "#457b9d", "#f4a261", "#2a9d8f", "#e9c46a", "#6d597a", "#f1faee", "#264653"];
  for (const [z0, z1] of [
    [8, 34],
    [38, 64],
    [68, 96],
  ]) {
    doldur(ctx, yuz("y", -0.05, -0.4, 0.4, z0, z1), "#5a3a26");
    let x = -0.39;
    while (x < 0.36) {
      const w = 0.035 + rnd() * 0.04;
      const h = Math.min(z1 - z0 - 3, 15 + rnd() * 9);
      if (rnd() > 0.12) {
        kutu(ctx, x, -0.36, z0, w, 0.29, h, renkler[Math.floor(rnd() * renkler.length)], { parlak: false });
      }
      x += w + 0.006;
    }
  }
  kutu(ctx, 0.12, -0.36, 100, 0.18, 0.2, 9, "#e9c46a");
  silindir(ctx, -0.22, -0.25, 100, 6, 9, "#e07a5f");
  const ust = P(-0.22, -0.25, 112);
  for (let i = 0; i < 6; i += 1) {
    yaprak(ctx, ust.x, ust.y + 2, -Math.PI / 2 + (i - 2.5) * 0.45, 12, 3.5, "#52b788");
  }
}

function bitkiCiz(ctx: Ctx) {
  yuvarlakGolge(ctx, 0, 2, 15, 7, 0.28, 3);
  silindir(ctx, 0, 0, 0, 10, 16, "#e07a5f");
  silindir(ctx, 0, 0, 14, 11.5, 4, "#c8644b");
  const ust = P(0, 0, 18);
  ctx.fillStyle = "#5a3e2b";
  ctx.beginPath();
  ctx.ellipse(ust.x, ust.y, 9.5, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const renkler = ["#2d6a4f", "#40916c", "#52b788", "#74c69d"];
  for (let i = 0; i < 11; i += 1) {
    const a = -Math.PI / 2 + (i - 5) * 0.28;
    yaprak(ctx, ust.x, ust.y, a, 20 + (5 - Math.abs(i - 5)) * 3, 6, renkler[i % renkler.length]);
  }
}

function bitkiBuyukCiz(ctx: Ctx) {
  yuvarlakGolge(ctx, 0, 2, 20, 9, 0.3, 4);
  silindir(ctx, 0, 0, 0, 15, 28, "#f1ece4");
  silindir(ctx, 0, 0, 8, 15.3, 5, "#e9c46a");
  const ust = P(0, 0, 28);
  ctx.fillStyle = "#4a3426";
  ctx.beginPath();
  ctx.ellipse(ust.x, ust.y, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  const yapraklar = [
    [-0.9, 46, "#2d6a4f"],
    [-0.35, 62, "#40916c"],
    [0.25, 58, "#2d6a4f"],
    [0.8, 44, "#52b788"],
    [-0.1, 76, "#52b788"],
    [-0.6, 70, "#40916c"],
    [0.5, 72, "#74c69d"],
  ] as const;
  ctx.strokeStyle = "#386641";
  ctx.lineWidth = 1.6;
  for (const [aci, boy, renk] of yapraklar) {
    const uc = { x: ust.x + Math.sin(aci) * boy * 0.55, y: ust.y - Math.cos(aci) * boy };
    ctx.beginPath();
    ctx.moveTo(ust.x, ust.y);
    ctx.quadraticCurveTo(ust.x + Math.sin(aci) * boy * 0.2, ust.y - boy * 0.6, uc.x, uc.y);
    ctx.stroke();
    ctx.save();
    ctx.translate(uc.x, uc.y);
    ctx.rotate(aci * 0.8);
    const g = ctx.createRadialGradient(-4, -6, 2, 0, 0, 22);
    g.addColorStop(0, acik(renk, 0.3));
    g.addColorStop(1, koyu(renk, 0.8));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -8, 14, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(20,50,30,0.55)";
    ctx.lineWidth = 1.4;
    for (const k of [-1, 1]) {
      for (let s = 0; s < 3; s += 1) {
        ctx.beginPath();
        ctx.moveTo(k * 4, -14 + s * 8);
        ctx.lineTo(k * 13, -16 + s * 8);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function koltukCiz(ctx: Ctx) {
  golge(ctx, -0.42, -0.42, 0.84, 0.84, 0.28, 5);
  const renk = "#5e8bd6";
  for (const [x, y] of [
    [-0.34, -0.32],
    [0.3, -0.32],
    [-0.34, 0.26],
    [0.3, 0.26],
  ]) {
    kutu(ctx, x, y, 0, 0.04, 0.04, 8, "#3d2c24", { parlak: false });
  }
  kutu(ctx, -0.36, -0.4, 8, 0.72, 0.14, 42, koyu(renk, 0.9));
  kutu(ctx, -0.38, -0.3, 8, 0.1, 0.6, 24, koyu(renk, 0.95));
  kutu(ctx, -0.3, -0.28, 8, 0.6, 0.58, 14, renk);
  kutu(ctx, -0.27, -0.24, 22, 0.54, 0.48, 5, acik(renk, 0.18));
  kutu(ctx, 0.28, -0.3, 8, 0.1, 0.6, 24, koyu(renk, 0.95));
  const yastik = P(-0.05, -0.2, 40);
  kure(ctx, yastik.x, yastik.y, 11, "#ffd166", 8);
}

function sehpaCiz(ctx: Ctx) {
  yuvarlakGolge(ctx, 0, 2, 22, 10, 0.25, 3);
  silindir(ctx, 0, 0, 0, 4, 14, "#6d4c3d");
  silindir(ctx, 0, 0, 14, 21, 4, "#b08968", "#d8bfa8");
  kutu(ctx, -0.12, -0.08, 18, 0.18, 0.14, 1.5, "#e76f51", { kontur: false });
  silindir(ctx, 0.12, 0.06, 18, 3.5, 6, "#ffffff", "#5a3825");
}

function dolapCiz(ctx: Ctx) {
  golge(ctx, -0.46, -0.48, 0.92, 0.46, 0.25, 4);
  const renk = "#efe9df";
  kutu(ctx, -0.43, -0.45, 0, 0.86, 0.36, 72, renk);
  for (const [a0, a1] of [
    [-0.41, -0.01],
    [0.01, 0.41],
  ]) {
    const kapak = yuz("y", -0.09, a0, a1, 4, 68);
    ctx.strokeStyle = "rgba(140,120,100,0.5)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    kapak.forEach((n, i) => (i === 0 ? ctx.moveTo(n.x, n.y) : ctx.lineTo(n.x, n.y)));
    ctx.closePath();
    ctx.stroke();
  }
  for (const x of [-0.05, 0.05]) {
    const t = P(x, -0.09, 40);
    ctx.fillStyle = "#8d99ae";
    ctx.fillRect(t.x - 1, t.y - 6, 2, 12);
  }
  const renkler = ["#e63946", "#457b9d", "#e9c46a", "#2a9d8f"];
  renkler.forEach((r, i) => kutu(ctx, -0.36 + i * 0.08, -0.38, 72, 0.06, 0.24, 20, r));
  silindir(ctx, 0.25, -0.27, 72, 6, 8, "#e07a5f");
  const ust = P(0.25, -0.27, 82);
  for (let i = 0; i < 5; i += 1) {
    yaprak(ctx, ust.x, ust.y, -Math.PI / 2 + (i - 2) * 0.5, 13, 4, "#40916c");
  }
}

function sunucuCiz(ctx: Ctx) {
  golge(ctx, -0.44, -0.48, 0.88, 0.5, 0.3, 4);
  kutu(ctx, -0.4, -0.45, 0, 0.8, 0.42, 104, "#2b2d42", { ust: "#4a4e69" });
  for (let z = 10; z < 96; z += 12) {
    doldur(ctx, yuz("y", -0.028, -0.36, 0.36, z, z + 10), "#1b1c2b");
    const a = P(0.0, -0.028, z + 5);
    const b = P(0.32, -0.028, z + 5);
    ctx.strokeStyle = "rgba(140,150,180,0.35)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let k = 0; k < 4; k += 1) {
      ctx.moveTo(a.x + (b.x - a.x) * (k / 4), a.y + (b.y - a.y) * (k / 4) - 2);
      ctx.lineTo(a.x + (b.x - a.x) * (k / 4) + 4, a.y + (b.y - a.y) * (k / 4) + 2);
    }
    ctx.stroke();
  }
  for (const n of SUNUCU_LED) {
    ctx.fillStyle = "#2f3e46";
    ctx.beginPath();
    ctx.arc(n.x, n.y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function tahtaAyakCiz(ctx: Ctx) {
  golge(ctx, -0.46, -0.1, 0.92, 0.2, 0.25, 4);
  for (const x of [-0.42, 0.39]) {
    kutu(ctx, x, -0.12, 0, 0.03, 0.24, 3, "#8d99ae");
    kutu(ctx, x, -0.015, 3, 0.03, 0.03, 92, "#8d99ae");
  }
  kutu(ctx, -0.42, -0.03, 26, 0.84, 0.05, 66, "#c6cbd3");
  const tahta = (u: number, v: number) => P(-0.39 + 0.78 * u, 0.021, 30 + 58 * v);
  doldur(ctx, [tahta(0, 0), tahta(1, 0), tahta(1, 1), tahta(0, 1)], "#fdfdfd");
  const cubuklar = [0.3, 0.55, 0.42, 0.75];
  cubuklar.forEach((h, i) => {
    const u0 = 0.08 + i * 0.09;
    doldur(ctx, [tahta(u0, 0.12), tahta(u0 + 0.06, 0.12), tahta(u0 + 0.06, 0.12 + h * 0.6), tahta(u0, 0.12 + h * 0.6)], ["#3a86ff", "#2a9d8f", "#ffb703", "#e63946"][i]);
  });
  ctx.strokeStyle = "#e63946";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i <= 8; i += 1) {
    const n = tahta(0.5 + i * 0.055, 0.2 + Math.sin(i * 0.9) * 0.12 + i * 0.06);
    if (i === 0) {
      ctx.moveTo(n.x, n.y);
    } else {
      ctx.lineTo(n.x, n.y);
    }
  }
  ctx.stroke();
  for (const [u, v, r] of [
    [0.62, 0.78, "#ffe066"],
    [0.8, 0.8, "#ff8fab"],
  ] as const) {
    doldur(ctx, [tahta(u, v - 0.16), tahta(u + 0.12, v - 0.16), tahta(u + 0.12, v), tahta(u, v)], r);
  }
}

function tezgahCiz(ctx: Ctx) {
  golge(ctx, -0.48, -0.48, 0.96, 0.54, 0.22, 4);
  kutu(ctx, -0.45, -0.45, 0, 0.9, 0.46, 42, "#f4f1ea");
  const kapak = yuz("y", 0.01, -0.41, 0.41, 4, 38);
  ctx.strokeStyle = "rgba(140,120,100,0.45)";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  kapak.forEach((n, i) => (i === 0 ? ctx.moveTo(n.x, n.y) : ctx.lineTo(n.x, n.y)));
  ctx.closePath();
  const orta = [P(0, 0.01, 4), P(0, 0.01, 38)];
  ctx.moveTo(orta[0].x, orta[0].y);
  ctx.lineTo(orta[1].x, orta[1].y);
  ctx.stroke();
  for (const x of [-0.06, 0.06]) {
    const t = P(x, 0.01, 30);
    ctx.fillStyle = "#8d99ae";
    ctx.fillRect(t.x - 1, t.y - 4, 2, 8);
  }
  kutu(ctx, -0.47, -0.47, 42, 0.94, 0.52, 4, "#8d867e", { ust: "#aaa39b" });
}

function kahveMakinesiCiz(ctx: Ctx) {
  tezgahCiz(ctx);
  kutu(ctx, -0.3, -0.42, 46, 0.36, 0.3, 42, "#3a3536", { ust: "#4f4a4b" });
  doldur(ctx, yuz("y", -0.118, -0.27, 0.03, 52, 84), "#c7ccd1");
  doldur(ctx, yuz("y", -0.116, -0.2, -0.04, 74, 81), "#4cc9f0");
  kutu(ctx, -0.16, -0.12, 60, 0.08, 0.06, 4, "#2b2b2b");
  silindir(ctx, -0.12, -0.02, 46, 4, 7, "#ffffff", "#5a3825");
  silindir(ctx, -0.18, -0.3, 88, 7, 10, "#6f4e37");
  for (const [x, y] of [
    [0.22, -0.2],
    [0.22, -0.05],
    [0.32, -0.13],
  ]) {
    silindir(ctx, x, y, 46, 3.6, 6, "#f1faee");
  }
  silindir(ctx, 0.3, -0.36, 46, 6, 14, "#ffd166");
}

function buzdolabiCiz(ctx: Ctx) {
  golge(ctx, -0.46, -0.48, 0.92, 0.56, 0.28, 4);
  kutu(ctx, -0.42, -0.45, 0, 0.84, 0.48, 122, "#e3eaf0", { ust: "#f5f8fa" });
  const a = P(-0.42, 0.03, 84);
  const b = P(0.42, 0.03, 84);
  ctx.strokeStyle = "rgba(120,130,150,0.6)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  for (const [z0, z1] of [
    [88, 114],
    [40, 78],
  ]) {
    const t0 = P(0.34, 0.03, z0);
    const t1 = P(0.34, 0.03, z1);
    ctx.strokeStyle = "#9aa5b1";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(t0.x, t0.y);
    ctx.lineTo(t1.x, t1.y);
    ctx.stroke();
  }
  for (const [x, z, r] of [
    [-0.2, 100, "#e63946"],
    [-0.05, 106, "#ffb703"],
    [-0.25, 60, "#3a86ff"],
  ] as const) {
    const n = P(x, 0.03, z);
    ctx.fillStyle = r;
    ctx.beginPath();
    ctx.ellipse(n.x, n.y, 3, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  doldur(ctx, [P(-0.12, 0.031, 92), P(0.02, 0.031, 92), P(0.02, 0.031, 108), P(-0.12, 0.031, 108)], "#fff3b0");
}

function suSebiliCiz(ctx: Ctx) {
  yuvarlakGolge(ctx, 0, 2, 18, 8, 0.25, 3);
  kutu(ctx, -0.2, -0.2, 0, 0.4, 0.4, 46, "#f1f3f5");
  kutu(ctx, -0.06, 0.19, 30, 0.04, 0.04, 6, "#e63946");
  kutu(ctx, 0.04, 0.19, 30, 0.04, 0.04, 6, "#3a86ff");
  ctx.globalAlpha = 0.85;
  silindir(ctx, 0, 0, 46, 11, 32, "#9fd8f0", "#c9ecfa");
  ctx.globalAlpha = 1;
  silindir(ctx, 0, 0, 78, 4, 4, "#2b6cb0");
  const p = P(0, 0, 60);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillRect(p.x - 7, p.y - 10, 2.5, 20);
}

function yuvarlakMasaCiz(ctx: Ctx) {
  yuvarlakGolge(ctx, 0, 2, 24, 11, 0.25, 3);
  silindir(ctx, 0, 0, 0, 10, 2, "#6c757d");
  silindir(ctx, 0, 0, 2, 2.5, 32, "#9aa0a6");
  silindir(ctx, 0, 0, 32, 24, 4, "#f8f4ec", "#ffffff");
  silindir(ctx, -0.12, 0.06, 36, 3.6, 6, "#e76f51", "#5a3825");
  silindir(ctx, 0.12, -0.1, 36, 2.8, 11, "#90e0ef");
  const cicek = P(0.12, -0.1, 50);
  kure(ctx, cicek.x - 3, cicek.y, 3.5, "#ff8fab");
  kure(ctx, cicek.x + 3, cicek.y - 2, 3.5, "#ffd166");
}

function tabureCiz(ctx: Ctx) {
  yuvarlakGolge(ctx, 0, 2, 14, 6, 0.22, 3);
  const ust = P(0, 0, 24);
  ctx.strokeStyle = "#6c757d";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const uc = P(Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0);
    ctx.beginPath();
    ctx.moveTo(ust.x, ust.y);
    ctx.lineTo(uc.x, uc.y);
    ctx.stroke();
  }
  silindir(ctx, 0, 0, 22, 11, 5, "#e76f51", "#f4a261");
}

function tvCiz(ctx: Ctx) {
  golge(ctx, -0.5, -0.44, 1, 0.48, 0.28, 4);
  kutu(ctx, -0.46, -0.4, 0, 0.92, 0.38, 22, "#8a5a44", { ust: "#a8725a" });
  for (const x of [-0.25, 0.2]) {
    const n = P(x, -0.02, 11);
    ctx.fillStyle = "#5c3a2b";
    ctx.fillRect(n.x - 10, n.y - 1, 20, 2);
  }
  kutu(ctx, -0.04, -0.26, 22, 0.08, 0.06, 9, "#2b2d42");
  kutu(ctx, -0.44, -0.27, 31, 0.88, 0.045, 58, "#1b1d29", { ust: "#2c2f40" });
  const ekran = yuz("y", -0.225, -0.41, 0.41, 34, 85);
  const g = ctx.createLinearGradient(ekran[3].x, ekran[3].y, ekran[1].x, ekran[1].y);
  g.addColorStop(0, "#22324d");
  g.addColorStop(1, "#0b1220");
  doldur(ctx, ekran, g);
  kutu(ctx, 0.18, -0.24, 22, 0.2, 0.14, 3, "#f1faee");
  kutu(ctx, -0.38, -0.3, 22, 0.08, 0.08, 18, "#2b2d42");
  kutu(ctx, 0.31, -0.33, 22, 0.08, 0.08, 18, "#2b2d42");
}

function pufCiz(ctx: Ctx, renk: string) {
  yuvarlakGolge(ctx, 0, 3, 24, 11, 0.3, 3);
  const m = P(0, 0, 9);
  const g = ctx.createRadialGradient(m.x - 7, m.y - 8, 3, m.x, m.y, 26);
  g.addColorStop(0, acik(renk, 0.4));
  g.addColorStop(0.65, renk);
  g.addColorStop(1, koyu(renk, 0.72));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(m.x - 22, m.y + 8);
  ctx.bezierCurveTo(m.x - 26, m.y - 10, m.x - 12, m.y - 18, m.x, m.y - 16);
  ctx.bezierCurveTo(m.x + 14, m.y - 18, m.x + 26, m.y - 8, m.x + 22, m.y + 8);
  ctx.bezierCurveTo(m.x + 12, m.y + 14, m.x - 12, m.y + 14, m.x - 22, m.y + 8);
  ctx.fill();
  ctx.fillStyle = saydamBeyaz(0.25);
  ctx.beginPath();
  ctx.ellipse(m.x - 2, m.y - 8, 10, 4, -0.1, 0, Math.PI * 2);
  ctx.fill();
}

function saydamBeyaz(a: number): string {
  return `rgba(255,255,255,${a})`;
}

function bilardoCiz(ctx: Ctx) {
  golge(ctx, -0.5, -0.46, 2, 0.92, 0.32, 6);
  const ahsap = "#7b4a2e";
  kutu(ctx, -0.4, -0.38, 0, 0.09, 0.09, 20, koyu(ahsap, 0.9));
  kutu(ctx, 1.31, -0.38, 0, 0.09, 0.09, 20, koyu(ahsap, 0.9));
  kutu(ctx, -0.45, -0.42, 20, 1.9, 0.84, 14, ahsap, { ust: "#2a7f4c" });
  kutu(ctx, -0.4, 0.29, 0, 0.09, 0.09, 20, koyu(ahsap, 0.9));
  kutu(ctx, 1.31, 0.29, 0, 0.09, 0.09, 20, koyu(ahsap, 0.9));
  const kece = [P(-0.35, -0.32, 34.2), P(1.35, -0.32, 34.2), P(1.35, 0.32, 34.2), P(-0.35, 0.32, 34.2)];
  const g = ctx.createLinearGradient(kece[0].x, kece[0].y, kece[2].x, kece[2].y);
  g.addColorStop(0, "#3fb36b");
  g.addColorStop(1, "#24864a");
  doldur(ctx, kece, g);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (const [x, y] of [
    [0.2, -0.38],
    [0.8, -0.38],
    [0.2, 0.38],
    [0.8, 0.38],
  ]) {
    const n = P(x, y, 34.4);
    ctx.beginPath();
    ctx.arc(n.x, n.y, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const [x, y] of [
    [-0.34, -0.31],
    [1.34, -0.31],
    [-0.34, 0.31],
    [1.34, 0.31],
    [0.5, -0.33],
    [0.5, 0.33],
  ]) {
    const n = P(x, y, 34.3);
    ctx.fillStyle = "#121212";
    ctx.beginPath();
    ctx.ellipse(n.x, n.y, 4, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const toplar: [number, number, string][] = [
    [0.95, 0, "#ffd166"],
    [1.04, -0.05, "#e63946"],
    [1.04, 0.05, "#3a86ff"],
    [1.13, -0.1, "#2b2d42"],
    [1.13, 0, "#f77f00"],
    [1.13, 0.1, "#8338ec"],
    [0.1, 0.02, "#ffffff"],
  ];
  for (const [x, y, r] of toplar) {
    const n = P(x, y, 37);
    kure(ctx, n.x, n.y, 3.2, r);
  }
}

function langirtCiz(ctx: Ctx) {
  golge(ctx, -0.48, -0.34, 0.96, 0.68, 0.28, 4);
  for (const [x, y] of [
    [-0.42, -0.27],
    [0.38, -0.27],
    [-0.42, 0.23],
    [0.38, 0.23],
  ]) {
    kutu(ctx, x, y, 0, 0.04, 0.04, 24, "#1d3557");
  }
  kutu(ctx, -0.45, -0.3, 24, 0.9, 0.6, 14, "#264653", { ust: "#2a9d8f" });
  const saha = [P(-0.4, -0.25, 38.2), P(0.4, -0.25, 38.2), P(0.4, 0.25, 38.2), P(-0.4, 0.25, 38.2)];
  doldur(ctx, saha, "#52b788");
  const orta = [P(0, -0.25, 38.4), P(0, 0.25, 38.4)];
  ctx.strokeStyle = "rgba(255,255,255,0.8)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(orta[0].x, orta[0].y);
  ctx.lineTo(orta[1].x, orta[1].y);
  ctx.stroke();
  [-0.3, -0.1, 0.1, 0.3].forEach((x, i) => {
    const a = P(x, -0.36, 42);
    const b = P(x, 0.38, 42);
    ctx.strokeStyle = "#ced4da";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    for (const y of [-0.12, 0.08]) {
      kutu(ctx, x - 0.015, y, 36, 0.03, 0.03, 8, i % 2 === 0 ? "#e63946" : "#3a86ff", { parlak: false });
    }
    const sap = P(x, 0.4, 42);
    ctx.fillStyle = "#212529";
    ctx.beginPath();
    ctx.ellipse(sap.x, sap.y, 2.5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  });
}

function lambaCiz(ctx: Ctx) {
  yuvarlakGolge(ctx, 0, 2, 12, 5, 0.25, 3);
  silindir(ctx, 0, 0, 0, 9, 3, "#3d405b");
  ctx.strokeStyle = "#3d405b";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(0, -98);
  ctx.stroke();
  const isik = ctx.createRadialGradient(0, -104, 2, 0, -104, 40);
  isik.addColorStop(0, "rgba(255,226,150,0.55)");
  isik.addColorStop(1, "rgba(255,226,150,0)");
  ctx.fillStyle = isik;
  ctx.beginPath();
  ctx.arc(0, -104, 40, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createLinearGradient(-13, 0, 13, 0);
  g.addColorStop(0, "#fff1c9");
  g.addColorStop(1, "#f2c879");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-8, -120);
  ctx.lineTo(8, -120);
  ctx.lineTo(14, -98);
  ctx.lineTo(-14, -98);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffe8a3";
  ctx.beginPath();
  ctx.ellipse(0, -98, 14, 4, 0, 0, Math.PI * 2);
  ctx.fill();
}

function bolmeCiz(ctx: Ctx) {
  kutu(ctx, -0.5, -0.53, 0, 1, 0.06, 9, "#d6c8b4", { ust: "#e9dfd0" });
  const cam = yuz("y", -0.5, -0.5, 0.5, 9, 64);
  const g = ctx.createLinearGradient(cam[3].x, cam[3].y, cam[1].x, cam[1].y);
  g.addColorStop(0, "rgba(214,236,255,0.34)");
  g.addColorStop(1, "rgba(170,210,245,0.2)");
  doldur(ctx, cam, g);
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 1.4;
  for (const [u, k] of [
    [0.15, 0.32],
    [0.55, 0.18],
  ]) {
    const a = P(-0.5 + u, -0.5, 14);
    const b = P(-0.5 + u + k, -0.5, 58);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  kutu(ctx, -0.5, -0.53, 64, 1, 0.06, 4, "#e9dfd0", { ust: "#f7f0e5" });
  kutu(ctx, -0.52, -0.54, 0, 0.05, 0.08, 68, "#cbbda8");
}

const TANIMLAR: Record<MobilyaId, Tanim> = {
  sandalye: { w: 1, d: 1, yukseklik: 64, ciz: (ctx) => sandalyeCiz(ctx, "#6c757d") },
  kitaplik: { w: 1, d: 1, yukseklik: 124, ciz: kitaplikCiz },
  bitki: { w: 1, d: 1, yukseklik: 62, ciz: bitkiCiz },
  "bitki-buyuk": { w: 1, d: 1, yukseklik: 118, ciz: bitkiBuyukCiz },
  koltuk: { w: 1, d: 1, yukseklik: 56, ciz: koltukCiz },
  sehpa: { w: 1, d: 1, yukseklik: 30, ciz: sehpaCiz },
  "toplanti-masasi": { w: 2, d: 1, yukseklik: 54, ciz: toplantiMasasiCiz },
  "toplanti-sandalye": { w: 1, d: 1, yukseklik: 48, ciz: toplantiSandalyeCiz },
  dolap: { w: 1, d: 1, yukseklik: 100, ciz: dolapCiz },
  sunucu: { w: 1, d: 1, yukseklik: 110, ciz: sunucuCiz },
  "tahta-ayak": { w: 1, d: 1, yukseklik: 100, ciz: tahtaAyakCiz },
  tezgah: { w: 1, d: 1, yukseklik: 50, ciz: tezgahCiz },
  "kahve-makinesi": { w: 1, d: 1, yukseklik: 104, ciz: kahveMakinesiCiz },
  buzdolabi: { w: 1, d: 1, yukseklik: 128, ciz: buzdolabiCiz },
  "su-sebili": { w: 1, d: 1, yukseklik: 88, ciz: suSebiliCiz },
  "yuvarlak-masa": { w: 1, d: 1, yukseklik: 56, ciz: yuvarlakMasaCiz },
  tabure: { w: 1, d: 1, yukseklik: 34, ciz: tabureCiz },
  tv: { w: 1, d: 1, yukseklik: 94, ciz: tvCiz },
  puf: { w: 1, d: 1, yukseklik: 32, ciz: (ctx) => pufCiz(ctx, "#ffb703") },
  bilardo: { w: 2, d: 1, yukseklik: 46, ciz: bilardoCiz },
  langirt: { w: 1, d: 1, yukseklik: 52, ciz: langirtCiz },
  lamba: { w: 1, d: 1, yukseklik: 128, ciz: lambaCiz },
};

const PUF_RENK = ["#ffb703", "#fb8500", "#8ecae6", "#ff8fab"];

function tanimEkle(scene: Phaser.Scene, anahtar: string, tanim: Tanim): DokuBilgi {
  const pay = 22;
  const w = (tanim.w + tanim.d) * YARIM_W + pay * 2;
  const ax = tanim.d * YARIM_W + pay;
  const ay = YARIM_H + tanim.yukseklik + pay;
  const h = ay + (tanim.w + tanim.d - 1) * YARIM_H + pay;
  return dokuEkle(scene, anahtar, w, h, ax, ay, tanim.ciz);
}

export function mobilyaDokusu(scene: Phaser.Scene, id: MobilyaId, cesit = 0): string {
  if (id === "puf") {
    const renk = PUF_RENK[cesit % PUF_RENK.length];
    return tanimEkle(scene, `puf-${renk}`, { ...TANIMLAR.puf, ciz: (ctx) => pufCiz(ctx, renk) }).anahtar;
  }
  return tanimEkle(scene, `mobilya-${id}`, TANIMLAR[id]).anahtar;
}

export function masaDokusu(scene: Phaser.Scene, ekip: string): string {
  const renk = EKIP_RENK[ekip] ?? "#8d99ae";
  return tanimEkle(scene, `masa-${ekip}`, { w: 1, d: 1, yukseklik: 74, ciz: (ctx) => masaCiz(ctx, renk) }).anahtar;
}

export function sandalyeDokusu(scene: Phaser.Scene, ekip: string): string {
  const renk = EKIP_RENK[ekip] ?? "#6c757d";
  return tanimEkle(scene, `sandalye-${ekip}`, { w: 1, d: 1, yukseklik: 64, ciz: (ctx) => sandalyeCiz(ctx, renk) }).anahtar;
}

export function bolmeDokusu(scene: Phaser.Scene): string {
  return tanimEkle(scene, "bolme", { w: 1, d: 1, yukseklik: 72, ciz: bolmeCiz }).anahtar;
}
