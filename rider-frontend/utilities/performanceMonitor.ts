import { useRef } from "react";
import { Logger } from "@/utilities/logger";

interface LocalTrace {
  startedAt: number;
  attributes: Record<string, string>;
}

class PerformanceMonitor {
  private static instance: PerformanceMonitor;
  private traces = new Map<string, LocalTrace>();

  static getInstance(): PerformanceMonitor {
    if (!PerformanceMonitor.instance) {
      PerformanceMonitor.instance = new PerformanceMonitor();
    }
    return PerformanceMonitor.instance;
  }

  async startTrace(name: string, attributes: Record<string, string> = {}): Promise<string> {
    this.traces.set(name, { startedAt: Date.now(), attributes: { ...attributes } });
    return name;
  }

  async stopTrace(traceId: string): Promise<void> {
    this.traces.delete(traceId);
  }

  async addAttribute(traceId: string, key: string, value: string): Promise<void> {
    const trace = this.traces.get(traceId);
    if (trace) trace.attributes[key] = value;
  }

  async logError(traceId: string, error: Error | string, context: Record<string, unknown> = {}): Promise<void> {
    Logger.warn("LASO local performance event:", { traceId, error, context });
  }
}

export const useRenderTracker = (_componentName: string, _props?: unknown): number => {
  const renderCount = useRef(0);
  renderCount.current += 1;
  return renderCount.current;
};

export default PerformanceMonitor;
