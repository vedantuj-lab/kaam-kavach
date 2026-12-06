import { useEffect, useRef } from "react";
import { useAuth } from "@clerk/react";
import { setTokenGetter } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";

// Registers Clerk's getToken with the fetch layer (synchronously, before children query),
// and wipes the react-query cache whenever the signed-in account changes or signs out.
// userId is undefined while Clerk is still loading — that first transition must NOT clear
// the cache, or in-flight queries (e.g. the public passport check) are dropped and hang.
export default function TokenBridge({ children }: { children: React.ReactNode }) {
  const { getToken, userId } = useAuth();
  setTokenGetter(() => getToken());
  const prev = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (prev.current !== undefined && prev.current !== userId) queryClient.clear();
    prev.current = userId;
  }, [userId]);
  return <>{children}</>;
}
