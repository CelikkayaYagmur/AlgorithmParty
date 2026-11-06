"use client";

import { useEffect, useState } from "react";
import type { PublicRoom } from "@shared/types";
import { getSocket } from "./socket";

/** The live list of public rooms, for as long as the component is on screen. */
export function usePublicRooms(): PublicRoom[] | null {
  const [rooms, setRooms] = useState<PublicRoom[] | null>(null);

  useEffect(() => {
    const socket = getSocket();
    // (Re-)subscribe on every connection, so a dropped connection doesn't freeze the list.
    const watch = () => socket.emit("rooms:watch", setRooms);
    socket.on("connect", watch);
    socket.on("rooms:public", setRooms);
    if (socket.connected) watch();
    return () => {
      socket.emit("rooms:unwatch");
      socket.off("connect", watch);
      socket.off("rooms:public", setRooms);
    };
  }, []);

  return rooms;
}
