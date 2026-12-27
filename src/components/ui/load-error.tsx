import { RefreshCw } from "lucide-react";

interface LoadErrorProps {
  message: string;
  onRetry: () => void;
  isRetrying?: boolean;
}

/** Échec de chargement, distinct d'une liste vide. */
export function LoadError({ message, onRetry, isRetrying }: LoadErrorProps) {
  return (
    <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-rose-800 text-sm">
      <span>{message}</span>
      <button type="button" onClick={onRetry} disabled={isRetrying} className="btn btn-outline btn-xs">
        <RefreshCw className="w-3.5 h-3.5" />
        Réessayer
      </button>
    </div>
  );
}
