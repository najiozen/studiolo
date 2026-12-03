import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { kadroyuCoz } from "../domain/types.ts";
import { aktiviteAta } from "../people/atama.ts";
import { kenarKapali, katPlaniniKur, yurunurIzgarasi } from "./plan.ts";
import { yolBul, yoluSadelestir } from "./pathfinding.ts";

const kadro = kadroyuCoz(
  JSON.parse(readFileSync(new URL("../../sirket/kadrolar.json", import.meta.url), "utf8")),
);
const kat = katPlaniniKur(kadro.map((kisi) => ({ id: kisi.id, x: kisi.masa.x, y: kisi.masa.y })));
const izgara = yurunurIzgarasi(kat);
const kapali = (a: { x: number; y: number }, b: { x: number; y: number }) => kenarKapali(kat, a, b);

test("sekiz masa geçilmez, oturakları yürünebilir", () => {
  assert.equal(kat.masalar.length, 8);
  for (const masa of kat.masalar) {
    assert.equal(izgara[masa.y]?.[masa.x], false);
    assert.equal(izgara[masa.yaklasim.y]?.[masa.yaklasim.x], true);
  }
});

test("başlangıçlar ve yuvalar yürünebilir ve tekil", () => {
  assert.equal(kat.baslangic.length, 8);
  const gorulen = new Set<string>();
  for (const yer of [...kat.baslangic, ...kat.yuvalar]) {
    const anahtar = `${yer.x},${yer.y}`;
    assert.equal(gorulen.has(anahtar), false, anahtar);
    gorulen.add(anahtar);
    assert.equal(izgara[yer.y]?.[yer.x], true, anahtar);
  }
});

test("bölmeler kapı dışında geçilmez", () => {
  assert.equal(kapali({ x: 2, y: 6 }, { x: 2, y: 7 }), true);
  assert.equal(kapali({ x: 3, y: 6 }, { x: 3, y: 7 }), false);
  assert.equal(kapali({ x: 6, y: 2 }, { x: 7, y: 2 }), true);
});

test("herkes yuvasına ve masasına ulaşır, sadeleşen yol duvardan geçmez", () => {
  const atama = aktiviteAta(kadro.length, kat.yuvalar);
  kadro.forEach((kisi, indeks) => {
    const bas = kat.baslangic[indeks];
    const yuva = atama[indeks]?.yuva;
    assert.ok(bas && yuva);
    const ilkYol = yolBul(izgara, bas, yuva, kapali);
    assert.ok(ilkYol && ilkYol.length > 1, kisi.id);
    const masa = kat.masalar.find((aday) => aday.kimlik === kisi.id);
    assert.ok(masa);
    const masaYolu = yolBul(izgara, yuva, masa.yaklasim, kapali);
    assert.ok(masaYolu && masaYolu.length > 1, kisi.id);
    const sade = yoluSadelestir(izgara, masaYolu, kapali);
    assert.ok(sade.length >= 2 && sade.length <= masaYolu.length);
    assert.deepEqual(sade[sade.length - 1], masa.yaklasim);
  });
});
