import { useEffect } from "react";
import { useAuth } from "@clerk/react";
import { setTokenGetter } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";

// Registers Clerk's getToken with the fetch layer (synchronously, before children query),
// and wipes the react-query cache whenever the signed-in account changes or signs out.
export default function TokenBridge({ children }: { children: React.ReactNode }) {
  const { getToken, userId } = useAuth();
  setTokenGetter(() => getToken());
  useEffect(() => {
    queryClient.clear();
  }, [userId]);
  return <>{children}</>;
}
