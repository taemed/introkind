import { z } from "zod/v4";
import { GetLinkedInProfileImportResponse, CompleteCompanionProfileImportBody } from "@workspace/api-zod";
import { type State, HttpError, id } from "./store";

type ImportView = z.infer<typeof GetLinkedInProfileImportResponse>;
export type LinkedInImportRecord = Omit<ImportView, "paired" | "status"> & {
  deviceHash: string;
  status: "pending" | "ready" | "failed";
};

export function profileImportView(s: State): ImportView {
  const r = s.linkedinImport;
  const status = !r ? "none" : !s.device || r.deviceHash !== s.device.hash ? "revoked"
    : Date.parse(r.expiresAt) <= Date.now() ? "expired" : r.status;
  return GetLinkedInProfileImportResponse.parse({
    paired: Boolean(s.device), requestId: r?.requestId || "", status,
    expiresAt: r?.expiresAt || "", sourceUrl: status === "ready" ? r?.sourceUrl || "" : "",
    detail: status === "expired" ? "Import permission expired. Request a new read."
      : status === "revoked" ? "The paired browser changed. Request a new import."
      : r?.detail || "Connect your browser to import your own visible LinkedIn profile.",
    ...(status === "ready" && r?.suggestion ? { suggestion: r.suggestion } : {}),
  });
}

export function requestProfileImport(s: State): ImportView {
  if (!s.device) throw new HttpError(409, "Pair the browser companion before requesting a LinkedIn profile import.");
  if (profileImportView(s).status === "pending") return profileImportView(s);
  s.linkedinImport = {
    requestId: id(), deviceHash: s.device.hash,
    status: "pending", expiresAt: new Date(Date.now() + 600000).toISOString(),
    detail: "Open your own LinkedIn profile and choose Import my LinkedIn profile in the companion.",
    sourceUrl: "",
  };
  return profileImportView(s);
}

export function pendingProfileImport(s: State, digest: string, requestId?: string) {
  if (!s.device || s.device.hash !== digest) throw new HttpError(401, "The browser pairing was revoked.");
  const r = s.linkedinImport;
  if (!r || r.deviceHash !== digest || (requestId !== undefined && requestId !== r.requestId))
    throw new HttpError(409, "Request a LinkedIn profile import from your own Introkind onboarding first.");
  if (profileImportView(s).status !== "pending")
    throw new HttpError(409, "This import expired or was already completed. Request a new import in onboarding.");
  return r;
}

export function completeProfileImport(s: State, digest: string, input: z.infer<typeof CompleteCompanionProfileImportBody>) {
  const r = pendingProfileImport(s, digest, input.requestId);
  if (input.status === "ready") {
    let source: URL;
    try { source = new URL(input.sourceUrl || ""); } catch { throw new HttpError(400, "A valid LinkedIn profile source is required."); }
    if (source.origin !== "https://www.linkedin.com" || !/^\/in\/[^/?#]+\/?$/.test(source.pathname) || source.search || source.hash || source.username || source.password)
      throw new HttpError(400, "Import only a visible LinkedIn person's profile, without query parameters.");
    if (!input.suggestion?.name.trim()) throw new HttpError(400, "The visible profile name could not be read. Enter your details manually instead.");
    r.suggestion = input.suggestion;
    r.sourceUrl = source.href;
    s.linkedinAccount = { url: `${source.origin}${source.pathname.replace(/\/?$/, "/").toLowerCase()}`, name: input.suggestion.name.trim(), verifiedAt: new Date().toISOString(), deviceHash: digest };
  }
  r.status = input.status;
  r.detail = input.status === "ready" ? "LinkedIn details imported. Review and edit them before continuing." : input.detail;
  return profileImportView(s);
}
