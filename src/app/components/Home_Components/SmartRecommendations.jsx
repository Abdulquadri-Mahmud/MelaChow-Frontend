"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
    Clock,
    TrendingUp,
    Heart,
    Bike,
    Star,
} from "lucide-react";
import { getRecommendations } from "@/app/lib/api";
import { getCoordinates, getDeliveryEtaLabel } from "@/app/lib/deliveryEta";
import { getNearbyVendors } from "@/app/lib/userApi";
import { useLocationStore } from "@/app/store/userLocationStore";
import { getVendorOpenAndCloseStatus } from "@/app/lib/vendor-time/OpenOrClose";
import { useFoodModalStore } from "@/app/store/foodModalStore";
import { setFoodDiscoveryContext } from "@/app/lib/analytics/discoveryAttribution";

const DIETARY_COLORS = {
  veg: "bg-green-100 text-green-700",
  vegan: "bg-emerald-100 text-emerald-700",
  halal: "bg-teal-100 text-teal-700",
  kosher: "bg-blue-100 text-blue-700",
  "non-veg": "bg-red-100 text-red-700",
};

const RecommendationCard = ({ food, customerAddress, nearbyVendor, discoverySource = "home_recommended", position }) => {
    const [liked, setLiked] = useState(false);
    const vendor = { ...(nearbyVendor || {}), ...(food.restaurant || food.vendor || {}) };
    const resolvedDeliveryFee = food.hasActiveDeliveryPromo || nearbyVendor?.hasActiveDeliveryPromo
        ? 0
        : food.deliveryQuote?.deliveryFee != null
            ? Number(food.deliveryFee ?? food.deliveryQuote.deliveryFee)
            : nearbyVendor?.deliveryFee != null
                ? Number(nearbyVendor.deliveryFee)
                : Number(food.deliveryFee ?? vendor?.deliveryFee ?? 0);
    const eta = getCoordinates(customerAddress) && (getCoordinates(vendor) || getCoordinates(vendor.address))
        ? getDeliveryEtaLabel(customerAddress, vendor, vendor.estimatedDeliveryTime)
        : "ETA at checkout";
    const status = getVendorOpenAndCloseStatus(vendor?.openingHours);
    const isOpen = status.startsWith("Open now");
    const openFoodModal = useFoodModalStore(state => state.openFoodModal);

    return (
        <div
            onClick={() => {
                setFoodDiscoveryContext(food._id, {
                    discovery_source: discoverySource,
                    position,
                    is_recommended: discoverySource === "home_recommended",
                    is_popular: discoverySource === "home_popular_nearby" || Boolean(food.is_popular),
                    is_featured: Boolean(food.is_featured),
                });
                openFoodModal(food._id, { food: { ...food, deliveryFee: resolvedDeliveryFee } });
            }}
            className="group shrink-0 snap-start overflow-hidden rounded-xl border border-zinc-100 bg-white transition-all duration-300 dark:border-zinc-800 dark:bg-zinc-900"
            style={{ width: "75vw", maxWidth: "280px" }}
        >
            {/* Image Container */}
            <div className="relative h-[120px] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-800">
                <img
                    src={food.image || "/placeholder.jpg"}
                    alt={food.name}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                />
                
                <span className={`absolute left-2 top-2 rounded-full px-2 py-1 text-[9px] font-bold text-white ${
                    isOpen ? "bg-emerald-600" : "bg-zinc-700"
                }`}>
                    {isOpen ? "Open now" : "Closed"}
                </span>

                {/* Dietary Badge - Bottom Left */}
                {food.dietary_type && food.dietary_type !== "mixed" && (
                    <div className="absolute bottom-2 left-2">
                        <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${DIETARY_COLORS[food.dietary_type] || "bg-zinc-100 text-zinc-500"}`}>
                            {food.dietary_type}
                        </span>
                    </div>
                )}
            </div>

            {/* Info Block */}
            <div className="px-2 pt-2.5 pb-3">
                {/* Row 1: Name + Heart */}
                <div className="flex justify-between items-center gap-2">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white truncate max-w-[calc(100%-28px)]">
                        {food.name}
                    </h3>
                    <button
                        onClick={(e) => { e.stopPropagation(); setLiked(!liked); }}
                        className="transition-colors"
                    >
                        <Heart
                            size={18}
                            className={liked ? "fill-red-500 text-red-500" : "text-gray-400"}
                            strokeWidth={liked ? 0 : 1.5}
                        />
                    </button>
                </div>

                {/* Row 2: Vendor Name • Location */}
                <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate mt-0.5">
                    {vendor?.storeName} {" \u2022 "} {vendor?.city || "Nearby"}
                </p>

                <div className="mt-2 flex items-center justify-between gap-2 text-[10px]">
                    <div className="flex min-w-0 items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                        <Bike size={13} className="shrink-0" />
                        <span className="shrink-0">{resolvedDeliveryFee === 0 ? "Free" : `₦${resolvedDeliveryFee.toLocaleString()}`}</span>
                        <span className="text-zinc-300">|</span>
                        <span className="truncate">{eta}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5 text-zinc-900 dark:text-white">
                        <Star size={11} className="fill-amber-400 text-amber-400" />
                        <span className="font-semibold">{Number(food.rating || vendor?.rating || 0).toFixed(1)}</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

// --- Recommendation Section Layout ---
const RecommendationSection = ({ title, icon: Icon, items, customerAddress, nearbyVendorById, discoverySource = "home_recommended", accentColor = "text-orange-600", accentBg = "bg-orange-100" }) => {
    if (!items || items.length === 0) return null;
 
    return (
        <div className="mt-0.5 px-0">
            {/* Header */}
            <div className="mb-1.5 flex items-center justify-between px-2">
                <div className="flex items-center gap-2">
                    <div className={`p-1.5 rounded-lg ${accentBg}`}>
                        <Icon className={accentColor} size={15} />
                    </div>
                    <h2 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight capitalize">
                        {title}
                    </h2>
                </div>

            </div>
 
            <div
                className="flex gap-3 overflow-x-auto scroll pb-1.5 snap-x snap-mandatory scrollbar-hide no-scrollbar"
                style={{ scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch" }}
            >
                {items.map((food, idx) => (
                    <RecommendationCard key={food._id} food={food} customerAddress={customerAddress} nearbyVendor={nearbyVendorById.get(String((food.restaurant || food.vendor)?._id))} discoverySource={discoverySource} position={idx + 1} />
                ))}
            </div>
        </div>
    );
};

// --- Main Container ---
export default function SmartRecommendations({ user }) {
    const hasLoggedInEmptyAddresses = Boolean(user && (!Array.isArray(user.addresses) || user.addresses.length === 0));
    const customerAddress = user?.addresses?.find((address) => address.isDefault) || user?.addresses?.[0];
    const customerAddressId = customerAddress?._id || customerAddress?.id || null;
    const { userLocation } = useLocationStore();
    const savedCoords = getCoordinates(customerAddress);
    const guestCoords =
        !user && Number.isFinite(Number(userLocation?.lat)) && Number.isFinite(Number(userLocation?.lng))
            ? { lat: Number(userLocation.lat), lng: Number(userLocation.lng) }
            : null;
    const customerCoords = savedCoords || guestCoords;
    const targetCity = hasLoggedInEmptyAddresses
        ? ""
        : user
            ? (customerAddress?.city || customerAddress?.cityName || userLocation?.city || "")
            : (userLocation?.city || "");
    const targetState = hasLoggedInEmptyAddresses
        ? ""
        : user
            ? (customerAddress?.state || customerAddress?.stateName || userLocation?.state || "")
            : (userLocation?.state || "");
    const canQueryNearby = !hasLoggedInEmptyAddresses && Boolean(customerAddressId || customerCoords || (targetCity && targetState));

    const { data: nearbyData } = useQuery({
        queryKey: ["vendors-nearby", targetCity, targetState, customerAddressId, customerCoords?.lat, customerCoords?.lng],
        queryFn: () => getNearbyVendors({
            city: targetCity || undefined,
            state: targetState || undefined,
            addressId: customerAddressId || undefined,
            lat: customerCoords?.lat,
            lng: customerCoords?.lng,
        }),
        enabled: canQueryNearby,
        staleTime: 5 * 60 * 1000,
        gcTime: 10 * 60 * 1000,
    });
    const nearbyVendorById = useMemo(
        () => new Map((nearbyData?.vendors || []).map((vendor) => [String(vendor._id), vendor])),
        [nearbyData]
    );

    const { data: recommendations, isLoading, isError } = useQuery({
        queryKey: ["smartRecommendations", targetCity, targetState, customerAddressId, customerCoords?.lat, customerCoords?.lng],
        queryFn: () => getRecommendations({
            city: targetCity || undefined,
            state: targetState || undefined,
            addressId: customerAddressId || undefined,
            lat: customerCoords?.lat,
            lng: customerCoords?.lng,
        }),
        enabled: canQueryNearby,
        staleTime: 1000 * 60 * 5,
        retry: 3,
        retryDelay: (attemptIndex) => Math.min(1500 * 2 ** attemptIndex, 8000),
        refetchOnReconnect: true,
        refetchOnWindowFocus: false,
    });

    if (!canQueryNearby) return null;

    if (isLoading || (isError && !recommendations?.data)) {
        return (
            <div className="mt-1 px-2 space-y-2">
                <div className="flex items-center gap-2 mb-3">
                    <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 animate-pulse" />
                    <div className="w-48 h-6 bg-zinc-100 dark:bg-zinc-800 rounded animate-pulse" />
                </div>
                <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="min-w-[280px] h-[220px] rounded-[24px] bg-zinc-100 dark:bg-zinc-800 animate-pulse flex-none" />
                    ))}
                </div>
            </div>
        );
    }

    if (!recommendations?.success || !recommendations?.data) return null;

    const { meta, data: arrays } = recommendations;
    const popularItems = arrays.trendingNearby?.length
        ? arrays.trendingNearby
        : arrays.underrated?.length
            ? arrays.underrated
            : arrays.budgetFriendly || [];

    return (
        <div className="flex flex-col gap-4 pb-2">
            {/* Popular Near You — always populated without 48h time-decay */}
            <RecommendationSection
                title="Popular Near You"
                icon={TrendingUp}
                items={popularItems}
                customerAddress={customerAddress}
                nearbyVendorById={nearbyVendorById}
                discoverySource="home_popular_nearby"
                accentColor="text-orange-600"
                accentBg="bg-zinc-100 dark:bg-zinc-800"
            />

            {/* Time-aware recommendations; use curated/budget items if no tag matches. */}
            <RecommendationSection
                title={meta?.timeOfDayLabel
                    ? `Recommended for you · ${meta.timeOfDayLabel}`
                    : "Recommended for you"}
                icon={Clock}
                items={arrays.timeOfDay?.length
                    ? arrays.timeOfDay
                    : arrays.underrated?.length
                        ? arrays.underrated
                        : arrays.budgetFriendly}
                customerAddress={customerAddress}
                nearbyVendorById={nearbyVendorById}
                accentColor="text-orange-600"
                accentBg="bg-zinc-100 dark:bg-zinc-800"
            />
        </div>
    );
}
