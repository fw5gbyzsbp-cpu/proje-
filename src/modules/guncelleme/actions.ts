"use server";
import { spawn } from "child_process";
import { existsSync } from "fs";
import { eylem } from "@/lib/eylem";
import { auditLog } from "@/lib/audit";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { macBetigi, ortam } from "./service";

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
