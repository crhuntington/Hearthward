export const MIN_PASSWORD_LENGTH = 12;

export type PasswordCheck = {
  id: string;
  label: string;
  ok: boolean;
};

export function passwordChecks(password: string, confirm?: string): PasswordCheck[] {
  const checks: PasswordCheck[] = [
    { id: "length", label: `At least ${MIN_PASSWORD_LENGTH} characters`, ok: password.length >= MIN_PASSWORD_LENGTH },
    { id: "letter", label: "Contains a letter", ok: /[A-Za-z]/.test(password) },
    { id: "numberOrSymbol", label: "Contains a number or symbol", ok: /\d/.test(password) || /[^A-Za-z0-9]/.test(password) },
  ];
  if (confirm !== undefined) {
    checks.push({ id: "match", label: "Passwords match", ok: password.length > 0 && password === confirm });
  }
  return checks;
}

export function passwordScore(password: string): number {
  let score = 0;
  if (password.length >= MIN_PASSWORD_LENGTH) score += 1;
  if (/[A-Za-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 16) score += 1;
  return score;
}

export function passwordMeetsMinimum(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
