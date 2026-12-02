"use client";

import { useSyncExternalStore } from "react";
import { cs } from "@/lib/i18n/cs";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

const getSnapshot = (): boolean => navigator.onLine;
// Na serveru se předpokládá online, klient si stav dočte po hydrataci.
const getServerSnapshot = (): boolean => true;

/** Stav připojení: tečka + text (ne jen barva), oznamuje se čtečkám. */
export function OnlineStatus() {
  const online = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-paper"
    >
      <span
        aria-hidden="true"
        className={online ? "size-3 rounded-pill bg-success" : "size-3 rounded-pill bg-danger"}
      />
      {online ? cs.scanner.online : cs.scanner.offline}
    </span>
  );
}
