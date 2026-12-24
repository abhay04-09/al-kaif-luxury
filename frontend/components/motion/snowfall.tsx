"use client";

import { useEffect, useRef } from "react";

/**
 * Winter snowfall over the whole website: small round snowballs with a soft
 * mist of blurred flakes, falling from the top of the window to the bottom.
 *
 * - It is one canvas fixed over the page that ignores the mouse and touch, so
 *   every link, button and banner underneath works exactly as before.
 * - Each flake size is drawn once into a small picture (with a faint shadow so
 *   white snow still shows on the cream background) and then only copied, so it
 *   stays light on phones.
 * - Fewer flakes on small screens; it stops while the tab is hidden, and does
 *   not run at all for visitors who ask their device for reduced motion.
 * - It switches itself off after SNOW_UNTIL, so nothing has to be removed when
 *   winter ends. Move the date to keep it longer.
 */
const SNOW_UNTIL = "2027-02-01T00:00:00+05:30";

type Kind = { radius: number; alpha: number; blur: number; share: number; speed: [number, number] };

// Small crisp snowballs, softer medium flakes, and a few large blurred ones for the mist.
const KINDS: Kind[] = [
  { radius: 1.6, alpha: 0.95, blur: 0, share: 0.42, speed: [0.45, 0.9] },
  { radius: 2.6, alpha: 0.92, blur: 0.5, share: 0.3, speed: [0.6, 1.1] },
  { radius: 4, alpha: 0.75, blur: 1.6, share: 0.18, speed: [0.75, 1.3] },
  { radius: 8, alpha: 0.42, blur: 5, share: 0.1, speed: [0.9, 1.5] }
];

type Flake = { x: number; y: number; vy: number; sway: number; phase: number; drift: number; kind: number };

function sprite(kind: Kind, dpr: number): HTMLCanvasElement {
  const pad = Math.ceil(kind.blur * 3 + 4);
  const size = Math.ceil((kind.radius + pad) * 2 * dpr);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const c = size / dpr / 2;
  if (kind.blur > 0) ctx.filter = `blur(${kind.blur}px)`;
  // A faint cool shadow first, so the flake reads on white and cream.
  ctx.fillStyle = "rgba(150, 170, 200, 0.28)";
  ctx.beginPath();
  ctx.arc(c, c + 0.4, kind.radius + 0.6, 0, Math.PI * 2);
  ctx.fill();
  const glow = ctx.createRadialGradient(c, c, 0, c, c, kind.radius);
  glow.addColorStop(0, "rgba(255, 255, 255, 1)");
  glow.addColorStop(0.7, "rgba(255, 255, 255, 0.95)");
  glow.addColorStop(1, "rgba(255, 255, 255, 0.6)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c, c, kind.radius, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}

export function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (Date.now() >= Date.parse(SNOW_UNTIL)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const sprites = KINDS.map((k) => sprite(k, dpr));
    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];

    const pickKind = () => {
      let r = Math.random();
      for (let i = 0; i < KINDS.length; i++) {
        r -= KINDS[i].share;
        if (r <= 0) return i;
      }
      return 0;
    };
    const make = (anywhere: boolean): Flake => {
      const kind = pickKind();
      const [lo, hi] = KINDS[kind].speed;
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -20 - Math.random() * 60,
        vy: lo + Math.random() * (hi - lo),
        sway: 0.3 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        drift: (Math.random() - 0.35) * 0.25,
        kind
      };
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // About one flake per 7,500 px² of window: ~45 on a phone, ~170 on a laptop.
      const count = Math.round(Math.min(220, Math.max(40, (width * height) / 7500)));
      flakes = flakes.slice(0, count);
      while (flakes.length < count) flakes.push(make(true));
    };
    resize();
    window.addEventListener("resize", resize);

    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // Steady speed whatever the screen's refresh rate; a long pause is not a jump.
      const step = Math.min(3, (now - last) / 16.67);
      last = now;
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.phase += 0.012 * step;
        f.y += f.vy * step;
        f.x += (Math.sin(f.phase) * f.sway * 0.35 + f.drift) * step;
        if (f.y > height + 20) flakes[i] = make(false);
        else {
          if (f.x < -20) f.x = width + 20;
          if (f.x > width + 20) f.x = -20;
          const img = sprites[f.kind];
          const s = img.width / dpr;
          ctx.globalAlpha = KINDS[f.kind].alpha;
          ctx.drawImage(img, f.x - s / 2, f.y - s / 2, s, s);
        }
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[55] h-full w-full"
      ref={canvasRef}
    />
  );
}
