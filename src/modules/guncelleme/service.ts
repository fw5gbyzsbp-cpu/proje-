import "server-only";
import { existsSync, readFileSync } from "fs";
import path from "path";

export const DEPO = "fw5gbyzsbp-cpu/proje-";
export type Ortam = "mac" | "windows" | "sunucu" | "diger";

export function ortam(): Ortam {
  if (process.platform === "darwin") return "mac";
  if (process.platform === "win32") return "windows";
  if (existsSync("/.dockerenv") || process.env.DOSYA_DIZINI === "/veri/depo") return "sunucu";
  return "diger";
}

/** Yüklü sürüm: kurulumun yazdığı SURUM dosyası ("abc1234-202612121553") */
export function yukluSurum(): { kisa: string | null; tam: string | null } {
  try {
    const t = readFileSync(path.join(process.cwd(), "SURUM"), "utf8").trim();
    const kisa = /^[0-9a-f]{7}/.test(t) ? t.slice(0, 7) : null;
    return { kisa, tam: t || null };
  } catch { return { kisa: null, tam: null }; }
}

export interface SonSurum { kisa: string; tarih: string; mesaj: string }
let onbellek: { zaman: number; deger: SonSurum | null } | null = null;

/** GitHub'daki son sürüm (10 dk önbellekli; internet yoksa null) */
export async function sonSurum(): Promise<SonSurum | null> {
  if (onbellek && Date.now() - onbellek.zaman < 10 * 60_000) return onbellek.deger;
  let deger: SonSurum | null = null;
  try {
    const r = await fetch(`https://api.github.com/repos/${DEPO}/commits/main`, { headers: { Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(6000), cache: "no-store" });
    if (r.ok) {
      const j = (await r.json()) as { sha: string; commit: { message: string; committer: { date: string } } };
      deger = { kisa: j.sha.slice(0, 7), tarih: j.commit.committer.date, mesaj: j.commit.message.split("\n")[0].slice(0, 200) };
    }
  } catch { /* internet yok */ }
  onbellek = { zaman: Date.now(), deger };
  return deger;
}

export const macBetigi = () => path.join(process.cwd(), "mac", "guncelle.sh");
