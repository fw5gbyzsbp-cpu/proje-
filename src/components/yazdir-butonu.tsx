"use client";
import { Printer } from "lucide-react";
import { butonSinifi } from "./ui";

export function YazdirButonu() {
  return <button type="button" onClick={() => window.print()} className={butonSinifi("ikincil")}><Printer className="size-4" /> Yazdır / PDF</button>;
}
