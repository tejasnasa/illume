/**
 * Skeleton fallback for opening a shared link, shown while the shared
 * repository's layout resolves the link and loads its graph.
 * @module ShareLoading
 */
import RepositoryLoading from "@/app/repo/[id]/loading";
import Logo from "@/components/ui/Logo";
import Skeleton from "@/components/ui/Skeleton";

/**
 * Renders the shared header and the overview as placeholders.
 *
 * The page-level skeletons inside the shared layout only cover navigation
 * between its sections; this one covers the layout itself, which waits for
 * the repository and its graph before anything below it can render.
 *
 * @returns The header and overview skeleton.
 */
export default function ShareLoading() {
  return (
    <main aria-busy="true" className="relative min-h-screen">
      <div className="sticky top-0 z-40 border-b border-(--border) bg-(--background)/85 backdrop-blur-md">
        <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3.5">
            <Logo />
            <span aria-hidden="true" className="text-zinc-700">
              /
            </span>
            <Skeleton className="h-5 w-40" />
          </div>
          <div className="hidden items-center gap-6 md:flex">
            {[16, 12, 14, 16, 16].map((w, i) => (
              <Skeleton
                key={i}
                className="h-3.5"
                style={{ width: `${w * 4}px` }}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="h-9.5 border-b border-(--accent)/30 bg-(--accent)/8" />
      <RepositoryLoading />
    </main>
  );
}
