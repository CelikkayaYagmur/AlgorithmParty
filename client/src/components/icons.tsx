// Small pixel-art icons used instead of emoji or symbol characters.
// Each is a bitmap: "#" is a filled pixel in the current text colour.

function PixelIcon({ rows, className }: { rows: string[]; className: string }) {
  return (
    <svg viewBox={`0 0 ${rows[0]!.length} ${rows.length}`} className={className} fill="currentColor" shapeRendering="crispEdges" aria-hidden>
      {rows.flatMap((row, y) =>
        [...row].map((c, x) => (c === "#" ? <rect key={`${x},${y}`} x={x} y={y} width="1" height="1" /> : null)),
      )}
    </svg>
  );
}

const CHECK = ["........", ".......#", "......##", "#....##.", "##..##..", ".####...", "..##....", "........"];
const CROSS = ["........", ".##..##.", "..####..", "...##...", "...##...", "..####..", ".##..##.", "........"];
const SUN = [
  ".....#.....",
  ".#...#...#.",
  "...........",
  "....###....",
  "...#####...",
  "##.#####.##",
  "...#####...",
  "....###....",
  "...........",
  ".#...#...#.",
  ".....#.....",
];
const MOON = [
  "...####....",
  "..###......",
  ".###.......",
  "####.......",
  "####.......",
  "####.......",
  "#####.....#",
  ".#####...##",
  ".#########.",
  "..#######..",
  "....###....",
];
// Door with an arrow pointing out
const EXIT = [
  "#####......",
  "#..........",
  "#......#...",
  "#......##..",
  "#..#######.",
  "#..########",
  "#..#######.",
  "#......##..",
  "#......#...",
  "#..........",
  "#####......",
];

type IconProps = { className?: string };
export const CheckIcon = ({ className = "size-4" }: IconProps) => <PixelIcon rows={CHECK} className={className} />;
export const CrossIcon = ({ className = "size-4" }: IconProps) => <PixelIcon rows={CROSS} className={className} />;
export const SunIcon = ({ className = "size-[22px]" }: IconProps) => <PixelIcon rows={SUN} className={className} />;
export const MoonIcon = ({ className = "size-[22px]" }: IconProps) => <PixelIcon rows={MOON} className={className} />;
export const ExitIcon = ({ className = "size-[22px]" }: IconProps) => <PixelIcon rows={EXIT} className={className} />;
