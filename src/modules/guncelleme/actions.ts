"use server";
import { spawn } from "child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync, chmodSync } from "fs";
import path from "path";
import { revalidatePath } from "next/cache";
import { eylem } from "@/lib/eylem";
import { auditLog } from "@/lib/audit";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { anahtarDosyasi, DEPO, macBetigi, onbellegiTemizle, ortam } from "./service";

/** Mac: güncelleme betiğini arka planda başlatır; Kalibre kısa süre sonra yeni sürümle yeniden açılır */
export async function guncellemeBaslat() {
  return eylem(async () => {
    const u = await islemYetkisi("ayar:yonet", { lisansHaric: true });
    if (ortam() !== "mac") throw new IslemHatasi("Otomatik güncelleme yalnızca Mac uygulamasında çalışır. Bu bilgisayar için aşağıdaki adımları izleyin.");
    const betik = macBetigi();
    if (!existsSync(betik)) throw new IslemHatasi("Güncelleme dosyası bulunamadı. Bu sefer Terminal'deki komutu kullanın.");
    const c = spawn("/bin/bash", [betik], { detached: true, stdio: "ignore", env: process.env });
    c.unref();
    await auditLog({ userId: u.id, varlik: "Guncelleme", varlikId: u.id, islem: "UPDATE", sonraki: { baslatildi: new Date().toISOString() } });
    return "Güncelleme başladı. Yeni sürüm indiriliyor; Kalibre birkaç dakika içinde kendini kurup yeniden açılacak. Bu sırada kayıt girmeyin.";
  });
}

/** GitHub salt okunur anahtarını bu bilgisayara kaydeder (depo gizli olduğu için gerekli). Boş gönderilirse siler. */
export async function guncellemeAnahtariKaydet(_: unknown, form: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("ayar:yonet", { lisansHaric: true });
    if (ortam() === "sunucu") throw new IslemHatasi("Sunucuda anahtar burada değil, sunucunun git ayarında tutulur.");
    const anahtar = String(form.get("anahtar") ?? "").trim();
    const dosya = anahtarDosyasi();
    if (!anahtar) {
      rmSync(dosya, { force: true });
      onbellegiTemizle(); revalidatePath("/yonetim/guncelleme");
      await auditLog({ userId: u.id, varlik: "Guncelleme", varlikId: u.id, islem: "DELETE", sonraki: { anahtar: "silindi" } });
      return "Anahtar silindi.";
    }
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(anahtar)) throw new IslemHatasi("Bu bir GitHub anahtarına benzemiyor. 'github_pat_' ile başlamalı.");
    const r = await fetch(`https://api.github.com/repos/${DEPO}/commits/main`, { headers: { Accept: "application/vnd.github.sha", Authorization: `Bearer ${anahtar}` }, signal: AbortSignal.timeout(8000), cache: "no-store" }).catch(() => null);
    if (!r) throw new IslemHatasi("GitHub'a ulaşılamadı. İnternet bağlantısını kontrol edin.");
    if (!r.ok) throw new IslemHatasi(`Anahtar kabul edilmedi (GitHub yanıtı ${r.status}). Anahtarın 'proje-' deposuna 'Contents: Read-only' izniyle verildiğini kontrol edin.`);
    mkdirSync(path.dirname(dosya), { recursive: true });
    writeFileSync(dosya, anahtar + "\n", { mode: 0o600 });
    try { chmodSync(dosya, 0o600); } catch { /* windows */ }
    onbellegiTemizle(); revalidatePath("/yonetim/guncelleme");
    await auditLog({ userId: u.id, varlik: "Guncelleme", varlikId: u.id, islem: "UPDATE", sonraki: { anahtar: "kaydedildi" } });
    return "Anahtar kaydedildi ve doğrulandı. Artık güncelleme yapabilirsiniz.";
  });
}
