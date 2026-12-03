import type { Nokta } from "../domain/types";

const YONLER = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export type KenarKapali = (a: Nokta, b: Nokta) => boolean;

const hepsiAcik: KenarKapali = () => false;

export function yolBul(izgara: boolean[][], bas: Nokta, hedef: Nokta, kapali: KenarKapali = hepsiAcik): Nokta[] | null {
  const h = izgara.length;
  const w = izgara[0]?.length ?? 0;
  const icinde = (p: Nokta) => p.x >= 0 && p.y >= 0 && p.x < w && p.y < h;
  if (!icinde(bas) || !icinde(hedef)) {
    return null;
  }
  if (!izgara[bas.y]?.[bas.x] || !izgara[hedef.y]?.[hedef.x]) {
    return null;
  }
  if (bas.x === hedef.x && bas.y === hedef.y) {
    return [{ x: bas.x, y: bas.y }];
  }

  const anahtar = (p: Nokta) => p.y * w + p.x;
  const acik: Nokta[] = [{ x: bas.x, y: bas.y }];
  const geldi = new Map<number, number>();
  const g = new Map<number, number>([[anahtar(bas), 0]]);
  const kapaliDugum = new Set<number>();
  const sezgi = (p: Nokta) => Math.abs(p.x - hedef.x) + Math.abs(p.y - hedef.y);

  while (acik.length > 0) {
    acik.sort((a, b) => g.get(anahtar(a))! + sezgi(a) - (g.get(anahtar(b))! + sezgi(b)));
    const simdiki = acik.shift();
    if (!simdiki) {
      break;
    }
    const k = anahtar(simdiki);
    if (kapaliDugum.has(k)) {
      continue;
    }
    if (simdiki.x === hedef.x && simdiki.y === hedef.y) {
      const yol: Nokta[] = [{ x: simdiki.x, y: simdiki.y }];
      let im = k;
      while (geldi.has(im)) {
        im = geldi.get(im)!;
        yol.push({ x: im % w, y: Math.floor(im / w) });
      }
      yol.reverse();
      return yol;
    }
    kapaliDugum.add(k);
    for (const d of YONLER) {
      const komsu = { x: simdiki.x + d.x, y: simdiki.y + d.y };
      if (!icinde(komsu) || !izgara[komsu.y]?.[komsu.x] || kapali(simdiki, komsu)) {
        continue;
      }
      const kk = anahtar(komsu);
      if (kapaliDugum.has(kk)) {
        continue;
      }
      const yeniG = (g.get(k) ?? 0) + 1;
      if (yeniG >= (g.get(kk) ?? Number.POSITIVE_INFINITY)) {
        continue;
      }
      geldi.set(kk, k);
      g.set(kk, yeniG);
      acik.push(komsu);
    }
  }
  return null;
}

function cizgiAcik(izgara: boolean[][], a: Nokta, b: Nokta, kapali: KenarKapali, yaricap: number): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const boy = Math.hypot(dx, dy);
  if (boy === 0) {
    return true;
  }
  const nx = -dy / boy;
  const ny = dx / boy;
  for (const kay of [-yaricap, 0, yaricap]) {
    const adim = Math.ceil(boy / 0.08);
    let onceki = { x: Math.round(a.x + nx * kay), y: Math.round(a.y + ny * kay) };
    for (let i = 1; i <= adim; i += 1) {
      const t = i / adim;
      const p = { x: Math.round(a.x + dx * t + nx * kay), y: Math.round(a.y + dy * t + ny * kay) };
      if (p.x === onceki.x && p.y === onceki.y) {
        continue;
      }
      if (!izgara[p.y]?.[p.x]) {
        return false;
      }
      if (p.x !== onceki.x && p.y !== onceki.y) {
        const ara1 = { x: p.x, y: onceki.y };
        const ara2 = { x: onceki.x, y: p.y };
        const yol1 = izgara[ara1.y]?.[ara1.x] && !kapali(onceki, ara1) && !kapali(ara1, p);
        const yol2 = izgara[ara2.y]?.[ara2.x] && !kapali(onceki, ara2) && !kapali(ara2, p);
        if (!yol1 || !yol2) {
          return false;
        }
      } else if (kapali(onceki, p)) {
        return false;
      }
      onceki = p;
    }
  }
  return true;
}

export function yoluSadelestir(izgara: boolean[][], yol: Nokta[], kapali: KenarKapali = hepsiAcik): Nokta[] {
  if (yol.length <= 2) {
    return yol.slice();
  }
  const sonuc: Nokta[] = [yol[0]];
  let i = 0;
  while (i < yol.length - 1) {
    let j = yol.length - 1;
    while (j > i + 1 && !cizgiAcik(izgara, yol[i], yol[j], kapali, 0.28)) {
      j -= 1;
    }
    sonuc.push(yol[j]);
    i = j;
  }
  return sonuc;
}
