import { GENDERS, type Gender } from "@/lib/gender";

/** A small standing figure, like a signboard: a woman in a dress, a man, or a child. */
export function GenderIcon({ gender, className = "h-4 w-4" }: { gender: Gender; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} fill="currentColor" viewBox="0 0 24 24">
      {gender === "women" ? (
        <>
          <circle cx="12" cy="3.6" r="2.6" />
          <path d="M9.6 7.4h4.8l3.6 9.6h-3.1v5.6h-2.1V17h-1.6v5.6H9.1V17H6z" />
        </>
      ) : gender === "men" ? (
        <>
          <circle cx="12" cy="3.6" r="2.6" />
          <path d="M8.6 7.4h6.8a1.6 1.6 0 0 1 1.6 1.6v6.6h-2.1v7h-2.1v-6.4h-1.6v6.4H9.1v-7H7V9a1.6 1.6 0 0 1 1.6-1.6z" />
        </>
      ) : (
        <>
          <circle cx="12" cy="7.4" r="2.2" />
          <path d="M9.9 10.4h4.2a1.3 1.3 0 0 1 1.3 1.3v4.4h-1.7v5.5H12.1v-4.6h-.2v4.6h-1.6v-5.5H8.6v-4.4a1.3 1.3 0 0 1 1.3-1.3z" />
        </>
      )}
    </svg>
  );
}

/** The figures for whoever a category's pieces are for, read out as "For women and men". */
export function GenderFigures({ genders, className = "h-4 w-4" }: { genders: Gender[]; className?: string }) {
  if (genders.length === 0) return null;
  const words = GENDERS.filter((item) => genders.includes(item.id)).map((item) => item.label.toLowerCase());
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 text-brand-gold" title={`For ${words.join(" and ")}`}>
      {GENDERS.filter((item) => genders.includes(item.id)).map((item) => (
        <GenderIcon className={className} gender={item.id} key={item.id} />
      ))}
      <span className="sr-only">For {words.join(" and ")}</span>
    </span>
  );
}
