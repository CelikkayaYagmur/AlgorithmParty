import type { Metadata } from "next";
import { Geist_Mono, Jersey_10 } from "next/font/google";
import { MazeFooter } from "@/components/MazeFooter";
import { PixelSky } from "@/components/PixelSky";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { RoomProvider } from "@/lib/room-context";
import "./globals.css";

// Room codes use the mono font: pixel letters such as U and W are too easy to mix up.
// Headings, buttons and numbers. Body text and code stay in the plainer mono font.
const jersey = Jersey_10({
  variable: "--font-jersey",
  weight: "400",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: "AlgorithmParty",
  description: "A party game of algorithmic puzzles to play with friends.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${jersey.variable} ${geistMono.variable} h-full antialiased`}
      // The boot script sets data-theme before React loads.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <PixelSky />
        <RoomProvider>{children}</RoomProvider>
        <MazeFooter />
      </body>
    </html>
  );
}
