/**
 * Central configuration for the application.
 * Change DEFAULT_TODAY (or set APP_TODAY=YYYY-MM-DD) to simulate any date.
 */
export const DEFAULT_TODAY = "2027-01-11";

export function getToday(): string {
  const envDate = process.env.APP_TODAY?.trim();
  if (envDate && /^\d{4}-\d{2}-\d{2}$/.test(envDate)) {
    return envDate;
  }
  return DEFAULT_TODAY;
}
