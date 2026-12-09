"use client";

import React, { createContext, useContext, useEffect } from "react";
import { useApi } from "./ApiContext";
import { TokenManager } from "../lib/auth-token";
import { useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { normalizeUserAddresses } from "../lib/addressUtils";
import { refreshCustomerAccessToken } from "../lib/customerApi";

const ProfileContext = createContext(undefined);

// A sleeping backend instance on mobile cold start can take >15s to answer,
// so match mobile/axios 25s timeout before aborting session verification.
const PROFILE_REQUEST_TIMEOUT_MS = 25000;

const readCachedUser = () => {
  if (typeof window === "undefined") return undefined;
  try {
    const cached = localStorage.getItem("melachow_user_cache");
    if (!cached) return undefined;
    const parsed = normalizeUserAddresses(JSON.parse(cached));
    return parsed && (parsed._id || parsed.id || parsed.email) ? parsed : undefined;
  } catch {
    return undefined;
  }
};

const fetchProfileWithTimeout = async (url, options) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROFILE_REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
};

export const ProfileProvider = ({ children }) => {
  const { baseUrl } = useApi();
  const pathname = usePathname();

  const fetchProfile = async () => {
    if (process.env.NODE_ENV === 'development') {
      console.log('[ProfileContext] 🔍 fetchProfile START', {
        baseUrl,
        currentPath: pathname,
        hasToken: !!TokenManager.getToken(),
        timestamp: new Date().toISOString(),
      });
    }

    const token = TokenManager.getToken();
    // Native sessions use bearer tokens. With none saved, there is nothing to
    // validate and startup can show sign-in without waiting for the API.
    if (process.env.NEXT_PUBLIC_MOBILE_BUILD === "true" && !token) return null;

    const headers = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      let res = await fetchProfileWithTimeout(`${baseUrl}/user/auth/profile`, {
        credentials: "include",
        headers: headers,
      });

      if (process.env.NODE_ENV === 'development') {
        console.log('[ProfileContext] 📥 Response:', {
          status: res.status,
          ok: res.ok,
        });
      }

      if (res.status === 401) {
        let refreshError = null;
        let refreshUnauthorized = false;
        try {
          const accessToken = await refreshCustomerAccessToken();
          res = await fetchProfileWithTimeout(`${baseUrl}/user/auth/profile`, { credentials: "include", headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` } });
        } catch (error) {
          refreshError = error;
          const errStatus = Number(error?.response?.status ?? error?.status);
          refreshUnauthorized = errStatus === 401 || errStatus === 403;
        }
        // A failed network/timeout/5xx request cannot prove that the saved session expired.
        if (refreshError && !refreshUnauthorized) {
          throw refreshError;
        }
        if (refreshUnauthorized) {
          TokenManager.clearToken();
          localStorage.removeItem("melachow_user_cache");
          return null;
        }
      }

      if (res.status === 401 || res.status === 403) {
        // Always clear stale cache on confirmed auth rejection — prevents it
        // from surfacing as cached data the next time the app opens.
        TokenManager.clearToken();
        localStorage.removeItem("melachow_user_cache");

        return null;
      }

      if (!res.ok) {
        let errorMessage = "Failed to fetch profile";
        try {
          const errorData = await res.json();
          errorMessage = errorData.message || errorMessage;
        } catch {
          // Not JSON
        }
        const requestError = new Error(errorMessage);
        requestError.status = res.status;
        throw requestError;
      }

      const data = await res.json();
      return normalizeUserAddresses(data.user || data);

    } catch (error) {
      console.error('[ProfileContext] fetchProfile error:', error);
      throw error;
    }
  };

  const { data, isLoading, isFetching, error, refetch, status, fetchStatus } = useQuery({
    queryKey: ["userProfile"],
    queryFn: fetchProfile,

    // Keep cached authenticated user across transient cold-start timeouts so
    // /home feeds start immediately and HomeHeader / /profile never flash "Sign In".
    initialData: () => {
      if (typeof window === "undefined") return undefined;
      return TokenManager.getToken() ? readCachedUser() : undefined;
    },
    initialDataUpdatedAt: 0,

    staleTime: 1000 * 60 * 15, // 15 minutes
    gcTime: Infinity,

    retry: (failureCount, error) => {
      if (failureCount >= 1) return false;
      return error?.name === "AbortError" ||
        error?.code === "ERR_NETWORK" ||
        error?.code === "ECONNABORTED" ||
        (error?.status >= 500 && error?.status < 600) ||
        (error?.response?.status >= 500 && error?.response?.status < 600) ||
        error?.message?.includes("Failed to fetch") ||
        error?.message?.includes("Network Error");
    },

    retryDelay: (attemptIndex) => Math.min(750 * Math.pow(2, attemptIndex), 1500),

    // Revalidate any in-memory profile before protected customer pages render.
    // This is important when Android resumes a WebView with an expired token.
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
  });

  // ✅ Track if initial session verification has reached a decisive state
  const [hasInitialCheckDone, setHasInitialCheckDone] = React.useState(false);

  useEffect(() => {
    if (hasInitialCheckDone) return;
    if (fetchStatus === 'idle' && status === 'success') {
      setHasInitialCheckDone(true);
      return;
    }
    // Only mark checked on error if there is no saved token waiting for recovery
    if (fetchStatus === 'idle' && status === 'error' && !TokenManager.getToken()) {
      setHasInitialCheckDone(true);
    }
  }, [fetchStatus, status, hasInitialCheckDone]);

  const hasCheckedSession = hasInitialCheckDone;
  // Returning users with a saved bearer token + cached profile can render /home
  // immediately while fetchProfile revalidates (and redirects on 401) in the background.
  const hasCachedSession = Boolean(
    typeof window !== "undefined" && TokenManager.getToken() && data
  );

  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      console.log('[ProfileContext] 🔍 User Auth State:', {
        hasUserData: !!data,
        isLoading,
        isFetching,
        hasCheckedSession,
        status,
        fetchStatus,
        currentPath: pathname,
      });
    }
  }, [data, isLoading, hasCheckedSession, pathname, status, fetchStatus]);

  useEffect(() => {
    if (data && typeof window !== 'undefined') {
      localStorage.setItem("melachow_user_cache", JSON.stringify(normalizeUserAddresses(data)));
    }
  }, [data]);

  return (
    <ProfileContext.Provider
      value={{
        userProfile: data,
        isLoading,
        isFetching,
        hasCheckedSession,
        hasCachedSession,
        error: error ? error.message : null,
        refetchProfile: refetch,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
};

export const useProfile = () => {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error("useProfile must be used within a ProfileProvider");
  }
  return context;
};

