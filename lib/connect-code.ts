export function normalizeConnectCode(code: string | null | undefined): string {
  return (code || "").trim().toUpperCase();
}

export function isValidConnectCode(code: string, kind: "agent" | "lender"): boolean {
  const value = normalizeConnectCode(code);
  if (!value) return false;
  if (kind === "agent") return /^HW-AGT-\d{4}$/.test(value);
  return /^HW-LND-\d{4}$/.test(value);
}

export function connectCodeError(kind: "agent" | "lender"): string {
  return kind === "agent"
    ? "Enter a valid agent ID like HW-AGT-0000."
    : "Enter a valid lender ID like HW-LND-0000.";
}
