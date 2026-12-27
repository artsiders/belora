export interface SectionText {
  title: string;
  accent: string;
  text: string;
}

/** Titre en deux temps : la fin est en prune. */
export function AccentTitle({ title, accent, className = "block sm:inline text-primary-600 font-bold" }: { title: string; accent: string; className?: string }) {
  return (
    <>
      {title} {accent && <span className={className}>{accent}</span>}
    </>
  );
}
