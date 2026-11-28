/**
 * Friendly full-page messages for a share link that cannot be shown.
 * @module ShareNotice
 */
import SiteNavbar from "@/components/SiteNavbar";
import ReloadButton from "@/components/share/ReloadButton";
import StatusScreen, { STATUS_GHOST, STATUS_PRIMARY } from "@/components/ui/StatusScreen";
import Link from "next/link";

/** Why a shared view cannot be shown. */
export type ShareNoticeKind = "unavailable" | "analysing" | "busy" | "error";

/**
 * Maps the status of a failed share request to the message that explains it.
 *
 * @param status - The HTTP status, or 0 when the API was unreachable.
 * @returns The kind of notice to show.
 */
export function noticeKindFor(status: number): ShareNoticeKind {
  if (status === 404) return "unavailable";
  if (status === 409) return "analysing";
  if (status === 429) return "busy";
  return "error";
}

/**
 * Renders the message for one kind of failure.
 *
 * @param kind - Why the shared view cannot be shown.
 * @returns A full-page notice.
 */
export default function ShareNotice({ kind }: { kind: ShareNoticeKind }) {
  return (
    <>
      <SiteNavbar />
      {kind === "unavailable" && (
        <StatusScreen
          command="illume open shared"
          code="404"
          title="This link is not available"
          actions={
            <>
              <Link href="/login" className={STATUS_PRIMARY}>
                Analyse your own repository <span aria-hidden="true">→</span>
              </Link>
              <Link href="/" className={STATUS_GHOST}>
                Home
              </Link>
            </>
          }
        >
          <p className="m-0">
            The link may be mistyped, or the owner may have turned sharing off
            or replaced it with a new one. Ask them for the current link.
          </p>
        </StatusScreen>
      )}
      {kind === "analysing" && (
        <StatusScreen
          command="illume ingest --wait"
          code="..."
          title="Still being analysed"
          actions={
            <>
              <ReloadButton>Check again</ReloadButton>
              <Link href="/" className={STATUS_GHOST}>
                Home
              </Link>
            </>
          }
        >
          <p className="m-0">
            Illume is still reading this repository. The link works already, so
            this page will fill in as soon as the analysis finishes.
          </p>
        </StatusScreen>
      )}
      {kind === "busy" && (
        <StatusScreen
          command="illume open shared"
          code="429"
          title="Too many requests"
          actions={
            <ReloadButton>Try again</ReloadButton>
          }
        >
          <p className="m-0">
            This address has made a lot of requests in the last minute. Wait a
            moment and try again.
          </p>
        </StatusScreen>
      )}
      {kind === "error" && (
        <StatusScreen
          command="illume open shared"
          code="500"
          title="Could not load this repository"
          actions={
            <ReloadButton>Try again</ReloadButton>
          }
        >
          <p className="m-0">Something went wrong on our side. Try again in a moment.</p>
        </StatusScreen>
      )}
    </>
  );
}
