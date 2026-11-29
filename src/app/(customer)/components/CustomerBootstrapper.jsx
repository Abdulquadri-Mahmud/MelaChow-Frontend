"use client";

import React, { useEffect, useState } from "react";
import { useUserStorage } from "@/app/hooks/useUserStorage";
import { usePathname, useRouter } from "next/navigation";
import SplashScreen from "@/app/components/SplashScreen";
import CustomerLogoutHandler from "./CustomerLogoutHandler";

// Routes that should be accessible to guests (no auth required)
// NOTE: /home is intentionally NOT here — it requires authentication.
// Unauthenticated users (expired token) must be redirected to /auth/signin.
const GUEST_ALLOWED_ROUTES = [
    "/",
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
        const showLogoutState = () => setIsLoggingOut(true);
        window.addEventListener("customer:logout-start", showLogoutState);
        return () => window.removeEventListener("customer:logout-start", showLogoutState);
    }, []);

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
        const isProtectedRoute = !isGuestAllowedRoute && !isPaymentVerifyRoute && !isRestaurantRoute && !isFoodDetailsRoute;

        // Only redirect if route is protected AND user is not authenticated
        if (isProtectedRoute && !isAuthenticated && !isRedirecting) {
            if (sessionStorage.getItem("melachow_logout_transition") === "1") return;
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

    // Keep branded content on screen until a protected page is safe to paint.
    // Returning users with a cached session paint immediately while background
    // revalidation runs; a 401 clears user and triggers redirect to /auth/signin.
    const isProtectedRoute = !isGuestAllowedRoute && !isPaymentVerifyRoute && !isRestaurantRoute && !isFoodDetailsRoute;
    const isLogoutTransition =
        isLoggingOut ||
        (typeof window !== "undefined" && sessionStorage.getItem("melachow_logout_transition") === "1");
    if (isLogoutTransition) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-white dark:bg-zinc-950">
                <div className="flex flex-col items-center gap-3">
                    <div className="h-7 w-7 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
                    <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Signing out...</p>
                </div>
            </div>
        );
    }
    if (isProtectedRoute && !hasCachedSession && error) {
        return <SplashScreen startupError onRetry={() => refetchProfile()} />;
    }
    if (isProtectedRoute && ((!hasCheckedSession && !hasCachedSession) || !isAuthenticated || isRedirecting)) {
        return <SplashScreen />;
    }

    return (
        <div>
            {children}
            <CustomerLogoutHandler />
        </div>
    );
}
