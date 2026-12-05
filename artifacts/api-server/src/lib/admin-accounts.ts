import type { AccountRecord } from "./admin-report";

export interface AccountDirectory {
  getUser(id: string): Promise<AccountRecord>;
  getUserList(params: {
    limit: number; offset: number; orderBy: "+created_at"; createdAtBefore: number;
  }): Promise<{ data: AccountRecord[]; totalCount: number }>;
}

/** Do not mistake Clerk's default first page for the full signup population. */
export async function loadAllAccounts(
  directory: AccountDirectory,
  snapshotAt: number,
  maxAccounts = 10000,
): Promise<AccountRecord[]> {
  const accounts: AccountRecord[] = [];
  let expected: number | undefined;
  let pages = 0;
  do {
    if (++pages > 100) throw new Error("A complete account report exceeded its pagination budget.");
    const page = await directory.getUserList({
      limit: 100, offset: accounts.length, orderBy: "+created_at", createdAtBefore: snapshotAt + 1,
    });
    if (!Number.isSafeInteger(page.totalCount) || page.totalCount < 0 || page.totalCount > maxAccounts) {
      throw new Error("A complete account report is unavailable within the report size limit.");
    }
    if (expected !== undefined && page.totalCount !== expected) {
      throw new Error("Accounts changed while loading. Refresh to request a new report.");
    }
    expected = page.totalCount;
    accounts.push(...page.data);
    if (accounts.length > expected || (!page.data.length && accounts.length < expected)) {
      throw new Error("The account directory returned an incomplete report.");
    }
  } while (accounts.length < expected!);
  if (new Set(accounts.map(account => account.id)).size !== accounts.length) {
    throw new Error("The account directory changed while loading. Refresh the report.");
  }
  return accounts;
}
