"use client";

import { useState, useEffect, Suspense } from "react";
import CategoryList from "@/app/components/Home_Components/Category";
import HomeHeader from "@/app/components/Home_Components/HomeHeader";
import SearchBar from "@/app/components/Home_Components/SearchBar";
import SmartRecommendations from "@/app/components/Home_Components/SmartRecommendations";
import VendorList from "@/app/components/Home_Components/VendorList";
import PromoAnnouncementBanner from "@/app/components/Home_Components/PromoAnnouncementBanner";
import MelaChowGoFeature from "@/app/components/Home_Components/MelaChowGoFeature";
import { useUserStorage } from "@/app/hooks/useUserStorage";
import { useLocationStore } from "@/app/store/userLocationStore";
import AddressModal from "@/app/modals/AddressModal";
import GuestLocationModal from "@/app/modals/GuestLocationModal";
import DeliveredOrderReviewPrompt from "@/app/components/Home_Components/DeliveredOrderReviewPrompt";

export default function HomePage() {
  const [mounted, setMounted] = useState(false);
  const [isAddressOpen, setIsAddressOpen] = useState(false);
  const [isGuestLocationOpen, setIsGuestLocationOpen] = useState(false);
  const { user, isLoading, hasCheckedSession, hasCachedSession } = useUserStorage();
  const { userLocation, syncWithUserAddress } = useLocationStore();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (user) {
      syncWithUserAddress(user);
    }
  }, [user, syncWithUserAddress]);

  const savedAddresses = Array.isArray(user?.addresses) ? user.addresses : [];
  const defaultAddress = savedAddresses.find((address) => address.isDefault) || savedAddresses[0];
  const hasSavedCoordinates = Boolean(
    defaultAddress &&
    Number.isFinite(Number(defaultAddress?.coordinates?.lat ?? defaultAddress?.latitude)) &&
    Number.isFinite(Number(defaultAddress?.coordinates?.lng ?? defaultAddress?.longitude))
  );

  const hasGuestCoords =
    Number.isFinite(Number(userLocation?.lat)) && Number.isFinite(Number(userLocation?.lng));
  const hasExplicitGuestPick = Boolean(
    userLocation?.source === "guest" && userLocation?.city && userLocation?.state
  );
  const hasValidGuestLocation = hasGuestCoords || hasExplicitGuestPick;

  const isAuthStillResolving = !user && !hasCachedSession && (!hasCheckedSession || isLoading);
  const requiresSavedAddress = Boolean(user && !hasSavedCoordinates);
  const requiresGuestLocation = Boolean(!user && !isAuthStillResolving && !hasValidGuestLocation);
  const isLocationGateActive = mounted && (requiresSavedAddress || requiresGuestLocation);

  // Enforce location modal automatically whenever customer lacks a usable location
  useEffect(() => {
    if (!mounted || isAuthStillResolving) return;
    if (requiresSavedAddress) {
      setIsGuestLocationOpen(false);
      setIsAddressOpen(true);
    } else if (requiresGuestLocation) {
      setIsAddressOpen(false);
      setIsGuestLocationOpen(true);
    }
  }, [mounted, isAuthStillResolving, requiresSavedAddress, requiresGuestLocation]);

  // Wait briefly on first-ever cold boot when no token/cache resolved yet before deciding Guest vs Signed-In
  if (!mounted || isAuthStillResolving) {
    return (
      <div className="min-h-screen bg-white dark:bg-zinc-950 p-4 space-y-4">
        <div className="h-12 w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
        <div className="h-11 w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
        <div className="h-32 w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white dark:bg-zinc-950 pb-14 transition-colors duration-300">
      {!isLocationGateActive && (
        <>
          <HomeHeader onGuestLocationClick={() => setIsGuestLocationOpen(true)} />
          <div className="md:px-4 p-2 space-y-2.5">
            <SearchBar />
            <PromoAnnouncementBanner />
            <MelaChowGoFeature />
            <CategoryList />
            <div id="vendor-list-anchor">
              <Suspense fallback={null}>
                <VendorList user={user} onOpenGuestLocation={() => setIsGuestLocationOpen(true)} />
              </Suspense>
            </div>
            <div className="space-y-2">
              <SmartRecommendations user={user} />
            </div>
          </div>
        </>
      )}

      {/* Address Modal (logged-in users) */}
      <AddressModal
        user={user}
        isOpen={requiresSavedAddress || isAddressOpen}
        setIsOpen={requiresSavedAddress ? () => {} : setIsAddressOpen}
        required={requiresSavedAddress}
      />

      {/* Guest Location Picker (guests / newly opened app) */}
      <GuestLocationModal
        isOpen={requiresGuestLocation || isGuestLocationOpen}
        onClose={requiresGuestLocation ? () => {} : () => setIsGuestLocationOpen(false)}
        required={requiresGuestLocation}
      />

      {/* Delivered Order Rating Prompt (logged-in users) */}
      {!isLocationGateActive && user && <DeliveredOrderReviewPrompt user={user} />}
    </div>
  );
}
