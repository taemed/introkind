import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

// A private workspace is an atomic document. Row locks serialize queue claims
// and approval changes so two browser companions cannot send the same action.
export const orbitWorkspaces = pgTable("orbit_workspaces", {
  userId: text("user_id").primaryKey(),
  payload: jsonb("payload").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
export const insertOrbitWorkspaceSchema = createInsertSchema(orbitWorkspaces);
export type OrbitWorkspace = typeof orbitWorkspaces.$inferSelect;
