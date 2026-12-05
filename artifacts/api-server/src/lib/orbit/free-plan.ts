import type { State } from "./store";

// Free-only launch. Never take commercial entitlements from a profile request.
export const FREE_PLAN = Object.freeze({
  goals: 3,
  dailyLiveActions: 5,
  dailyAiTokens: 80000,
  dailyToolCalls: 100,
});

export function applyFreeLimits(s: State) {
  freeLiveActionIds(s);
  s.profile.dailyLimit = Math.min(s.profile.dailyLimit, FREE_PLAN.dailyLiveActions);
  if (s.profile.delegation) {
    s.profile.delegation.dailyAiTokens = Math.min(s.profile.delegation.dailyAiTokens, FREE_PLAN.dailyAiTokens);
    s.profile.delegation.dailyToolCalls = Math.min(s.profile.delegation.dailyToolCalls, FREE_PLAN.dailyToolCalls);
  }
}

// Persist separately from goal records: deleting a goal must not reset usage.
// UTC is independent of the editable workspace timezone.
export function freeLiveActionIds(s: State) {
  const day = new Date().toISOString().slice(0, 10);
  const ids = new Set(s.freeLiveUsage?.day === day ? s.freeLiveUsage.actionIds : []);
  for (const a of s.actions) {
    if (["running", "sent", "uncertain"].includes(a.status) && (a.completedAt || a.createdAt).slice(0, 10) === day) ids.add(a.id);
  }
  s.freeLiveUsage = { day, actionIds: [...ids] };
  return ids;
}

export const hasFreeGoalCapacity = (s: Pick<State, "campaigns">) => s.campaigns.length < FREE_PLAN.goals;
