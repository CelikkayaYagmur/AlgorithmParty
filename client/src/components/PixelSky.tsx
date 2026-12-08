"use client";

import { useEffect, useRef } from "react";
import { useTheme, type Theme } from "@/lib/theme";

// The pixel-art scenery behind every page: drifting clouds (and stars in
// dark mode) over the plain page background.
// Only the site's own colours: cream, light blue, steel blue and navy.
// Everything is drawn in code on tiny canvases and scaled up without smoothing.
// Purely decorative: hidden from screen readers and never clickable.

const PX = 4; // one art pixel = 4 screen pixels

/** Small repeatable random generator, so the art looks the same on every visit. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function drawSky(canvas: HTMLCanvasElement, theme: Theme) {
  const w = (canvas.width = Math.ceil(innerWidth / PX));
  const h = (canvas.height = Math.ceil(innerHeight / PX));
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (theme === "dark") {
    const random = seeded(7);
    for (let i = 0; i < (w * h) / 450; i++) {
      const x = Math.floor(random() * w);
      const y = Math.floor(random() ** 1.5 * h * 0.8);
      // Bright stars only beside the content column, so none shine through text.
      const behindContent = Math.abs(x - w / 2) * PX < 520;
      const bright = random() < 0.25;
      ctx.fillStyle = behindContent ? "#12405b" : bright ? "#fdf0d5" : "#4f7d9b";
      ctx.fillRect(x, y, 1, 1);
      if (random() < 0.06) {
        // A few bigger, plus-shaped stars
        ctx.fillRect(x - 1, y, 3, 1);
        ctx.fillRect(x, y - 1, 1, 3);
      }
    }
  }
}

const CLOUD = [
  "..........oooooo............",
  "........oooooooooo..........",
  "...oooooooooooooooo.oooo....",
  "..oooooooooooooooooooooooo..",
  ".oooooooooooooooooooooooooo.",
  "oooooooossssooooooooossssooo",
  ".sssssssssssssssssssssssss..",
];

const CLOUDS = [
  { top: "9%", scale: 1, duration: 190, delay: -20 },
  { top: "24%", scale: 0.75, duration: 260, delay: -150 },
  { top: "5%", scale: 0.75, duration: 230, delay: -185 },
  { top: "38%", scale: 1.25, duration: 170, delay: -95 },
];

export function PixelSky() {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();

  useEffect(() => {
    const draw = () => ref.current && drawSky(ref.current, theme);
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [theme]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <canvas ref={ref} className="pixelated absolute top-0 left-0" style={{ width: "100%", height: "100%" }} />
      {CLOUDS.map((cloud, i) => (
        <svg
          key={i}
          viewBox="0 0 28 7"
          shapeRendering="crispEdges"
          className="pixel-cloud absolute left-0"
          style={{
            top: cloud.top,
            width: 28 * PX * cloud.scale,
            animationDuration: `${cloud.duration}s`,
            animationDelay: `${cloud.delay}s`,
          }}
        >
          {CLOUD.flatMap((row, y) =>
            [...row].map((c, x) =>
              c === "." ? null : (
                <rect key={`${x},${y}`} x={x} y={y} width="1" height="1" fill={c === "o" ? "var(--cloud)" : "var(--cloud-shade)"} />
              ),
            ),
          )}
        </svg>
      ))}
    </div>
  );
}
