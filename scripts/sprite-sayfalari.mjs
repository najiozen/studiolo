import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const kok = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const govde = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(govde));
  return Buffer.concat([len, govde, crc]);
}

function pngYaz(dosya, w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y += 1) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength).copy(
      raw,
      y * (w * 4 + 1) + 1,
      y * w * 4,
      (y + 1) * w * 4,
    );
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const imza = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    imza,
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  fs.writeFileSync(dosya, png);
}

function tuval(w, h) {
  const data = new Uint8Array(w * h * 4);
  return {
    w,
    h,
    data,
    koy(x, y, renk) {
      const px = Math.round(x);
      const py = Math.round(y);
      if (px < 0 || py < 0 || px >= w || py >= h) {
        return;
      }
      const i = (py * w + px) * 4;
      data[i] = renk[0];
      data[i + 1] = renk[1];
      data[i + 2] = renk[2];
      data[i + 3] = renk[3];
    },
  };
}

function elips(img, cx, cy, rx, ry, renk) {
  for (let y = -ry; y <= ry; y += 1) {
    for (let x = -rx; x <= rx; x += 1) {
      if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) {
        img.koy(cx + x, cy + y, renk);
      }
    }
  }
}

function dikdortgen(img, x, y, w, h, renk) {
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      img.koy(x + i, y + j, renk);
    }
  }
}

const kadro = JSON.parse(fs.readFileSync(path.join(kok, "sirket", "kadrolar.json"), "utf8"));

const ikon = tuval(512, 512);
elips(ikon, 256, 250, 150, 80, [215, 176, 138, 255]);
elips(ikon, 256, 220, 46, 50, [224, 179, 148, 255]);
elips(ikon, 256, 196, 50, 28, [43, 33, 24, 255]);
dikdortgen(ikon, 214, 250, 84, 70, [61, 68, 80, 255]);
pngYaz(path.join(kok, "src-tauri", "app-icon.png"), 512, 512, ikon.data);

const ekipAd = {
  yonetim: "Yönetim",
  urun: "Ürün",
  gelistirme: "Geliştirme",
  kalite: "Kalite",
};
for (const kisi of kadro) {
  const dosya = path.join(kok, "sirket", "calisanlar", kisi.id, "defter.md");
  fs.mkdirSync(path.dirname(dosya), { recursive: true });
  const metin = `# Defter

## Kimlik

Ad: ${kisi.ad}
Rol: ${kisi.rol}
Ekip: ${ekipAd[kisi.ekip]}
Kayıt: ${kisi.id}
Görünüş: ${kisi.gorunum}

## Şu anki görev

## Kararlar

## Değişen dosyalar

## Yarım kalan

## Sonraki adım

## Beklenen
`;
  if (!fs.existsSync(dosya)) {
    fs.writeFileSync(dosya, metin, "utf8");
  }
}

console.log(`Uygulama ikonu ve ${kadro.length} defter hazır`);
