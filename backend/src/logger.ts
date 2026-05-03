type LogLevel = "INFO" | "WARN" | "ERROR";

function ts() {
  return new Date().toISOString();
}

function print(level: LogLevel, message: string, meta?: Record<string, unknown>) {
  if (meta) {
    // eslint-disable-next-line no-console
    console.log(`[${ts()}] [${level}] ${message}`, meta);
    return;
  }
  // eslint-disable-next-line no-console
  console.log(`[${ts()}] [${level}] ${message}`);
}

export const logger = {
  info: (message: string, meta?: Record<string, unknown>) => print("INFO", message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => print("WARN", message, meta),
  error: (message: string, meta?: Record<string, unknown>) => print("ERROR", message, meta)
};
