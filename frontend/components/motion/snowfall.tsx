"use client";

import { useEffect, useRef } from "react";

/**
 * Winter snowfall over the whole website: small round snowballs, six-armed
 * snowflakes, fine powder snow and big soft mist clouds, mixed, falling from the top of the window to the bottom.
 *
 * - It is one canvas fixed over the page that ignores the mouse and touch, so
 *   every link, button and banner underneath works exactly as before.
 * - Each kind is drawn once into a small picture (with a faint cool rim so
 *   white snow still shows on the cream background) and then only copied, so it
 *   stays light on phones.
 * - Fewer flakes on small screens; it stops while the tab is hidden, and does
 *   not run at all for visitors who ask their device for reduced motion.
 * - It switches itself off after SNOW_UNTIL, so nothing has to be removed when
 *   winter ends. Move the date to keep it longer.
 */
const SNOW_UNTIL = "2027-02-01T00:00:00+05:30";

type Look = "ball" | "powder" | "mist" | "crystal";
type Kind = {
  look: Look;
  /** Smallest and largest radius, in CSS pixels. */
  radius: [number, number];
  alpha: [number, number];
  /** Pixels a frame at 60 fps. */
  speed: [number, number];
  /** How far it swings from side to side. */
  sway: [number, number];
  share: number;
};

// Four layers, mixed: round snowballs, six-armed snowflake crystals that turn
// as they fall, fine powder snow, and big soft mist clouds drifting behind.
const KINDS: Kind[] = [
  { look: "ball", radius: [3, 6], alpha: [0.92, 1], speed: [0.7, 1.4], sway: [0.4, 1], share: 0.27 },
  { look: "crystal", radius: [6, 13], alpha: [0.85, 1], speed: [0.5, 1.05], sway: [0.6, 1.4], share: 0.16 },
  { look: "powder", radius: [1.2, 2.2], alpha: [0.8, 1], speed: [0.4, 0.9], sway: [0.3, 0.9], share: 0.41 },
  { look: "mist", radius: [30, 70], alpha: [0.45, 0.7], speed: [0.25, 0.55], sway: [1.2, 2.4], share: 0.16 }
];

type Flake = {
  x: number; y: number; vy: number; sway: number; phase: number; drift: number;
  kind: number; size: number; alpha: number;
  /** Turn, for the crystals. */
  angle: number; spin: number;
};

/** Six arms, each with two pairs of side branches and a tip, like a real snowflake. */
function drawCrystal(ctx: CanvasRenderingContext2D, c: number, r: number) {
  const arm = () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    for (const [at, len] of [[0.45, 0.32], [0.72, 0.22]] as const) {
      ctx.moveTo(0, -r * at);
      ctx.lineTo(-r * len, -r * (at + len * 0.8));
      ctx.moveTo(0, -r * at);
      ctx.lineTo(r * len, -r * (at + len * 0.8));
    }
    ctx.stroke();
  };
  const all = (width: number, colour: string) => {
    ctx.save();
    ctx.translate(c, c);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      arm();
      ctx.rotate(Math.PI / 3);
    }
    ctx.restore();
  };
  // A cool outline under the white, so the flake shows on cream as well.
  all(Math.max(1.6, r * 0.2), "rgba(130, 150, 185, 0.45)");
  all(Math.max(1, r * 0.11), "rgba(255, 255, 255, 1)");
  ctx.fillStyle = "rgba(255, 255, 255, 1)";
  ctx.beginPath();
  ctx.arc(c, c, r * 0.14, 0, Math.PI * 2);
  ctx.fill();
}

/** Drawn once at the kind's largest size, then copied smaller or larger. */
function sprite(kind: Kind, dpr: number): HTMLCanvasElement {
  const r = kind.radius[1];
  const size = Math.ceil((r + 3) * 2 * dpr);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const c = size / dpr / 2;

  if (kind.look === "mist") {
    // A soft cloud that fades to nothing at its edge, faintly cool so it
    // shows on the cream pages as well as on photos.
    const g = ctx.createRadialGradient(c, c, 0, c, c, r);
    g.addColorStop(0, "rgba(255, 255, 255, 0.85)");
    g.addColorStop(0.3, "rgba(232, 239, 250, 0.5)");
    g.addColorStop(0.65, "rgba(218, 228, 244, 0.18)");
    g.addColorStop(1, "rgba(218, 228, 244, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  if (kind.look === "crystal") {
    drawCrystal(ctx, c, r);
    return canvas;
  }

  // A thin cool rim, so white snow still reads on white and cream.
  ctx.fillStyle = "rgba(130, 150, 185, 0.35)";
  ctx.beginPath();
  ctx.arc(c, c + 0.5, r + 0.7, 0, Math.PI * 2);
  ctx.fill();

  if (kind.look === "ball") {
    // A little round ball: lit from the top left, shaded towards the bottom.
    const g = ctx.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.1, c, c, r);
    g.addColorStop(0, "rgba(255, 255, 255, 1)");
    g.addColorStop(0.6, "rgba(246, 249, 255, 1)");
    g.addColorStop(1, "rgba(205, 216, 235, 1)");
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = "rgba(255, 255, 255, 1)";
  }
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}

const between = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo);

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
      const k = KINDS[kind];
      const size = between(k.radius) / k.radius[1];
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -60 - Math.random() * 80,
        vy: between(k.speed),
        sway: between(k.sway),
        phase: Math.random() * Math.PI * 2,
        drift: (Math.random() - 0.35) * 0.25,
        kind,
        size,
        alpha: between(k.alpha),
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.02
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
        if (f.y > height + 60) flakes[i] = make(false);
        else {
          if (f.x < -60) f.x = width + 60;
          if (f.x > width + 60) f.x = -60;
          const img = sprites[f.kind];
          const s = (img.width / dpr) * f.size;
          ctx.globalAlpha = f.alpha;
          if (KINDS[f.kind].look === "crystal") {
            f.angle += f.spin * step;
            ctx.save();
            ctx.translate(f.x, f.y);
            ctx.rotate(f.angle);
            ctx.drawImage(img, -s / 2, -s / 2, s, s);
            ctx.restore();
          } else {
            ctx.drawImage(img, f.x - s / 2, f.y - s / 2, s, s);
          }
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
