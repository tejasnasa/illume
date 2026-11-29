/**
 * The chat page of a shared repository, shown switched off: the chat's own
 * layout with every control disabled, under the read-only strip.
 * @module SharedChat
 */
"use client";

import ChatInput from "@/components/chat/ChatInput";
import PixelGraph from "@/components/PixelGraph";
import { useRepoGraph } from "@/components/RepoGraphContext";
import { ReadOnlyStrip } from "@/components/share/ShareBanner";

/**
 * Renders the empty chat as a visitor would see it, without letting them use
 * it. Asking a question runs a model on the owner's key, which a shared link
 * must never do, so nothing here sends a request.
 *
 * @param repoName - The repository's name, for the greeting.
 * @param suggestions - Starter questions, shown as examples of what chat answers.
 * @returns The disabled chat page.
 */
export default function SharedChat({
  repoName,
  suggestions,
}: {
  repoName: string;
  suggestions: string[];
}) {
  const graph = useRepoGraph();
  const noop = () => {};

  return (
    <div
      className="fixed inset-x-0 top-26.5 bottom-0 flex flex-col overflow-hidden bg-[radial-gradient(ellipse_at_50%_40%,#0092b814,transparent_60%),#060608] md:top-16.25"
      data-testid="shared-chat"
    >
      <ReadOnlyStrip />
      <div className="relative flex-1">
        <aside
          aria-label="Conversations"
          className="absolute inset-y-0 left-0 z-30 hidden w-65 flex-col border-r border-(--border) bg-(--background) md:flex"
        >
          <div className="p-4">
            <button
              type="button"
              disabled
              className="flex w-full items-center justify-center gap-2 rounded-sm bg-(--primary) px-3 py-2.75 font-pixel text-[13px] tracking-[0.06em] text-(--primary-foreground) uppercase opacity-40"
            >
              + New chat
            </button>
          </div>
          <p className="m-0 px-5 py-2 text-xs text-(--muted-foreground)">
            Conversations appear here for the repository&apos;s owner.
          </p>
        </aside>

        <div className="absolute inset-y-0 right-0 left-0 md:left-65">
          {graph && graph.nodes.length > 0 && (
            <div aria-hidden="true" className="absolute inset-0 opacity-60">
              <PixelGraph
                source={graph}
                still
                hubLabels={false}
                focusLabel={false}
              />
            </div>
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#060608_0%,#060608cc_22%,#06060866_50%,#060608cc_78%,#060608_100%)]"
          />

          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center overflow-y-auto px-4 py-6 md:px-6">
            <div className="flex w-full max-w-190 flex-col gap-2.5">
              <div className="mb-2 text-center">
                <p
                  aria-hidden="true"
                  className="m-0 mb-3 font-pixel text-[13px] tracking-[0.08em] text-(--subtle-foreground)"
                >
                  <span className="text-(--accent)">&gt;</span> illume ask
                  <span className="caret">_</span>
                </p>
                <h1 className="m-0 text-3xl font-medium tracking-tight">
                  What would you like to know about{" "}
                  <span className="font-pixel text-(--accent)">{repoName}</span>
                  ?
                </h1>
              </div>

              <ChatInput
                value=""
                onChange={noop}
                onSend={noop}
                onStop={noop}
                busy={false}
                disabled
                placeholder="Chat is switched off on shared links"
                picker={
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center gap-2 rounded-sm border border-(--input) px-2.5 py-1.75 font-pixel text-xs tracking-[0.04em] text-zinc-300 opacity-50"
                  >
                    Auto
                    <span
                      aria-hidden="true"
                      className="text-(--subtle-foreground)"
                    >
                      ▴
                    </span>
                  </button>
                }
              />

              <ul
                className="m-0 grid list-none gap-2 p-0 sm:grid-cols-3"
                aria-label="Example questions"
              >
                {suggestions.map((question) => (
                  <li key={question}>
                    <button
                      type="button"
                      disabled
                      className="h-full w-full rounded-sm border border-(--border) bg-(--card) p-3 text-left text-[13px] leading-snug text-(--muted-foreground) opacity-50"
                    >
                      {question}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
