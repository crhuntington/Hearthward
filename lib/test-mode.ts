/** Test mode stays on unless explicitly disabled. Real homeowner email/SMS is never sent while it is on. */
export function isTestMode(): boolean {
  const flag = (process.env.TOFT_TEST_MODE || process.env.TEST_MODE || "true").trim().toLowerCase();
  return flag !== "false" && flag !== "0" && flag !== "off";
}

export function canSendRealHomeownerNotice(): boolean {
  return !isTestMode();
}
