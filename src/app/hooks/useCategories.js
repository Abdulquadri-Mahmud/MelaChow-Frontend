"use client";

import { useQuery } from "@tanstack/react-query";
import axios from "axios";

const CATEGORIES_CACHE_KEY = "melachow_public_categories_v1";

const readCachedCategories = () => {
    if (typeof window === "undefined") return { data: undefined, savedAt: 0 };
    try {
        const raw = window.localStorage.getItem(CATEGORIES_CACHE_KEY);
        if (!raw) return { data: undefined, savedAt: 0 };
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.categories) && parsed.categories.length > 0) {
            return {
                data: parsed.categories,
                savedAt: Number(parsed.savedAt) || 0,
            };
        }
    } catch {
        // Ignore storage read errors
    }
    return { data: undefined, savedAt: 0 };
};

const writeCachedCategories = (categories) => {
    if (typeof window === "undefined" || !Array.isArray(categories)) return;
    try {
        window.localStorage.setItem(
            CATEGORIES_CACHE_KEY,
            JSON.stringify({ categories, savedAt: Date.now() })
        );
    } catch {
        // Ignore storage write errors
    }
};

/**
 * Custom hook to fetch categories with persistent localStorage caching + slow-network retry
 * Settings:
 * - Instant render from localStorage on cold app launch
 * - staleTime: 1 hour (background refresh when stale)
 * - gcTime: Infinity (kept in memory cache indefinitely)
 * - Automatic retry + reconnect recovery on poor networks
 */
export const useCategories = () => {
    const cached = readCachedCategories();

    return useQuery({
        queryKey: ["categories_public"],
        queryFn: async () => {
            const res = await axios.get("/api/categories/public", {
                withCredentials: true,
                maxContentLength: Infinity,
                maxBodyLength: Infinity,
                timeout: 20000,
            });

            if (!res.data || !res.data.success) {
                throw new Error("Failed to fetch categories");
            }

            const list = Array.isArray(res.data.data) ? res.data.data : [];
            if (list.length > 0) {
                writeCachedCategories(list);
            }
            return list;
        },
        initialData: cached.data,
        initialDataUpdatedAt: cached.savedAt || 0,
        retry: 3,
        retryDelay: (attemptIndex) => Math.min(1500 * 2 ** attemptIndex, 8000),
        staleTime: 1000 * 60 * 60, // 1 hour
        gcTime: Infinity,
        refetchOnWindowFocus: false,
        refetchOnMount: true,
        refetchOnReconnect: true,
    });
};
