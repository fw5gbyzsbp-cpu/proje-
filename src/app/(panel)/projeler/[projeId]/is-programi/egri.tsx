"use client";
import { useState } from "react";

/** Planlanan / gerçekleşen kümülatif ilerleme (S-eğrisi). Tek eksen (%), üzerine gelince değerler. */
const PLAN = "#3b6fb6", GERCEK = "#a87d2e";
type Nokta = { gun: number; plan: number; gercek: number | null };
const tarih = (g: number) => new Date(g * 86_400_000).toLocaleDateString("tr-TR", { day: "2-digit", month: "short", year: "2-digit" });
const yuzde = (v: number) => `%${v.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`;

export function SEgrisi({ noktalar, bugun }: { noktalar: Nokta[]; bugun: number }) {
  const [secili, setSecili] = useState<number | null>(null);
  if (noktalar.length < 2) return <p className="text-sm text-slate-500">Eğri için en az iki tarih gerekir.</p>;
  const W = 720, H = 240, sol = 40, sag = 64, ust = 12, alt = 28;
  const g0 = noktalar[0].gun, g1 = noktalar.at(-1)!.gun;
  const x = (g: number) => sol + ((g - g0) / Math.max(1, g1 - g0)) * (W - sol - sag);
  const y = (v: number) => ust + (1 - v / 100) * (H - ust - alt);
  const yol = (s: { gun: number; v: number }[]) => s.map((p, i) => `${i ? "L" : "M"}${x(p.gun).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const plan = noktalar.map((p) => ({ gun: p.gun, v: p.plan }));
  const gercek = noktalar.filter((p) => p.gercek !== null).map((p) => ({ gun: p.gun, v: p.gercek! }));
  const sonP = plan.at(-1)!, sonG = gercek.at(-1);
  const sec = secili !== null ? noktalar[secili] : null;
  const aylar: number[] = [];
  for (let d = new Date(g0 * 86_400_000); d.getTime() / 86_400_000 <= g1; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
    const g = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 86_400_000);
    if (g >= g0) aylar.push(g);
  }
  const ayAdim = Math.max(1, Math.ceil(aylar.length / 8));

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: PLAN }} />Planlanan</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: GERCEK }} />Gerçekleşen</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Planlanan ve gerçekleşen kümülatif ilerleme"
          onMouseLeave={() => setSecili(null)}
          onMouseMove={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            const gx = ((e.clientX - r.left) / r.width) * W;
            let en = 0;
            noktalar.forEach((p, i) => { if (Math.abs(x(p.gun) - gx) < Math.abs(x(noktalar[en].gun) - gx)) en = i; });
            setSecili(en);
          }}>
          {[0, 25, 50, 75, 100].map((v) => (
            <g key={v}>
              <line x1={sol} x2={W - sag} y1={y(v)} y2={y(v)} stroke="#e2e8f0" strokeWidth={1} />
              <text x={sol - 6} y={y(v) + 4} textAnchor="end" fontSize={10} fill="#64748b">%{v}</text>
            </g>
          ))}
          {aylar.filter((_, i) => i % ayAdim === 0).map((g) => (
            <text key={g} x={x(g)} y={H - 8} textAnchor="middle" fontSize={10} fill="#64748b">{new Date(g * 86_400_000).toLocaleDateString("tr-TR", { month: "short", year: "2-digit" })}</text>
          ))}
          {bugun >= g0 && bugun <= g1 && (
            <g><line x1={x(bugun)} x2={x(bugun)} y1={ust} y2={H - alt} stroke="#94a3b8" strokeDasharray="3 3" /><text x={x(bugun) - 4} y={H - alt - 6} textAnchor="end" fontSize={10} fill="#64748b">bugün</text></g>
          )}
          <path d={yol(plan)} fill="none" stroke={PLAN} strokeWidth={2} strokeLinejoin="round" />
          {gercek.length > 1 && <path d={yol(gercek)} fill="none" stroke={GERCEK} strokeWidth={2} strokeLinejoin="round" />}
          <text x={W - sag + 6} y={y(sonP.v) + 4} fontSize={11} fill="#334155">Plan {yuzde(sonP.v)}</text>
          {sonG && (
            <g>
              <circle cx={x(sonG.gun)} cy={y(sonG.v)} r={4} fill={GERCEK} stroke="#fff" strokeWidth={2} />
              <text x={x(sonG.gun) + 8} y={y(sonG.v) + (Math.abs(y(sonG.v) - y(sonP.v)) < 14 && sonG.gun === sonP.gun ? 16 : 4)} fontSize={11} fill="#334155">{yuzde(sonG.v)}</text>
            </g>
          )}
          {sec && (
            <g pointerEvents="none">
              <line x1={x(sec.gun)} x2={x(sec.gun)} y1={ust} y2={H - alt} stroke="#334155" strokeWidth={1} />
              <circle cx={x(sec.gun)} cy={y(sec.plan)} r={4} fill={PLAN} stroke="#fff" strokeWidth={2} />
              {sec.gercek !== null && <circle cx={x(sec.gun)} cy={y(sec.gercek)} r={4} fill={GERCEK} stroke="#fff" strokeWidth={2} />}
            </g>
          )}
        </svg>
        {sec && (
          <div className="pointer-events-none absolute top-2 rounded-lg bg-white px-3 py-2 text-xs shadow-md ring-1 ring-slate-200" style={{ left: `${Math.min(70, (x(sec.gun) / W) * 100)}%` }}>
            <div className="font-medium text-slate-900">{tarih(sec.gun)}</div>
            <div className="flex items-center gap-1.5 text-slate-700"><span className="size-2 rounded-full" style={{ background: PLAN }} />Planlanan {yuzde(sec.plan)}</div>
            {sec.gercek !== null && <div className="flex items-center gap-1.5 text-slate-700"><span className="size-2 rounded-full" style={{ background: GERCEK }} />Gerçekleşen {yuzde(sec.gercek)}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
