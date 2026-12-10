import { useEffect, useRef } from 'react';

export function useRenderTracker(name: string, props?: Record<string, any>) {
  const renderCount = useRef(0);
  const propChanges = useRef<Record<string, { old: any; new: any; count: number }>>({});

  renderCount.current += 1;

  useEffect(() => {
    if (!props) return;

    Object.entries(props).forEach(([key, value]) => {
      if (!propChanges.current[key]) {
        propChanges.current[key] = { old: undefined, new: value, count: 0 };
      } else if (propChanges.current[key].new !== value) {
        propChanges.current[key] = {
          old: propChanges.current[key].new,
          new: value,
          count: propChanges.current[key].count + 1
        };
      }
    });

    if (__DEV__) {
      const changedProps = Object.entries(propChanges.current)
        .filter(([_, { count }]) => count > 0)
        .map(([key, { old, new: newVal }]) => 
          `${key}: ${JSON.stringify(old)} → ${JSON.stringify(newVal)}`
        );

      if (changedProps.length > 0) {
        console.log(
          `%c[Render #${renderCount.current}] ${name} re-rendered because of:\n` +
          `  ${changedProps.join('\n  ')}`,
          'color: #4CAF50; font-weight: bold;'
        );
      }
    }
  });

  return renderCount.current;
}
