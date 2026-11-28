/**
 * Public privacy policy, including how to delete an account.
 * @module PrivacyPage
 */
import AppFooter from "@/components/AppFooter";
import SiteNavbar from "@/components/SiteNavbar";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Privacy - Illume",
  description:
    "What Illume stores, who it is shared with, how long it is kept, and how to delete your account.",
};

/** The date this policy last changed, shown at the top. */
const UPDATED = "29 November 2026";

/** One section of the policy: a heading and its body. */
type Section = { id: string; title: string; body: ReactNode };

const SECTIONS: Section[] = [
  {
    id: "who",
    title: "Who runs Illume",
    body: (
      <p>
        Illume is built and run by Tejas Nasa as an independent project. It is
        available on the web, as an Android app and as an MCP server for AI
        coding tools. This policy covers all three. For any question about your
        data, use the <Link href="/contact">contact page</Link>.
      </p>
    ),
  },
  {
    id: "what",
    title: "What Illume stores",
    body: (
      <ul>
        <li>
          <strong>Your account:</strong> your name, email address and avatar,
          and your password as a one-way hash. If you sign in with GitHub, your
          GitHub user id is stored too.
        </li>
        <li>
          <strong>Your GitHub token</strong>, if you link GitHub. It is used to
          list your repositories and to clone the private ones you choose, and
          is stored encrypted (AES-256-GCM).
        </li>
        <li>
          <strong>Your AI provider key</strong>, if you add one. It is stored
          encrypted the same way and used only to make model calls for you.
        </li>
        <li>
          <strong>The repositories you add</strong> and what Illume derives from
          them: files, symbols, imports, commits (including their authors&apos;
          names and emails as recorded in git), pull request titles and
          descriptions, ownership, the glossary, the reading order, the
          architecture brief and search embeddings. A copy of the code may be
          cached on the server to make updates faster; the cache drops old
          copies as it needs space.
        </li>
        <li>
          <strong>Your chats:</strong> conversations, questions and answers, and
          the steps the agent took to answer. Agent steps are deleted after 30
          days; the conversations stay until you delete them.
        </li>
        <li>
          <strong>Tokens and devices:</strong> MCP tokens you create (stored
          only as a hash) and, on Android, a push token so the app can tell you
          when an analysis finishes.
        </li>
        <li>
          <strong>Usage counters</strong> for the free tier, such as how many
          analyses and chat messages you have used.
        </li>
      </ul>
    ),
  },
  {
    id: "cookies",
    title: "Cookies and tracking",
    body: (
      <p>
        Illume sets one cookie, an httpOnly session cookie that keeps you signed
        in. There are no analytics, no advertising and no third-party trackers,
        on the web or in the app.
      </p>
    ),
  },
  {
    id: "shared",
    title: "Who your data is sent to",
    body: (
      <>
        <p>
          Illume does not sell your data. To work, it sends some of it to these
          services:
        </p>
        <ul>
          <li>
            <strong>GitHub</strong>, to list and clone your repositories.
          </li>
          <li>
            <strong>OpenAI</strong>, which turns code excerpts and your
            questions into search embeddings.
          </li>
          <li>
            <strong>Your chosen AI provider</strong> (or, on the free tier, the
            provider Illume pays for), which receives code excerpts and your
            questions to write the glossary, the brief and chat answers.
          </li>
          <li>
            <strong>OpenRouter</strong>, which reranks search results and helps
            choose how to answer a question; it receives your question and
            candidate excerpts.
          </li>
          <li>
            <strong>Expo</strong>, which delivers push notifications to the
            Android app.
          </li>
          <li>
            <strong>Resend</strong>, which delivers contact-form messages by
            email.
          </li>
          <li>
            <strong>The hosting providers</strong> that run Illume&apos;s
            servers and database.
          </li>
        </ul>
        <p>
          If you turn on a read-only share link for a repository, anyone with
          the link can see its analysis: file paths, symbol names, the brief,
          the glossary and the names of commit authors, but not their emails,
          your account or your chats. Replacing the link or switching it off in
          the repository&apos;s settings stops the old one working at once.
        </p>
      </>
    ),
  },
  {
    id: "retention",
    title: "How long it is kept",
    body: (
      <p>
        Everything is kept until you delete it. Deleting a repository removes
        its analysis, chats and embeddings. Deleting your account removes
        everything listed above.
      </p>
    ),
  },
  {
    id: "delete-account",
    title: "Deleting your account",
    body: (
      <>
        <p>
          You can delete your account at any time, on the web or in the Android
          app:
        </p>
        <ol>
          <li>Sign in and open Settings.</li>
          <li>
            Choose <strong>Delete account</strong> and type your email address
            to confirm.
          </li>
        </ol>
        <p>
          This immediately and permanently deletes your account and everything
          that belongs to it: your repositories and their analysis, chats,
          stored keys and tokens, MCP tokens and push tokens. It cannot be
          undone.
        </p>
        <p>
          If you can no longer sign in, send a request from the{" "}
          <Link href="/contact">contact page</Link> using your account&apos;s
          email address, and the account will be deleted for you.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: (
      <p>
        Illume is a developer tool and is not directed at children under 13.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: <p>If this policy changes, the date at the top changes with it.</p>,
  },
];

/**
 * Renders the privacy policy. Public, and linked from the footer, the Android
 * app's store listing and the account-deletion flow.
 *
 * @returns The privacy page.
 */
export default function PrivacyPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteNavbar />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-28 pb-16 sm:px-6">
        <p
          aria-hidden="true"
          className="m-0 font-pixel text-[13px] tracking-[0.12em] text-(--muted-foreground)"
        >
          &gt; illume privacy<span className="caret text-(--accent)">_</span>
        </p>
        <h1 className="mt-4 mb-3 font-pixel text-[clamp(2.2rem,5vw,3.6rem)] leading-none font-normal tracking-[-0.02em]">
          Privacy
        </h1>
        <p className="m-0 font-pixel text-[11px] tracking-[0.12em] text-zinc-500 uppercase">
          Last updated {UPDATED}
        </p>

        <nav
          aria-label="On this page"
          className="mt-10 flex flex-wrap gap-x-5 gap-y-2 border-y border-white/10 py-4 font-pixel text-[11px] tracking-[0.08em] uppercase"
        >
          {SECTIONS.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="text-zinc-500 transition-colors hover:text-(--foreground)"
            >
              {section.title}
            </a>
          ))}
        </nav>

        <div className="mt-10 flex flex-col gap-10 text-[16px] leading-relaxed text-zinc-300 [&_a]:text-(--accent) [&_a]:underline-offset-4 [&_a:hover]:underline [&_li]:mt-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:m-0 [&_p+p]:mt-3 [&_strong]:font-normal [&_strong]:text-(--foreground) [&_ul]:list-disc [&_ul]:pl-6">
          {SECTIONS.map((section) => (
            <section key={section.id} id={section.id} className="scroll-mt-24">
              <h2 className="mt-0 mb-4 font-pixel text-[1.35rem] font-normal tracking-[-0.01em] text-(--foreground)">
                {section.title}
              </h2>
              {section.body}
            </section>
          ))}
        </div>
      </main>

      <AppFooter />
    </div>
  );
}
