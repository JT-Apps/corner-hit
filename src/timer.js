export const TIMER_DURATION_MS = 300000;
export const TIMER_DONE = 0;

export function readTimerDeadline(serialized) {
  if (serialized === "done") return TIMER_DONE;
  if (typeof serialized !== "string") return null;
  const deadline = Number(serialized);
  return Number.isSafeInteger(deadline) && deadline > 0 && String(deadline) === serialized
    ? deadline
    : null;
}

export function toggleTimer(deadline, now) {
  return deadline === null ? now + TIMER_DURATION_MS : null;
}

export function rebaseTimer(deadline, now, elapsed) {
  if (deadline === null || deadline === TIMER_DONE) return deadline;
  return Math.min(now + TIMER_DURATION_MS, deadline + Math.min(0, elapsed));
}

export function timerView(deadline, now) {
  if (deadline === null) return null;
  const seconds = deadline === TIMER_DONE
    ? 0
    : Math.max(0, Math.min(TIMER_DURATION_MS / 1000, Math.ceil((deadline - now) / 1000)));
  if (seconds === 0) return { seconds, text: "DONE", done: true };
  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
  const remainder = String(seconds % 60).padStart(2, "0");
  return { seconds, text: minutes + ":" + remainder, done: false };
}
