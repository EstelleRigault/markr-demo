function wholeNumber(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export const config = {
  port: wholeNumber("PORT", 4567),
  databaseUrl: process.env.DATABASE_URL || "postgres://markr:markr@localhost:5432/markr",
  maxUploadBytes: wholeNumber("MAX_UPLOAD_MB", 64) * 1024 * 1024,
  staffPasscode: process.env.STAFF_PASSCODE || "vicumbria-demo",
  logLevel: process.env.LOG_LEVEL || "info",
};
