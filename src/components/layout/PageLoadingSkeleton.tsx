export function PageLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas,#F7F7F5)]">
      <div className="flex min-h-screen">
        {/* Sidebar skeleton (desktop) */}
        <div className="hidden w-64 shrink-0 border-r border-[var(--border-hairline,#E5E7EB)] bg-[var(--bg-sidebar,#FFFFFF)] p-4 lg:flex lg:flex-col lg:gap-4">
          <div className="flex items-center gap-2.5 px-1">
            <div className="h-8 w-8 animate-pulse rounded-[6px] bg-slate-200" />
            <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
          </div>
          <div className="h-9 w-full animate-pulse rounded-[6px] bg-slate-100" />
          <div className="space-y-2 pt-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-9 w-full animate-pulse rounded-[6px] bg-slate-100"
              />
            ))}
          </div>
          <div className="mt-4 space-y-2 border-t border-[var(--border-hairline,#E5E7EB)] pt-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-8 w-full animate-pulse rounded-[6px] bg-slate-100"
              />
            ))}
          </div>
        </div>

        {/* Main content skeleton */}
        <div className="flex-1 p-6 lg:p-8">
          <div className="mx-auto max-w-6xl space-y-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <div className="h-6 w-48 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-64 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="h-9 w-28 animate-pulse rounded-[6px] bg-slate-200" />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-[8px] border border-[var(--border-hairline,#E5E7EB)] bg-white p-4"
                />
              ))}
            </div>

            <div className="space-y-3 rounded-[8px] border border-[var(--border-hairline,#E5E7EB)] bg-white p-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="h-12 w-full animate-pulse rounded-[6px] bg-slate-100"
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
