"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { IMAGE_TYPES, MAX_IMAGE_BYTES, mediaUrl } from "@/modules/media/limits";

interface ImageUploaderProps {
  value: string[];
  onChange: (update: (ids: string[]) => string[]) => void;
  max: number;
  onUploadingChange?: (uploading: boolean) => void;
}

interface Pending {
  key: string;
  preview: string;
}

/** Photos d'une fiche : glisser-déposer, aperçu immédiat, ordre et suppression. La première est la principale. */
export function ImageUploader({ value, onChange, max, onUploadingChange }: ImageUploaderProps) {
  const inputId = useId();
  const [pending, setPending] = useState<Pending[]>([]);
  // Photos envoyées pendant cette saisie : on garde l'image locale, sans attendre celle du serveur
  const [local, setLocal] = useState<Record<string, string>>({});
  const [isDragging, setIsDragging] = useState(false);
  const previews = useRef(new Set<string>());
  const free = max - value.length - pending.length;

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  useEffect(() => onUploadingChange?.(pending.length > 0), [pending.length, onUploadingChange]);

  const upload = async (file: File) => {
    const preview = URL.createObjectURL(file);
    previews.current.add(preview);
    const key = preview;
    setPending((p) => [...p, { key, preview }]);
    try {
      const form = new FormData();
      form.set("file", file);
      const { data } = await apiClient.post<{ image: { id: string } }>("/pro/media", form, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 60_000,
      });
      setLocal((l) => ({ ...l, [data.image.id]: preview }));
      onChange((ids) => [...ids, data.image.id]);
    } catch (err) {
      URL.revokeObjectURL(preview);
      previews.current.delete(preview);
      toast.error(`${file.name} : ${(err as ApiErrorResponse).error}`);
    } finally {
      setPending((p) => p.filter((x) => x.key !== key));
    }
  };

  const addFiles = (files: FileList | null) => {
    const valid = Array.from(files ?? []).filter((f) => {
      if (!IMAGE_TYPES.includes(f.type)) toast.error(`${f.name} : format non accepté. Utilisez JPG, PNG ou WebP.`);
      else if (f.size > MAX_IMAGE_BYTES) toast.error(`${f.name} : 5 Mo maximum.`);
      else return true;
      return false;
    });
    if (valid.length > free) toast.error(`${max} photos maximum.`);
    valid.slice(0, Math.max(0, free)).forEach(upload);
  };

  return (
    <div className="space-y-3">
      {(value.length > 0 || pending.length > 0) && (
        <ul className="grid grid-cols-3 sm:grid-cols-4 gap-3">
          {value.map((id, index) => (
            <li key={id} className="space-y-1.5">
              <div className="relative aspect-square rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100">
                <Image src={local[id] ?? mediaUrl(id)} unoptimized={id in local} alt={`Photo ${index + 1}`} fill sizes="160px" className="object-cover" />
              </div>
              <div className="flex items-center justify-between">
                {index === 0 ? (
                  <span className="text-sm text-neutral-500">Principale</span>
                ) : (
                  <button
                    type="button"
                    aria-label={`Avancer la photo ${index + 1}`}
                    onClick={() =>
                      onChange((ids) => {
                        const next = [...ids];
                        [next[index - 1], next[index]] = [next[index], next[index - 1]];
                        return next;
                      })
                    }
                    className="p-1 rounded text-neutral-500 hover:text-neutral-950 hover:bg-neutral-100 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Supprimer la photo ${index + 1}`}
                  onClick={() => onChange((ids) => ids.filter((x) => x !== id))}
                  className="p-1 rounded text-neutral-500 hover:text-rose-700 hover:bg-neutral-100 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </li>
          ))}
          {pending.map((p) => (
            <li key={p.key} className="relative aspect-square rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100">
              <Image src={p.preview} alt="Envoi en cours" fill unoptimized className="object-cover opacity-50" />
              <Loader2 className="absolute inset-0 m-auto w-5 h-5 text-neutral-700 animate-spin" aria-hidden />
            </li>
          ))}
        </ul>
      )}

      {free > 0 && (
        <label
          htmlFor={inputId}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            addFiles(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center gap-1.5 p-6 rounded-xl border-2 border-dashed text-center cursor-pointer transition-colors focus-within:border-primary-600 ${
            isDragging ? "border-primary-600 bg-primary-50" : "border-neutral-300 hover:border-neutral-400 bg-white"
          }`}
        >
          <ImagePlus className="w-6 h-6 text-neutral-500" aria-hidden />
          <span className="text-sm font-semibold text-neutral-900">
            {isDragging ? "Déposez vos photos ici" : "Glissez vos photos ou parcourez vos fichiers"}
          </span>
          <span className="text-sm text-neutral-500">
            JPG, PNG ou WebP · 5 Mo par photo · {free} emplacement{free > 1 ? "s" : ""} libre{free > 1 ? "s" : ""}
          </span>
          <input
            id={inputId}
            type="file"
            multiple
            accept={IMAGE_TYPES.join(",")}
            className="sr-only"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      )}
    </div>
  );
}
