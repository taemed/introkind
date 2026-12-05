import type { ComponentProps } from "react";
import { formatDistanceToNow } from "date-fns";

// All records are fictional design fixtures. No application hooks or services.
const after = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString();
export type CallRecord = {
  id: string; contactName: string; attendee: string; start: string; end: string;
  timezone: string; status: string; joinUrl: string; eventUrl: string;
  providerId: string; briefing: string; sources: string[];
};
export type OrbitNotification = {
  id: string; title: string; body: string; createdAt: string;
  read: boolean; status: string; joinUrl?: string;
};
export type OrbitUsage = {
  actualTokens: number; reservedTokens: number; tokenLimit: number;
  toolCalls: number; toolLimit: number; model: string;
  failedOperations: number; day: string; note?: string;
};

export const exampleWorkspace = {
  profile: {
    name: "Alex Morgan", headline: "Building a more accessible future.",
    purpose: "funding", mode: "auto", liveEnabled: true, timezone: "Europe/London",
  },
  stats: { campaigns: 3, contacts: 6, pending: 1, sent: 14, replies: 4, meetings: 2 },
  campaigns: [
    { id: "funding", title: "Find the right early-stage investors", goal: "Meet investors who understand accessible technology.", targetCount: 12, strategyApproved: true, status: "active", mode: "auto", outcome: "Investor conversations", channel: "email" },
    { id: "partners", title: "Meet our first design partners", goal: "Learn from people who can help shape the product.", targetCount: 8, strategyApproved: true, status: "active", mode: "auto", outcome: "Product feedback", channel: "email" },
    { id: "mentors", title: "Learn from founders a step ahead", goal: "Build a thoughtful circle of experienced founders.", targetCount: 6, strategyApproved: true, status: "active", mode: "auto", outcome: "Mentor conversations", channel: "linkedin" },
  ],
  contacts: [
    { id: "maya", name: "Maya Chen", company: "Northline Ventures", role: "Partner", campaignId: "funding", excluded: false, status: "meeting_booked" },
    { id: "leo", name: "Leo Park", company: "Fieldwork Studio", role: "Founder", campaignId: "mentors", excluded: false, status: "meeting_booked" },
    { id: "nia", name: "Nia Brooks", company: "Harbor Labs", role: "Product lead", campaignId: "partners", excluded: false, status: "replied" },
    { id: "sam", name: "Sam Patel", company: "Cedar Fund", role: "Principal", campaignId: "funding", excluded: false, status: "contacted" },
    { id: "jules", name: "Jules Reyes", company: "Access Works", role: "Founder", campaignId: "mentors", excluded: false, status: "contacted" },
    { id: "robin", name: "Robin Ellis", company: "Common Ground", role: "Design lead", campaignId: "partners", excluded: false, status: "new" },
  ],
  actions: [
    { id: "draft-nia", status: "pending", kind: "reply", contactId: "nia", body: "Thanks, Nia. Happy to share a little more context before we find a time." },
    { id: "sent-maya", status: "sent", kind: "email", contactId: "maya", body: "A thoughtful introduction about accessible technology." },
  ],
  replies: [
    { id: "r1", contactId: "nia", contactName: "Nia Brooks", body: "Happy to chat. Could you share a little more about the project first?", createdAt: after(-0.3), channel: "email" },
    { id: "r2", contactId: "maya", contactName: "Maya Chen", body: "That time works. Looking forward to hearing more.", createdAt: after(-2), channel: "email" },
    { id: "r3", contactId: "leo", contactName: "Leo Park", body: "See you then!", createdAt: after(-4), channel: "email" },
    { id: "r4", contactId: "sam", contactName: "Sam Patel", body: "Please send a short introduction.", createdAt: after(-6), channel: "email" },
  ],
  activity: [
    { id: "a1", title: "Your conversation with Maya is confirmed", detail: "A 30-minute introduction. Your briefing is ready.", createdAt: after(-0.5) },
    { id: "a2", title: "One reply needs your knowledge", detail: "Nia asked for a detail that isn't in your profile.", createdAt: after(-1) },
    { id: "a3", title: "Two thoughtful introductions sent", detail: "Within your approved investor strategy.", createdAt: after(-2) },
    { id: "a4", title: "A conversation with Leo is booked", detail: "A chance to learn from an experienced founder.", createdAt: after(-4) },
  ],
};

export const exampleJourney = {
  calls: [
    {
      id: "call-maya", contactName: "Maya Chen", attendee: "maya@example.test",
      start: after(2), end: after(2.5), timezone: "Europe/London", status: "confirmed",
      joinUrl: "#example-call", eventUrl: "#example-calendar", providerId: "example-event-maya",
      briefing: "Maya is a fictional partner at Northline Ventures in this example workspace.\n\nWhy you're meeting: discuss your accessible-technology project and learn what an early-stage investor would want to understand.\n\nConversation so far: Maya agreed to a 30-minute introduction. No funding commitment has been made.\n\nQuestions to explore: Which early assumptions should you test? What would make a follow-up conversation useful?",
      sources: ["https://example.com/design-fixture"],
    },
    {
      id: "call-leo", contactName: "Leo Park", attendee: "leo@example.test",
      start: after(26), end: after(26.5), timezone: "Europe/London", status: "confirmed",
      joinUrl: "#example-call-leo", eventUrl: "#example-calendar-leo", providerId: "example-event-leo",
      briefing: "Leo is a fictional founder at Fieldwork Studio. Discuss early product decisions, accessible design and building a useful circle of peers. This is example data, not verified research about a real person.",
      sources: ["https://example.com/design-fixture"],
    },
  ] satisfies CallRecord[],
  notifications: [
    { id: "n1", title: "Your next conversation is ready", body: "Maya · 30 minutes · briefing prepared", createdAt: after(-0.5), read: false, status: "in_app", joinUrl: "#example-call" },
    { id: "n2", title: "A personal detail needs your input", body: "Nia asked a question your agent shouldn't guess.", createdAt: after(-1), read: false, status: "in_app" },
  ] satisfies OrbitNotification[],
  usage: {
    actualTokens: 12400, reservedTokens: 13200, tokenLimit: 50000,
    toolCalls: 8, toolLimit: 30, model: "Current configured model",
    failedOperations: 0, day: new Date().toISOString().slice(0, 10),
    note: "Example budget. These figures are not a subscription allowance.",
  } satisfies OrbitUsage,
  blockers: [] as string[],
};

export function Link({ href: _href, children, onClick, ...props }: ComponentProps<"a">) {
  return <a {...props} href="#" onClick={e => { e.preventDefault(); onClick?.(e); }}>{children}</a>;
}
export const useLocation = () => ["/dashboard", () => undefined] as const;
export const basePath = "";
export const useWorkspace = () => ({ data: exampleWorkspace, isLoading: false, error: null, refetch: () => undefined });
export const useJourney = () => ({ data: exampleJourney, enabled: true, isLoading: false, error: null, refetch: () => undefined });
export const useUser = () => ({ user: { firstName: "Alex", primaryEmailAddress: { emailAddress: "alex@example.test" } } });
export const useClerk = () => ({ signOut: (_options: unknown) => undefined });
export const useRefresh = () => () => undefined;
export const useToast = () => ({ toast: (_options: unknown) => undefined });
export const useReadNotification = () => ({
  isPending: false,
  variables: undefined as { id: string } | undefined,
  mutate: (_input: unknown, options?: { onSuccess?: () => void; onError?: (error: unknown) => void }) => options?.onSuccess?.(),
});
export const errMsg = (error: unknown) => error instanceof Error ? error.message : "Preview unavailable";
export const ago = (value?: string) => value ? formatDistanceToNow(new Date(value), { addSuffix: true }) : "";
export const PURPOSE_LABEL: Record<string, string> = { job: "Land interviews", funding: "Raise capital", customers: "Find customers", collaborators: "Find collaborators", other: "Something else" };
