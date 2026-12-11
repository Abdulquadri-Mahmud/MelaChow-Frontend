"use client";

import React, { useEffect, useState } from "react";
import { useUserStorage } from "@/app/hooks/useUserStorage";
import { usePathname, useRouter } from "next/navigation";
import SplashScreen from "@/app/components/SplashScreen";
import CustomerLogoutHandler from "./CustomerLogoutHandler";

// Routes accessible to guests (no login required — sign-in is requested at checkout or account-only actions)
const GUEST_ALLOWED_ROUTES = [
    "/",
    "/home",
    "/go",
    "/go/shop",
    "/go/send",
    "/orders",
    "/cart",
    "/support",
    "/profile",
    "/all-restaurants",
    "/all-foods",
    "/search",
    "/trending-foods",
    "/trending-restaurants",
    "/faqs",
    "/get-help",
    "/verify-payment",
    "/profile/wallet/verify",
];

export default function CustomerBootstrapper({ children }) {
    const pathname = usePathname();
    const router = useRouter();

    // Monitor User Auth State ONLY
    const { user, hasCheckedSession, hasCachedSession, error, refetchProfile } = useUserStorage();

    // Check if current route is guest-allowed or public resource
    const normalizedPath = (pathname || "").replace(/\/+$/, "") || "/";
    const isGuestAllowedRoute = GUEST_ALLOWED_ROUTES.some(route => normalizedPath === route);
    const isPaymentVerifyRoute =
        normalizedPath.startsWith("/verify-payment") ||
        normalizedPath.startsWith("/profile/wallet/verify");
    const isRestaurantRoute = pathname?.startsWith("/restaurants/");
    const isFoodDetailsRoute = pathname?.startsWith("/food-details/");
    const isComboDetailsRoute = pathname?.startsWith("/combo-details/");

    // Determine if user is authenticated
    const isAuthenticated = !!user;

    const [isRedirecting, setIsRedirecting] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    useEffect(() => {
        if (isAuthenticated && typeof window !== "undefined") {
            sessionStorage.removeItem("melachow_logout_transition");
        }
    }, [isAuthenticated]);

    useEffect(() => {
        let safetyTimer = null;
        const showLogoutState = () => {
            setIsLoggingOut(true);
            if (safetyTimer) clearTimeout(safetyTimer);
            // Failsafe: never allow "Signing out..." to stay stuck forever
            safetyTimer = setTimeout(() => {
                try { sessionStorage.removeItem("melachow_logout_transition"); } catch {}
                setIsLoggingOut(false);
            }, 4000);
        };
        const clearLogoutState = () => {
            if (safetyTimer) clearTimeout(safetyTimer);
            try { sessionStorage.removeItem("melachow_logout_transition"); } catch {}
            setIsLoggingOut(false);
        };
        window.addEventListener("customer:logout-start", showLogoutState);
        window.addEventListener("customer:logout-end", clearLogoutState);
        return () => {
            if (safetyTimer) clearTimeout(safetyTimer);
            window.removeEventListener("customer:logout-start", showLogoutState);
            window.removeEventListener("customer:logout-end", clearLogoutState);
        };
    }, []);

    // If a stale logout transition flag ever survives into a guest/public route
    // (e.g. via Android back gesture), clear it immediately so the user is never trapped.
    useEffect(() => {
        if (!isLoggingOut && typeof window !== "undefined" && sessionStorage.getItem("melachow_logout_transition") === "1") {
            sessionStorage.removeItem("melachow_logout_transition");
        }
    }, [pathname, isLoggingOut]);

    // ✅ Debug logging
    useEffect(() => {
        if (process.env.NODE_ENV === 'development') {
            console.log('[CustomerBootstrapper] 🔐 User Auth Check:', {
                pathname,
                hasCheckedSession,
                isAuthenticated,
                user: !!user,
            });
        }
    }, [pathname, hasCheckedSession, isAuthenticated, user]);

    useEffect(() => {
        // Only process after auth is resolved
        if (!hasCheckedSession || error) return;

        // Check if this is a protected route
        const isProtectedRoute = !isGuestAllowedRoute && !isPaymentVerifyRoute && !isRestaurantRoute && !isFoodDetailsRoute && !isComboDetailsRoute;

        // Only redirect if route is protected AND user is not authenticated
        if (isProtectedRoute && !isAuthenticated && !isRedirecting) {
            if (sessionStorage.getItem("melachow_logout_transition") === "1") return;
            try {
                if (pathname && pathname.startsWith("/") && !pathname.startsWith("/auth/")) {
                    sessionStorage.setItem("melachow_post_login_redirect", pathname);
                }
            } catch {
                // ignore storage errors
            }
            console.log('[CustomerBootstrapper] Redirecting unauthenticated user from protected route:', pathname);
            setIsRedirecting(true);
            if (process.env.NEXT_PUBLIC_MOBILE_BUILD === "true") {
                window.location.replace("/auth/signin/");
            } else {
                router.replace("/auth/signin");
            }
        }
    }, [
        hasCheckedSession,
        error,
        isAuthenticated,
        pathname,
        isGuestAllowedRoute,
        isPaymentVerifyRoute,
        isRestaurantRoute,
        isFoodDetailsRoute,
        router,
        isRedirecting
    ]);

    // Reset redirecting flag when pathname changes
    useEffect(() => {
        setIsRedirecting(false);
    }, [pathname]);

    // Automatically retry profile validation when connection returns
    useEffect(() => {
        if (typeof window === "undefined") return;
        const handleReconnect = () => {
            if (error || !hasCheckedSession) {
                refetchProfile?.();
            }
        };
        const handleVisibility = () => {
            if (document.visibilityState === "visible") handleReconnect();
        };
        window.addEventListener("online", handleReconnect);
        document.addEventListener("visibilitychange", handleVisibility);
        return () => {
            window.removeEventListener("online", handleReconnect);
            document.removeEventListener("visibilitychange", handleVisibility);
        };
    }, [error, hasCheckedSession, refetchProfile]);

    // Never replace an active page with SplashScreen on slow/bad network.
    // Let the current page render its own skeletons while profile/data queries
    // retry and auto-recover once connectivity returns.
    const isProtectedRoute = !isGuestAllowedRoute && !isPaymentVerifyRoute && !isRestaurantRoute && !isFoodDetailsRoute;
    if (isLoggingOut) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-white dark:bg-zinc-950">
                <div className="flex flex-col items-center gap-3">
                    <div className="h-7 w-7 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
                    <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Signing out...</p>
                </div>
            </div>
        );
    }
    if (isProtectedRoute && isRedirecting) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-white dark:bg-zinc-950">
                <div className="h-7 w-7 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
            </div>
        );
    }

    return (
        <div>
            {children}
            <CustomerLogoutHandler />
        </div>
    );
}
