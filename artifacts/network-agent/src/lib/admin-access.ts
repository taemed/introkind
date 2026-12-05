import { useMemo } from "react";
import { useAuth, useUser } from "@clerk/react";
import {
  getGetAdminAccessQueryKey,
  useGetAdminAccess,
} from "@workspace/api-client-react";

export function getAdminAccessQueryKey(userId: string | null) {
  return ["owner-admin-access", userId, ...getGetAdminAccessQueryKey()] as const;
}

export function useAdminAccess() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const userId = user?.id ?? null;
  const queryKey = useMemo(() => getAdminAccessQueryKey(userId), [userId]);
  const query = useGetAdminAccess({
    query: {
      queryKey,
      enabled: isLoaded && isSignedIn === true && !!userId,
      retry: false,
      staleTime: 30_000,
      gcTime: 0,
    },
  });

  return {
    ...query,
    userId,
    isAuthReady: isLoaded && isSignedIn === true && !!userId,
    queryKey,
  };
}
