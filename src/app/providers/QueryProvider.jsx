"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";

export default function QueryProvider({ children }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30 * 1000,
            gcTime: 5 * 60 * 1000,
            retry: 2,
            retryDelay: (attemptIndex) => Math.min(1500 * 2 ** attemptIndex, 8000),
            refetchOnWindowFocus: false,
            refetchOnMount: true,
            refetchOnReconnect: true,
          },
          mutations: {
            retry: 0,
          },
        },
      })
  );

  // Automatically recover any failed or paused queries across all pages when network returns
  useEffect(() => {
    if (typeof window === "undefined") return;
    const recoverQueries = () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      queryClient.refetchQueries({
        type: "active",
        predicate: (query) =>
          query.state.status === "error" ||
          query.state.fetchStatus === "paused" ||
          query.state.data === undefined,
      });
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") recoverQueries();
    };
    window.addEventListener("online", recoverQueries);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("online", recoverQueries);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}
