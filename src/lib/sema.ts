import { z } from "zod";
import { normalizeSayi } from "./para";

/** Formdan gelen sayısal metin → normalize edilmiş string (Decimal için) */
export const sayi = (opt: { min?: number; max?: number; mesaj?: string } = {}) =>
  z
    .string({ required_error: opt.mesaj ?? "Zorunlu alan." })
    .transform((s) => normalizeSayi(s))
    .refine((s) => /^-?\d+(\.\d+)?$/.test(s), "Geçerli bir sayı girin.")
    .refine((s) => opt.min === undefined || Number(s) >= opt.min, `En az ${opt.min} olmalı.`)
    .refine((s) => opt.max === undefined || Number(s) <= opt.max, `En fazla ${opt.max} olmalı.`);

export const opsSayi = (opt: { min?: number; max?: number } = {}) => sayi(opt).optional();

export const metin = (ad = "Bu alan") => z.string({ required_error: `${ad} zorunlu.` }).min(1, `${ad} zorunlu.`);
export const opsMetin = z.string().optional();
export const uuid = z.string().uuid("Geçersiz seçim.");
export const opsUuid = z.string().uuid().optional();
export const tarih = z.string({ required_error: "Tarih zorunlu." }).regex(/^\d{4}-\d{2}-\d{2}$/, "Geçersiz tarih.");
export const opsTarih = tarih.optional();
export const onayKutusu = z.string().optional().transform((v) => v === "on" || v === "true");

/** "2026-11-29" → UTC gece yarısı (Prisma @db.Date için) */
export const tarihDate = (s: string) => new Date(`${s}T00:00:00.000Z`);
