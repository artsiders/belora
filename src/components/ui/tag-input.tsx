"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { FormInput } from "@/components/pro-dashboard/ui/form-controls";

interface TagInputProps {
  label: string;
  helper?: string;
  placeholder?: string;
  value: string[];
  max: number;
  maxLength: number;
  onChange: (value: string[]) => void;
}

/** Liste de termes courts : Entrée ou virgule pour ajouter, collage d'une liste accepté. */
export function TagInput({ label, helper, placeholder, value, max, maxLength, onChange }: TagInputProps) {
  const [draft, setDraft] = useState("");
  const add = (text: string) => {
    const known = new Set(value.map((v) => v.toLowerCase()));
    const next = [...value];
    for (const part of text.split(/[,;\n]/)) {
      const term = part.trim().slice(0, maxLength);
      if (term.length < 2 || known.has(term.toLowerCase()) || next.length >= max) continue;
      known.add(term.toLowerCase());
      next.push(term);
    }
    setDraft("");
    if (next.length !== value.length) onChange(next);
  };
  return (
    <div className="space-y-3">
      <FormInput
        label={label}
        helper={helper}
        placeholder={placeholder}
        value={draft}
        onChange={(e) => (/[,;]/.test(e.target.value) ? add(e.target.value) : setDraft(e.target.value))}
        onBlur={() => draft && add(draft)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(draft);
          }
        }}
      />
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((term) => (
            <li key={term} className="inline-flex items-center gap-1 ps-3 pe-1 h-8 rounded-lg border border-neutral-200 bg-neutral-50 text-sm text-neutral-800">
              {term}
              <button type="button" aria-label={`Retirer ${term}`} onClick={() => onChange(value.filter((v) => v !== term))} className="p-1 rounded text-neutral-500 hover:text-rose-700 cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
