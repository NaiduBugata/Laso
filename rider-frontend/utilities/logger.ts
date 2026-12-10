/**
 * Global logging utility that respects DEBUG_MODE environment flag
 * When DEBUG_MODE is false, logs will be suppressed
 */
interface LoggerType {
  log: typeof console.log;
  warn: typeof console.warn;
  error: typeof console.error;
  info: typeof console.info;
  debug: typeof console.debug;
}

// Get DEBUG_MODE from environment or fallback to false
// Environment variables need EXPO_PUBLIC_ prefix to be accessible at runtime
const DEBUG_MODE = process.env.EXPO_PUBLIC_DEBUG_MODE === 'true';
/**
 * Logger utility that only outputs logs when DEBUG_MODE is enabled
 * Usage: 
 * import { Logger } from '@/utilities/logger';
 * Logger.log('Some message', otherData); // Only logs when DEBUG_MODE is true
 */
export const Logger: LoggerType = {
  log: (...args: any[]) => {
    if (DEBUG_MODE) {
      console.log(...args);
    }
  },
  warn: (...args: any[]) => {
    if (DEBUG_MODE) {
      console.warn(...args);
    }
  },
  error: (...args: any[]) => {
    if (DEBUG_MODE) {
      console.error(...args);
    }
  },
  info: (...args: any[]) => {
    if (DEBUG_MODE) {
      console.info(...args);
    }
  },
  debug: (...args: any[]) => {
    if (DEBUG_MODE) {
      console.debug(...args);
    }
  },
};
