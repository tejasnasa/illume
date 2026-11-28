/**
 * Not-found page for shared repositories: the link is wrong or switched off.
 * @module ShareNotFound
 */
import ShareNotice from "@/components/share/ShareNotice";

/**
 * Renders the "link not available" message.
 *
 * Lives above the `[token]` segment so a `notFound()` thrown from its layout
 * is caught here.
 *
 * @returns The 404 page.
 */
export default function ShareNotFound() {
  return <ShareNotice kind="unavailable" />;
}
