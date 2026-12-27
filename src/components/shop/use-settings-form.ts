"use client";

import { useEffect, useMemo, useState } from "react";
import type { ZodType } from "zod";

/** Brouillon d'un écran de réglages : modifications en attente, erreurs (schéma du serveur) et garde de sortie. */
export function useSettingsForm<T extends object>(saved: T, schema: ZodType<T>) {
  const [form, setForm] = useState(saved);
  const isDirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);
  const errors = useMemo(() => {
    const result = schema.safeParse(form);
    const map: Record<string, string> = {};
    if (!result.success) for (const i of result.error.issues) map[i.path.join(".")] ??= i.message;
    return map;
  }, [form, schema]);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  const set = <K extends keyof T>(key: K, value: T[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  return { form, set, isDirty, errors, errorCount: Object.keys(errors).length, reset: () => setForm(saved) };
}
