import type { ReactNode } from 'react';

export default function RouteFade({ children }: { children: ReactNode }) {
  return <div className="route-fade">{children}</div>;
}