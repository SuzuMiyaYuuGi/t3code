import { create } from "zustand";

export type SnoozeChoice = { readonly snoozedUntil: string };
/** A retry or mute reuses the snooze picker with its own copy. */
export type CustomSnoozeKind = "snooze" | "retry" | "mute";
type Request = {
  readonly kind: CustomSnoozeKind;
  readonly resolve: (choice: SnoozeChoice | null) => void;
};

export const useCustomSnoozeRequest = create<{ request: Request | null }>(() => ({
  request: null,
}));

export function requestCustomSnooze(
  kind: CustomSnoozeKind = "snooze",
): Promise<SnoozeChoice | null> {
  useCustomSnoozeRequest.getState().request?.resolve(null);
  return new Promise((resolve) => useCustomSnoozeRequest.setState({ request: { kind, resolve } }));
}

export function finishCustomSnooze(choice: SnoozeChoice | null) {
  const request = useCustomSnoozeRequest.getState().request;
  useCustomSnoozeRequest.setState({ request: null });
  request?.resolve(choice);
}
