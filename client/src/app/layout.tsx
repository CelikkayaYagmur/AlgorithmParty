import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MazeFooter } from "@/components/MazeFooter";
import { RoomProvider } from "@/lib/room-context";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AlgorithmParty",
  description: "A party game of algorithmic puzzles to play with friends.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <RoomProvider>{children}</RoomProvider>
        <MazeFooter />
      </body>
    </html>
  );
}
