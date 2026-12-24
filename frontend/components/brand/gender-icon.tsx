import { GENDERS, type Gender } from "@/lib/gender";

// The three figures share one drawing style, like a signboard: the same head,
// the same shoulders and legs. The child is the same figure, smaller.
const WOMAN = "M9.6 7.4h4.8l3.6 9.6h-3.1v5.6h-2.1V17h-1.6v5.6H9.1V17H6z";
const MAN = "M8.6 7.4h6.8a1.6 1.6 0 0 1 1.6 1.6v6.6h-2.1v7h-2.1v-6.4h-1.6v6.4H9.1v-7H7V9a1.6 1.6 0 0 1 1.6-1.6z";

/** A small standing figure: a woman in a dress, a man, or a child. */
export function GenderIcon({
  gender,
  className = "h-4 w-4",
  faded = false
}: {
  gender: Gender;
  className?: string;
  /** Drawn pale: nothing in the category for this person yet. */
  faded?: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      className={`${className} ${faded ? "opacity-25" : ""}`}
      fill="currentColor"
      viewBox="0 0 24 24"
    >
      {gender === "kids" ? (
        <g transform="translate(4 7.2) scale(0.67)">
          <circle cx="12" cy="3.6" r="2.9" />
          <path d={MAN} />
        </g>
      ) : (
        <>
          <circle cx="12" cy="3.6" r="2.6" />
          <path d={gender === "women" ? WOMAN : MAN} />
        </>
      )}
    </svg>
  );
}

/**
 * Women, men and kids, always all three and always in that order. A figure is
 * drawn alike, each in a square; the read-out names only who the pieces are for. Read out as "For women and men".
 */
export function GenderFigures({ genders, className = "h-4 w-4" }: { genders: Gender[]; className?: string }) {
  const words = GENDERS.filter((item) => genders.includes(item.id)).map((item) => item.label.toLowerCase());
  return (
    <span
      className="inline-flex shrink-0 items-center gap-0.5 text-brand-gold"
      title={words.length ? `For ${words.join(" and ")}` : undefined}
    >
      {/* All three alike, each in its own square, as the shop asked. */}
      {GENDERS.map((item) => (
        <span className="grid place-items-center border border-brand-gold p-px" key={item.id}>
          <GenderIcon className={className} gender={item.id} />
        </span>
      ))}
      {words.length ? <span className="sr-only">For {words.join(" and ")}</span> : null}
    </span>
  );
}
