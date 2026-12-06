"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type Announcement = { text: string; href?: string };

/**
 * The dark strip above the header: one message at a time, turning every few
 * seconds. With a single message there is nothing to turn, so no arrows.
 */
export function AnnouncementBar({ messages }: { messages: Announcement[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = messages.length;
  const current = messages[count > 0 ? index % count : 0];

  useEffect(() => {
    if (count < 2 || paused) return;
    const timer = setInterval(() => setIndex((value) => (value + 1) % count), 4500);
    return () => clearInterval(timer);
  }, [count, paused]);

  if (!current) return null;

  const step = (by: number) => setIndex((value) => (value + by + count) % count);
  const arrow =
    "grid h-8 w-8 shrink-0 place-items-center text-[#D4AF37] transition hover:text-white";

  return (
    <div
      aria-live="off"
      className="flex h-9 items-center justify-center gap-2 bg-[#18181B] px-2"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {count > 1 && (
        <button aria-label="Previous message" className={arrow} onClick={() => step(-1)} type="button">
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}

      <p className="min-w-0 flex-1 truncate text-center text-[0.7rem] font-semibold tracking-wide text-[#D4AF37] sm:max-w-xl sm:flex-none sm:text-xs">
        {current.href ? (
          <Link className="hover:text-white" href={current.href}>
            {current.text}
          </Link>
        ) : (
          current.text
        )}
      </p>

      {count > 1 && (
        <button aria-label="Next message" className={arrow} onClick={() => step(1)} type="button">
          <ChevronRight className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
