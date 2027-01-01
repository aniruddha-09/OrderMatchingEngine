export type SessionStatus = "pre-open" | "open" | "closed";

export function istParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    weekday: get("weekday"),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    second: Number(get("second")),
    clock: `${get("hour")}:${get("minute")}:${get("second")} IST`,
  };
}

export function marketSession(now = new Date()): { status: SessionStatus; label: string; clock: string } {
  const { weekday, hour, minute, clock } = istParts(now);
  const mins = hour * 60 + minute;
  const weekend = weekday === "Sat" || weekday === "Sun";
  let status: SessionStatus = "closed";
  if (!weekend && mins >= 9 * 60 && mins < 9 * 60 + 15) status = "pre-open";
  else if (!weekend && mins >= 9 * 60 + 15 && mins < 15 * 60 + 30) status = "open";
  const label =
    status === "open" ? "Market open" : status === "pre-open" ? "Pre-open" : "Market closed";
  return { status, label, clock };
}
