/** Public support / auth sender address. Not a secret. */
export function getAuthEmailSender(): string {
  return process.env.AUTH_EMAIL_SENDER || "operations@hholdingsllc.com";
}
