// Uygulama simgesi (turuncu zemin + beyaz baret) — bağımlılıksız PNG üretimi
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

function png(boyut, piksel) {
  const crc = (buf) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xffffffff; for (const b of buf) r = t[(r ^ b) & 0xff] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
  const parca = (tip, veri) => { const b = Buffer.alloc(8 + veri.length + 4); b.writeUInt32BE(veri.length, 0); b.write(tip, 4); veri.copy(b, 8); b.writeUInt32BE(crc(Buffer.concat([Buffer.from(tip), veri])), 8 + veri.length); return b; };
  const ham = Buffer.alloc((boyut * 4 + 1) * boyut);
  for (let y = 0; y < boyut; y++) { ham[y * (boyut * 4 + 1)] = 0; for (let x = 0; x < boyut; x++) { const [r, g, b, a] = piksel(x / boyut, y / boyut); const o = y * (boyut * 4 + 1) + 1 + x * 4; ham[o] = r; ham[o + 1] = g; ham[o + 2] = b; ham[o + 3] = a; } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(boyut, 0); ihdr.writeUInt32BE(boyut, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), parca("IHDR", ihdr), parca("IDAT", deflateSync(ham)), parca("IEND", Buffer.alloc(0))]);
}
const turuncu = [234, 88, 12, 255], beyaz = [255, 255, 255, 255];
// Baret: kubbe (yarım daire) + siper (yatay bant) + tepe çizgisi
const baret = (x, y, maskable) => {
  const s = maskable ? 0.78 : 1; const cx = 0.5, X = (x - cx) / s + cx, Y = (y - 0.5) / s + 0.5;
  const kubbe = (X - 0.5) ** 2 + (Y - 0.62) ** 2 < 0.27 ** 2 && Y < 0.62;
  const siper = Y >= 0.6 && Y < 0.68 && X > 0.16 && X < 0.84;
  const tepe = Math.abs(X - 0.5) < 0.035 && Y > 0.33 && Y < 0.6;
  return (kubbe && !tepe) || siper ? beyaz : turuncu;
};
for (const [ad, boyut, maskable] of [["ikon-192.png", 192, false], ["ikon-512.png", 512, false], ["ikon-maskable-512.png", 512, true], ["apple-touch-icon.png", 180, false]]) {
  writeFileSync(`public/icons/${ad}`, png(boyut, (x, y) => baret(x, y, maskable)));
}
console.log("✔ public/icons altına simgeler üretildi");
