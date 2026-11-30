export type MascotState =
  | "idle"
  | "waving"
  | "thinking"
  | "reading"
  | "celebrating"
  | "loading"
  | "error";

export interface MascotEventDetail {
  state: MascotState;
  tip?: string;
  durationMs?: number;
}

const MASCOT_EVENT = "rs:mascot-state";

export function dispatchMascotState(
  state: MascotState,
  tip?: string,
  durationMs: number = 3800
): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(
      new CustomEvent<MascotEventDetail>(MASCOT_EVENT, {
        detail: { state, tip, durationMs },
      })
    );
  } catch {
    // Ignore custom event dispatch failures in non-browser contexts
  }
}

export function subscribeMascotState(
  handler: (detail: MascotEventDetail) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (e: Event) => {
    const custom = e as CustomEvent<MascotEventDetail>;
    if (custom.detail?.state) {
      handler(custom.detail);
    }
  };
  window.addEventListener(MASCOT_EVENT, listener);
  return () => window.removeEventListener(MASCOT_EVENT, listener);
}
