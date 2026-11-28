/**
 * The sample repository visitors can explore without analysing their own.
 * @module Sample
 */

/**
 * The read-only share link of a sample repository the operator has analysed and
 * shared. The landing page's "Try it on a real repo" button and footer link, the
 * public navbar's "Sample" link and the empty dashboard's sample card all open it.
 *
 * Still a placeholder: until it holds the real `/share/<token>` path, they all lead
 * to the "link not available" page. Regenerating or switching off that share
 * link breaks them all; re-analysing the repository does not.
 */
export const SAMPLE_SHARE_URL = "/share/SAMPLE_SHARE_LINK_PLACEHOLDER";
