/**
 * Response shapes of the public, read-only share routes.
 * @module ShareTypes
 */

/**
 * What a share link reveals about the repository: no id, owner or sync
 * internals.
 */
export interface SharedRepository {
  name: string;
  github_url: string;
  status: string;
  primary_language: string | null;
  detected_stack: {
    ci_cd?: string[];
    databases?: string[];
    languages?: string[];
    frameworks?: string[];
    infrastructure?: string[];
  } | null;
  architecture_summary: string | null;
  ingested_branch: string | null;
  ingested_commit_sha: string | null;
  created_at: string;
  updated_at: string;
  last_synced_at: string | null;
}

/**
 * The owner's view of their own link. `url_path` is present only in the
 * response that minted the link; it cannot be shown again.
 */
export interface ShareStatus {
  enabled: boolean;
  shared_at: string | null;
  url_path: string | null;
}
