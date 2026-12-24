import type { Gender } from "@/lib/gender";

/** The ♀ / ♂ signs, drawn in the same thin line as the header's other icons. */
export function GenderIcon({ gender, className = "h-4 w-4" }: { gender: Gender; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.8}
      viewBox="0 0 24 24"
    >
      {gender === "men" ? (
        <>
          <circle cx="10" cy="14" r="5.5" />
          <path d="M14 10l6-6M15 4h5v5" />
        </>
      ) : gender === "women" ? (
        <>
          <circle cx="12" cy="9" r="5.5" />
          <path d="M12 14.5V22M8.5 18.5h7" />
        </>
      ) : (
        <>
          <circle cx="12" cy="7" r="3" />
          <path d="M8 21v-5l-2-3 3-2h6l3 2-2 3v5" />
        </>
      )}
    </svg>
  );
}
