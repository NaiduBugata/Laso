import { Logger } from "@/utilities/logger";

class CrashReporting {
  private static instance: CrashReporting;

  static getInstance(): CrashReporting {
    if (!CrashReporting.instance) {
      CrashReporting.instance = new CrashReporting();
    }
    return CrashReporting.instance;
  }

  static getRoutingInstrumentation() {
    return { registerNavigationContainer: (_navigationContainer: unknown) => undefined };
  }

  captureException(error: unknown, context?: unknown): void {
    Logger.error("LASO local error:", { error, context });
  }

  captureMessage(message: string): void {
    Logger.warn("LASO local message:", message);
  }

  setUser(_userId: string, _extras = {}): void {}

  addBreadcrumb(_breadcrumb: unknown): void {}
}

export default CrashReporting;
