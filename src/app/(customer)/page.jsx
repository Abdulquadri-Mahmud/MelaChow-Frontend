"use client";

import SplashScreen from "@/app/components/SplashScreen";
import { useUserStorage } from "@/app/hooks/useUserStorage";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const MINIMUM_SPLASH_MS = process.env.NEXT_PUBLIC_MOBILE_BUILD === "true" ? 0 : 300;
const LOGOUT_SPLASH_MS = 1200;

function readPendingPaymentPath() {
  if (typeof window === "undefined" || process.env.NEXT_PUBLIC_MOBILE_BUILD !== "true") {
    return null;
  }
  try {
    const rawPending = window.localStorage.getItem("melachow.mobile.pending-payment");
    if (!rawPending) return null;
    const parsed = JSON.parse(rawPending);
    if (
      parsed?.path &&
      typeof parsed.path === "string" &&
      parsed.path.startsWith("/") &&
      Date.now() - Number(parsed.createdAt || 0) < 24 * 60 * 60 * 1000
    ) {
      return parsed.path;
    }
  } catch {
    // Ignore malformed localStorage entries
  }
  return null;
}

export default function RootPage() {
  const router = useRouter();
  const { user, hasCheckedSession, hasCachedSession, isLoading, isFetching, error, refetchProfile } = useUserStorage();
  const splashStartedAt = useRef(Date.now());
  const pendingPaymentPath = readPendingPaymentPath();

  useEffect(() => {
    const elapsed = Date.now() - splashStartedAt.current;
    const remainingDelay = Math.max(0, MINIMUM_SPLASH_MS - elapsed);
    if (sessionStorage.getItem("melachow_logout_transition") === "1") {
      const logoutDelay = Math.max(0, LOGOUT_SPLASH_MS - elapsed);
      const timer = setTimeout(() => {
        sessionStorage.removeItem("melachow_logout_transition");
        window.location.replace("/auth/signin/");
      }, logoutDelay);
      return () => clearTimeout(timer);
    }

    if (pendingPaymentPath) {
      if (typeof window !== "undefined") {
        window.MelaChowNative?.onAppReady?.();
      }
      router.replace(pendingPaymentPath);
      return undefined;
    }

    // 1. Returning users with a saved token + cached profile navigate immediately
    // while ProfileContext revalidates (and redirects on 401) in the background.
    const canFastBoot = hasCachedSession && Boolean(user);
    if (!canFastBoot && (!hasCheckedSession || isLoading || isFetching || error)) return;

    const timer = setTimeout(() => {
      if (!user) {
        // Allow guests straight onto Home to browse nearby restaurants & foods
        router.replace("/home");
        return;
      }

      // 3. Role-based Redirection
      const role = user.role?.toLowerCase();

      if (role === "admin" || role === "superadmin") {
        const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL;
        if (adminUrl) {
          window.location.href = `${adminUrl.replace(/\/$/, "")}/admin/dashboard`;
        } else {
          router.replace("/home");
        }
      } else if (role === "vendor") {
        window.location.href = "https://vendor.melachow.com/vendors/dashboard";
      } else if (role === "rider") {
        window.location.href = "https://rider.melachow.com/rider/dashboard";
      } else {
        // Default to customer home
        router.replace("/home");
      }
    }, remainingDelay);

    return () => clearTimeout(timer);
  }, [user, hasCheckedSession, hasCachedSession, isLoading, isFetching, error, router]);

  if (pendingPaymentPath) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-zinc-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
          <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            Verifying your payment...
          </p>
        </div>
      </div>
    );
  }

  if (process.env.NEXT_PUBLIC_MOBILE_BUILD === "true") {
    return (
      <div
        className="fixed inset-0 flex items-center justify-center bg-[#EA580C]"
        role="status"
        aria-label="Opening MelaChow"
      >
        {hasCheckedSession && !isFetching && Boolean(error) && (
          <div className="mx-5 max-w-sm rounded-2xl bg-white p-4 text-center shadow-xl">
            <p className="text-sm font-semibold text-zinc-900">We couldn&apos;t connect to MelaChow.</p>
            <p className="mt-1 text-xs text-zinc-600">Check your connection and try again.</p>
            <button type="button" onClick={() => refetchProfile()} className="mt-3 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white">
              Retry
            </button>
          </div>
        )}
      </div>
    );
  }

  return <SplashScreen startupError={hasCheckedSession && !isFetching && Boolean(error)} onRetry={() => refetchProfile()} />;
}
