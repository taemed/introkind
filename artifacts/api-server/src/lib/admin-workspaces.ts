import { pool } from "@workspace/db";
import type { WorkspaceMetrics } from "./admin-report";

/** Project only allowed aggregate fields; never load private message bodies or account credentials. */
export async function workspaceMetrics(userIds: string[]): Promise<WorkspaceMetrics[]> {
  if (!userIds.length) return [];
  const result = await pool.query<WorkspaceMetrics>(`
    SELECT user_id,
      payload->'profile'->>'name' AS name,
      COALESCE(payload->'profile'->>'onboardingComplete', 'false') = 'true' AS onboarding_complete,
      COALESCE(jsonb_typeof(payload->'device') = 'object', false) AS companion_paired,
      COALESCE(jsonb_typeof(payload->'google') = 'object', false) AS google_connected,
      jsonb_array_length(COALESCE(payload->'campaigns', '[]'::jsonb)) AS goals_count,
      (SELECT count(*) FROM jsonb_array_elements(COALESCE(payload->'actions', '[]'::jsonb)) AS item
        WHERE item->>'status' = 'sent'
          AND item->>'channel' IN ('email', 'linkedin', 'instagram')
          AND item->>'kind' IS DISTINCT FROM 'calendar_event') AS confirmed_outreach_count,
      payload->'productActivity' AS product_activity
    FROM orbit_workspaces WHERE user_id = ANY($1::text[])
  `, [userIds]);
  return result.rows;
}
