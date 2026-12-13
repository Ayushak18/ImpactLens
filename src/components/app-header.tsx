import type { ReactNode } from "react";

export function AppHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 py-6">
      <div className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
        <svg aria-hidden="true" viewBox="0 0 84 42" className="w-14 sm:w-17">
          {[ "#67e8e8", "#0baaaa", "#00565c" ].map((fill, index) => (
            <path key={fill} transform={`translate(${index * 21} 0)`}
              d="M0 42Q0 0 42 0Q42 42 0 42" fill={fill} className="mix-blend-multiply" />
          ))}
        </svg>
        ImpactLens
      </div>
      {children}
    </header>
  );
}
