import { Trash2 } from "lucide-react";
import type { EylemSonucu } from "@/lib/eylem";
import { EylemFormu } from "./form";

export function SilButonu({ eylem, id, onay }: { eylem: (o: EylemSonucu, fd: FormData) => Promise<EylemSonucu>; id: string; onay: string }) {
  return (
    <EylemFormu eylem={eylem} onay={onay} mesajGizle className="inline">
      <input type="hidden" name="id" value={id} />
      <button className="rounded p-1.5 hover:bg-slate-100" title="Sil" aria-label="Sil"><Trash2 className="size-3.5 text-red-600" /></button>
    </EylemFormu>
  );
}
