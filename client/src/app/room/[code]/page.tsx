import { Suspense } from "react";
import Link from "next/link";
import { LeaveRoomIcon } from "@/components/LeaveRoomIcon";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Logo } from "@/components/ui";
import { RoomView } from "./RoomView";

export default function RoomPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8">
      <header className="flex items-center justify-between">
        <Link href="/">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LeaveRoomIcon />
        </div>
      </header>
      {/* The room code is only known at request time, so the room view streams in. */}
      <Suspense fallback={<p className="text-center text-muted">Loading room…</p>}>
        <RoomView />
      </Suspense>
    </main>
  );
}
