"use client";

/*
 * PAYLOAD REFERENCE â€” do not guess field names
 *
 * vendor._id
 * vendor.storeName
 * vendor.logo                    â†’ card image (no coverImage on this endpoint)
 * vendor.address.city
 * vendor.deliveryFee             â†’ resolved naira (backend already computed)
 * vendor.rating
 * vendor.ratingCount
 * vendor.openingHours            â†’ passed to getVendorOpenAndCloseStatus()
 * vendor.cuisineTypes            â†’ string[] â€” available but was unused. Now used for chips.
 *
 * Navigate to vendor storefront:
 *   /restaurants/${vendor._id}
 */

import React, { useMemo, useState, useEffect } from "react";
import {
  Utensils, Star, Heart, MapPin, Bike,
  Sparkles, Gift, ChevronRight, Dot, ChefHat, Pizza, Coffee, Globe
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import FreeDeliveryBadge from "@/components/ui/FreeDeliveryBadge";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getNearbyVendors } from "@/app/lib/userApi";
import { getCoordinates, getDeliveryEtaLabel } from "@/app/lib/deliveryEta";
import { getVendorOpenAndCloseStatus } from "@/app/lib/vendor-time/OpenOrClose";
import { useLocationStore } from "@/app/store/userLocationStore";
import { ANALYTICS_EVENTS, trackEvent } from "@/app/lib/analytics/posthog";
import { setRestaurantDiscoveryContext } from "@/app/lib/analytics/discoveryAttribution";

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// SKELETON
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const VendorCardSkeleton = () => (
  <div
    className="flex-shrink-0 rounded overflow-hidden bg-white dark:bg-zinc-900"
    style={{ width: "75vw", maxWidth: "300px" }}
  >
    <div className="w-full h-[160px] bg-zinc-100 dark:bg-zinc-800 animate-pulse" />
    <div className="px-1 pt-3 pb-4 space-y-3">
      <div className="flex justify-between items-center px-1">
        <div className="h-4 bg-zinc-100 dark:bg-zinc-800 animate-pulse rounded-full w-3/4" />
        <div className="h-5 w-5 bg-zinc-100 dark:bg-zinc-800 animate-pulse rounded-full" />
      </div>
      <div className="h-3 bg-zinc-100 dark:bg-zinc-800 animate-pulse rounded-full w-1/2 mx-1" />
    </div>
  </div>
);

const ChipSkeleton = () => (
  <div className="h-8 w-20 bg-zinc-100 dark:bg-zinc-800 animate-pulse rounded-full flex-shrink-0" />
);


// —————————————————————————————————————————————————————————————————————————————
// VENDOR CARD
// —————————————————————————————————————————————————————————————————————————————
const VendorCard = ({ vendor, customerAddress, fullWidth = false, discoverySource = "home_nearby", position, isRecommended = false, arrivedViaPromo = false }) => {
  const queryClient = useQueryClient();
  const status = getVendorOpenAndCloseStatus(vendor.openingHours);
  const isOpen = status.startsWith("Open now");

  return (
    <Link
      href={`/restaurants/${vendor._id}`}
      onClick={() => {
        setRestaurantDiscoveryContext(vendor._id, {
          discovery_source: discoverySource,
          position,
          is_featured: Boolean(vendor.hasActiveDeliveryPromo),
          is_recommended: isRecommended,
          arrived_via_promo: Boolean(arrivedViaPromo || vendor.hasActiveDeliveryPromo),
        });
        queryClient.setQueryData(["vendor-preview", vendor._id], {
          ...vendor,
          logo: vendor.image || vendor.logo,
        });
      }}
      className={`group bg-white dark:bg-zinc-900 rounded-xl overflow-hidden cursor-pointer transition-all duration-300 block ${
        fullWidth ? "w-full" : "flex-shrink-0 snap-start"
      }`}
      style={fullWidth ? undefined : { width: "75vw", maxWidth: "280px" }}
    >
      {/* Image Container */}
      <div className={`relative w-full overflow-hidden bg-zinc-100 dark:bg-zinc-800 ${
        fullWidth ? "h-[160px] sm:h-[200px]" : "h-[120px]"
      }`}>
        {vendor.image ? (
          <Image
            src={vendor.image}
            alt={vendor.storeName}
            fill
            sizes={fullWidth ? "(max-width: 768px) 100vw, 800px" : "(max-width: 640px) 75vw, 280px"}
            className={`w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 ${
              !isOpen ? "grayscale-[30%]" : ""
            }`}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-zinc-50 dark:bg-zinc-800">
            <Utensils className="text-zinc-300 dark:text-zinc-600" size={40} />
          </div>
        )}

        <span className={`absolute left-2.5 top-2.5 rounded-full px-2 py-1 text-[9px] font-bold text-white ${
          isOpen ? "bg-emerald-600" : "bg-zinc-700"
        }`}>
          {isOpen ? "Open now" : "Closed"}
        </span>

        {/* Floating Promo Badge - Conditionally shown if delivery is free */}
        {vendor.hasActiveDeliveryPromo ? (
          <div className="absolute bottom-3 right-3 flex items-center">
            <FreeDeliveryBadge type="vendor" />
          </div>
        ) : (!vendor.deliveryFee || vendor.deliveryFee === 0) ? (
          <div className="absolute bottom-3 right-3 bg-[#FFF9E5] border border-black/10 px-3 py-1.5 rounded-[12px] flex items-center gap-2">
            <Gift size={14} className="text-orange-500" />
            <span className="text-[10px] font-semibold text-zinc-800 tracking-tight">
              Free delivery on all orders
            </span>
          </div>
        ) : null}
      </div>

      {/* Info Section */}
      <div className="px-1 pt-3 pb-4">
        {/* Title Row */}
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-[15px] font-semibold text-zinc-900 dark:text-white truncate">
            {vendor.storeName} - {vendor.city}
          </h3>
        </div>

        {/* Metadata Row */}
        <div className="flex items-center justify-between text-[11px] font-medium">
          <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
            {/* Payment/Offer Icon */}
            <div className="w-5 h-5 rounded-full bg-orange-100 dark:bg-indigo-900/30 flex items-center justify-center">
              <Globe size={10} className="text-orange-600 dark:text-indigo-400" />
            </div>

            <span className="text-zinc-300">|</span>

            {/* Delivery */}
            <div className="flex items-center gap-1">
              <Bike size={14} className="text-zinc-800 dark:text-zinc-200" />
              <span className="text-zinc-800 dark:text-zinc-200">
                From {!vendor.deliveryFee || vendor.deliveryFee === 0 ? "Free" : `${vendor.deliveryFee}`}
              </span>
            </div>
            <span className="text-zinc-300">|</span>
            <span className="whitespace-nowrap text-[10px] text-zinc-700 dark:text-zinc-300">
              {getDeliveryEtaLabel(customerAddress, vendor, vendor.estimatedDeliveryTime)}
            </span>

          </div>

          {/* Rating */}
          <div className="flex items-center gap-1">
            <Star size={14} className="fill-yellow-400 text-yellow-400" />
            <span className="text-zinc-900 dark:text-white font-semiboldd">
              {Number(vendor.rating || 0) === 0 ? "New" : Number(vendor.rating).toFixed(1)}
            </span>
            {vendor.ratingCount > 0 && (
              <span className="text-zinc-400 text-[10px]">({vendor.ratingCount})</span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
};

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// SECTION HEADER
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const SectionHeader = ({ title, subtitle }) => (
  <div className="flex items-center justify-between px-2 mb-1.5">
    <div>
      <h2 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">
        {title}
      </h2>
      {subtitle && (
        <p className="text-[9px] font-semibold uppercase tracking-wide text-zinc-400 mt-0.5">
          {subtitle}
        </p>
      )}
    </div>
  </div>
);

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// HORIZONTAL VENDOR ROW
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const VendorRow = ({ vendors, customerAddress, discoverySource = "home_nearby", isRecommended = false, arrivedViaPromo = false }) => (
  <div
    className="flex overflow-x-auto scroll gap-3 pb-1.5 scrollbar-hide no-scrollbar"
    style={{ scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch" }}
  >
    {vendors.map((v, idx) => (
      <VendorCard key={v._id} vendor={v} customerAddress={customerAddress} discoverySource={discoverySource} position={idx + 1} isRecommended={isRecommended} arrivedViaPromo={arrivedViaPromo} />
    ))}
  </div>
);

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// EMPTY STATE
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const EmptyState = ({ city, selectedCuisine, onClear }) => (
  <div className="px-4">
    <div className="bg-orange-50/50 dark:bg-orange-500/5 rounded-[24px] p-8 text-center border border-orange-100/50 dark:border-orange-500/20 flex flex-col items-center">
      <div className="bg-white dark:bg-zinc-800 p-3 rounded-full mb-3">
        <MapPin className="text-orange-500" size={24} />
      </div>
      {selectedCuisine ? (
        <>
          <h3 className="font-semibold text-zinc-900 dark:text-white text-base mb-1">
            No {selectedCuisine} restaurants yet
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-[240px] leading-relaxed mb-4">
            We don't have any {selectedCuisine} vendors in {city} right now.
          </p>
          <button
            onClick={onClear}
            className="text-[10px] font-medium uppercase tracking-widest text-orange-600 border border-orange-300 px-4 py-2 rounded-full"
          >
            Show all restaurants
          </button>
        </>
      ) : (
        <>
          <h3 className="font-semibold text-zinc-900 dark:text-white text-base mb-1">
            Coming Soon to {city}!
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-[240px] leading-relaxed">
            We're onboarding restaurants in your area. Get your appetite ready!
          </p>
        </>
      )}
    </div>
  </div>
);

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// MAIN EXPORT
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export default function VendorList({ user, onOpenGuestLocation }) {
  const [mounted, setMounted] = React.useState(false);
  const { userLocation, syncWithUserAddress } = useLocationStore();
  const searchParams = useSearchParams();
  const filterFreeDelivery =
    searchParams.get("freeDelivery") === "true" ||
    searchParams.get("promo") === "free-delivery";
  const hasLoggedInEmptyAddresses = Boolean(user && (!Array.isArray(user.addresses) || user.addresses.length === 0));
  const customerAddress = user?.addresses?.find((address) => address.isDefault) || user?.addresses?.[0];
  const customerAddressId = customerAddress?._id || customerAddress?.id || null;
  const savedCoords = getCoordinates(customerAddress);
  const guestCoords =
    !user && Number.isFinite(Number(userLocation?.lat)) && Number.isFinite(Number(userLocation?.lng))
      ? { lat: Number(userLocation.lat), lng: Number(userLocation.lng) }
      : null;
  const customerCoords = savedCoords || guestCoords;
  const resolvedCity = hasLoggedInEmptyAddresses
    ? ""
    : user
      ? (customerAddress?.city || customerAddress?.cityName || userLocation?.city || "")
      : (userLocation?.city || "");
  const resolvedState = hasLoggedInEmptyAddresses
    ? ""
    : user
      ? (customerAddress?.state || customerAddress?.stateName || userLocation?.state || "")
      : (userLocation?.state || "");
  const canQueryNearby = !hasLoggedInEmptyAddresses && Boolean(customerAddressId || customerCoords || (resolvedCity && resolvedState));

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (user) {
      syncWithUserAddress(user);
    }
  }, [user, syncWithUserAddress]);

  const { data: responseData, isLoading, isError } = useQuery({
    queryKey: ["vendors-nearby", resolvedCity, resolvedState, customerAddressId, customerCoords?.lat, customerCoords?.lng],
    queryFn: () =>
      getNearbyVendors({
        city: resolvedCity || undefined,
        state: resolvedState || undefined,
        addressId: customerAddressId || undefined,
        lat: customerCoords?.lat,
        lng: customerCoords?.lng,
      }),
    enabled: canQueryNearby && mounted,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

  const allVendors = useMemo(() => {
    const raw = responseData?.vendors || [];
    const normalized = raw.map((v) => ({
      _id: v._id,
      storeName: v.storeName,
      createdAt: v.createdAt,
      city: v.address?.city,
      image: v.logo || null,
      deliveryFee: v.deliveryFee ?? 0,
      rating: v.rating || 0,
      ratingCount: v.ratingCount || 0,
      openingHours: v.openingHours,
      coordinates: v.coordinates || v.address?.coordinates,
      latitude: v.address?.latitude,
      longitude: v.address?.longitude,
      address: v.address,
      estimatedDeliveryTime: v.estimatedDeliveryTime,
      cuisineTypes: v.cuisineTypes || [],
      locationStatus: v.locationStatus || "approved",
      hasActiveDeliveryPromo: v.hasActiveDeliveryPromo || false,
      activeDeliveryPromo: v.activeDeliveryPromo || null,
      badge: null,
      isOpen: getVendorOpenAndCloseStatus(v.openingHours).startsWith("Open now"),
    }));

    if (filterFreeDelivery) {
      return normalized.filter((v) => v.hasActiveDeliveryPromo === true);
    }

    return normalized;
  }, [responseData, filterFreeDelivery]);

  // â”€â”€ Cuisine chips â€” deduplicated across all vendors â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const cuisineOptions = useMemo(() => {
    const counts = {};
    allVendors.forEach((v) => {
      (v.cuisineTypes || []).forEach((c) => {
        const key = c.trim();
        if (key) counts[key] = (counts[key] || 0) + 1;
      });
    });
    // Sort by frequency so most common cuisines appear first
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);
  }, [allVendors]);


  const { topRatedVendors, nearbyVendors } = useMemo(() => {
    // Bayesian weighted score (m = 5, baseline C = 4.0) so proven restaurants
    // with many strong reviews rank fairly alongside single-review 5-star spots.
    const BAYESIAN_M = 5;
    const BAYESIAN_C = 4.0;
    const weightedScore = (v) => {
      const r = Number(v.rating || 0);
      const count = Math.max(0, Number(v.ratingCount || 0));
      return (count / (count + BAYESIAN_M)) * r + (BAYESIAN_M / (count + BAYESIAN_M)) * BAYESIAN_C;
    };
    const byWeightedRating = (a, b) =>
      weightedScore(b) - weightedScore(a) ||
      Number(b.rating || 0) - Number(a.rating || 0) ||
      Number(b.ratingCount || 0) - Number(a.ratingCount || 0);

    // Top Rated: 3.5+ stars within the discovery radius, sorted by weighted score
    const ratedHigh = allVendors
      .filter((v) => Number(v.rating || 0) >= 3.5)
      .sort(byWeightedRating)
      .slice(0, 10);
    const topRated = ratedHigh.length > 0
      ? ratedHigh
      : allVendors.filter((v) => Number(v.rating || 0) > 0).sort(byWeightedRating).slice(0, 10);

    return {
      topRatedVendors: topRated,
      nearbyVendors: allVendors.slice(0, 10),
    };
  }, [allVendors]);

  const lastListTrackedKeyRef = React.useRef(null);
  React.useEffect(() => {
    if (!mounted || isLoading || isError) return;
    const listKey = `${userLocation?.city || ""}|${userLocation?.state || ""}|${filterFreeDelivery}|${allVendors.length}`;
    if (lastListTrackedKeyRef.current === listKey) return;
    lastListTrackedKeyRef.current = listKey;

    trackEvent(
      ANALYTICS_EVENTS.RESTAURANT_LIST_VIEWED,
      {
        list_source: filterFreeDelivery ? "home_promo_free_delivery" : "home_nearby",
        restaurant_count: allVendors.length,
        top_rated_count: topRatedVendors.length,
        city: userLocation?.city,
        state: userLocation?.state,
        filter_free_delivery: filterFreeDelivery,
      },
      { dedupeKey: `restaurant_list_viewed:${listKey}`, dedupeWindowMs: 2000 }
    );

    if (filterFreeDelivery) {
      trackEvent(
        ANALYTICS_EVENTS.RESTAURANT_FILTER_APPLIED,
        {
          filter_type: "promo",
          filter_value: "free_delivery",
          results_count: allVendors.length,
          list_source: "home_nearby",
        },
        { dedupeKey: `restaurant_filter_free_delivery:${listKey}`, dedupeWindowMs: 2000 }
      );
    }
  }, [mounted, isLoading, isError, allVendors.length, topRatedVendors.length, userLocation?.city, userLocation?.state, filterFreeDelivery]);

  // ── Guest without location yet ───────────────────────────────────────────────────────────────
  if (mounted && !user && !canQueryNearby) {
    return (
      <div className="px-2 py-2">
        <div className="rounded-2xl border border-orange-100 dark:border-orange-500/20 bg-orange-50/60 dark:bg-orange-500/10 p-5 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white dark:bg-zinc-900 shadow-xs">
            <MapPin className="text-orange-500" size={20} />
          </div>
          <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
            Find restaurants near you
          </h3>
          <p className="mx-auto mt-1 max-w-[260px] text-xs text-zinc-500 dark:text-zinc-400">
            Share your location or pick your area to browse nearby kitchens and menus.
          </p>
          {typeof onOpenGuestLocation === "function" && (
            <button
              type="button"
              onClick={onOpenGuestLocation}
              className="mt-3.5 inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-orange-600/20 active:scale-95 transition"
            >
              <MapPin size={14} />
              Set Your Location
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── Loading / Network Error (keep skeleton rendering until data loads) ───────────────────────
  if (!mounted || isLoading || (isError && allVendors.length === 0)) {
    return (
      <div className="space-y-4 pb-2">
        {/* Chip skeletons */}
        <div className="flex gap-2 overflow-x-auto scrollbar-hide no-scrollbar">
          {[1, 2, 3, 4].map((n) => <ChipSkeleton key={n} />)}
        </div>
        {/* Card skeletons */}
        <div>
          <div className="h-5 w-40 bg-zinc-100 dark:bg-zinc-800 animate-pulse rounded-md mb-3 mx-4" />
          <div className="flex gap-3 overflow-x-auto scrollbar-hide no-scrollbar">
            {[1, 2, 3].map((n) => <VendorCardSkeleton key={n} />)}
          </div>
        </div>
      </div>
    );
  }
  // if (!userLocation) return null; // Remove this to allow rendering even without location (it will hit empty state or skeleton)


  // ── Empty state (no vendors at all in this city) ──────────────────────────────────────────
  if (allVendors.length === 0) {
    return (
      <div className="px-0 mb-6">
        <div className="flex items-center gap-2 px-4 mb-4">
          <div className="bg-zinc-100 dark:bg-zinc-800 p-1.5 rounded-lg">
            <Sparkles className="text-orange-600 fill-orange-600" size={18} />
          </div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-white tracking-tight">
            Restaurants Near You
          </h2>
        </div>
        {filterFreeDelivery ? (
          <div className="px-4">
            <div className="rounded-[24px] border border-orange-100 bg-orange-50/70 p-6 text-center dark:border-orange-500/20 dark:bg-orange-500/10">
              <Gift className="mx-auto mb-3 text-orange-500" size={28} />
              <h3 className="text-base font-medium text-zinc-900 dark:text-white">
                No free-delivery restaurants right now
              </h3>
              <p className="mx-auto mt-2 max-w-[260px] text-xs font-semibold leading-relaxed text-zinc-500 dark:text-zinc-400">
                The campaign may have ended, reached its claim limit, or no participating restaurant is available in {userLocation?.city || "your area"}.
              </p>
              <button
                onClick={() => window.location.href = "/home"}
                className="mt-4 rounded-full border border-orange-200 bg-white px-4 py-2 text-[10px] font-medium uppercase tracking-widest text-orange-600 dark:border-orange-500/30 dark:bg-zinc-900"
              >
                Show all restaurants
              </button>
            </div>
          </div>
        ) : (
          <EmptyState
            city={userLocation?.city}
            selectedCuisine={null}
            onClear={() => {}}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1.5 pb-0">
      {filterFreeDelivery && (
        <div className="mx-2 mb-1 flex items-center justify-between gap-3 rounded border border-orange-100 bg-orange-50 px-3 py-2 dark:border-orange-500/20 dark:bg-orange-500/10">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-widest text-orange-600">
              Free delivery campaign
            </p>
            <p className="truncate text-[10px] font-semibold text-orange-600/80 dark:text-orange-300/80">
              Showing restaurants eligible for sponsored delivery
            </p>
          </div>
          <button
            onClick={() => window.location.href = "/home"}
            className="shrink-0 rounded border border-orange-200 px-2 py-1 text-[10px] font-medium uppercase tracking-widest text-orange-500 dark:border-orange-500/30"
          >
            Clear
          </button>
        </div>
      )}


      {/* Top Rated */}
      {topRatedVendors.length > 0 && (
        <div>
          <SectionHeader
            title={
              <span className="flex items-center gap-2">
                <Star size={18} className="text-orange-500 fill-orange-500" />
                Top Rated
              </span>
            }
            subtitle="Highly recommended by local foodies"
          />
          <VendorRow vendors={topRatedVendors} customerAddress={customerAddress} discoverySource="home_top_rated" isRecommended={true} arrivedViaPromo={filterFreeDelivery} />
        </div>
      )}

      {nearbyVendors.length > 0 && (
        <div>
          <SectionHeader title="Restaurants Near You" />
          <VendorRow vendors={nearbyVendors} customerAddress={customerAddress} discoverySource={filterFreeDelivery ? "home_promo_free_delivery" : "home_nearby"} arrivedViaPromo={filterFreeDelivery} />
        </div>
      )}

    </div>
  );
}
