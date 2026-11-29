/**
 * Shell for a shared, read-only repository: the ambient graph, a header with
 * the sections that need no account, and the read-only banner.
 * @module ShareLayout
 */
import { getSharedGraph, getSharedRepository } from "@/api/share";
import AnimatedLayout from "@/components/AnimatedLayout";
import {
  AmbientBackground,
  RepoGraphProvider,
} from "@/components/RepoGraphContext";
import ShareBanner from "@/components/share/ShareBanner";
import ShareNavbar from "@/components/share/ShareNavbar";
import ShareNotice, { noticeKindFor } from "@/components/share/ShareNotice";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

/**
 * A shared view stays out of search engines, and a visitor leaving through a
 * link must not hand the share address on as a referrer.
 */
export const metadata: Metadata = {
  title: "Shared repository - Illume",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * Resolves the link and wraps the shared pages.
 *
 * An unknown or switched-off link is the section's 404; a repository still
 * being analysed gets its own message in place of the pages.
 *
 * @param children - The shared repository's pages.
 * @param params - Route params promise resolving to the share token.
 * @returns The shell, or a notice when the repository cannot be shown.
 */
export default async function ShareLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ token: string }>;
}>) {
  const { token } = await params;
  const repo = await getSharedRepository(token);
  if (!repo.ok) {
    if (repo.status === 404) notFound();
    return <ShareNotice kind={noticeKindFor(repo.status)} />;
  }
  if (repo.data.status !== "ready") return <ShareNotice kind="analysing" />;

  // The background only decorates, so a failed fetch just leaves it out.
  const graph = await getSharedGraph(token, "file");

  return (
    <main className="relative min-h-screen">
      <RepoGraphProvider graph={graph.ok ? graph.data : null}>
        <AmbientBackground />
        <ShareNavbar
          token={token}
          githubUrl={repo.data.github_url}
          name={repo.data.name}
        />
        <ShareBanner />
        <AnimatedLayout>{children}</AnimatedLayout>
      </RepoGraphProvider>
    </main>
  );
}
