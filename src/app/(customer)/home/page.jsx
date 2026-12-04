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
  const [isAddressOpen, setIsAddressOpen] = useState(false);
  const [isGuestLocationOpen, setIsGuestLocationOpen] = useState(false);
  const { user, isLoading, hasCheckedSession } = useUserStorage();
  const { userLocation } = useLocationStore();

  // Auto-open AddressModal for logged-in users with no saved address coordinates
  useEffect(() => {
    const defaultAddress = user?.addresses?.find((address) => address.isDefault) || user?.addresses?.[0];
    const hasCoordinates =
      Number.isFinite(Number(defaultAddress?.coordinates?.lat ?? defaultAddress?.latitude)) &&
      Number.isFinite(Number(defaultAddress?.coordinates?.lng ?? defaultAddress?.longitude));
    if (!isLoading && user && !hasCoordinates) {
      const timer = window.setTimeout(() => setIsAddressOpen(true), 0);
      return () => window.clearTimeout(timer);
    }
  }, [user, isLoading]);

  // Auto-prompt guest users immediately on Home if they have no GPS coordinates
  // and have not explicitly selected a guest location yet
  useEffect(() => {
    if (!hasCheckedSession || isLoading || user) return;
    const hasCoords =
      Number.isFinite(Number(userLocation?.lat)) && Number.isFinite(Number(userLocation?.lng));
    const hasExplicitGuestPick = Boolean(
      userLocation?.source === "guest" && userLocation?.city && userLocation?.state
    );
    if (!hasCoords && !hasExplicitGuestPick && typeof window !== "undefined" && sessionStorage.getItem("melachow_guest_loc_prompted") !== "1") {
      sessionStorage.setItem("melachow_guest_loc_prompted", "1");
      const timer = window.setTimeout(() => setIsGuestLocationOpen(true), 250);
      return () => window.clearTimeout(timer);
    }
  }, [hasCheckedSession, isLoading, user, userLocation]);

  return (
    <div className="min-h-screen bg-white dark:bg-zinc-950 pb-14 transition-colors duration-300">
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

      {/* Address Modal (logged-in users) */}
      <AddressModal
        user={user}
        isOpen={isAddressOpen}
        setIsOpen={setIsAddressOpen}
      />

      {/* Guest Location Picker (guests) */}
      <GuestLocationModal
        isOpen={isGuestLocationOpen}
        onClose={() => setIsGuestLocationOpen(false)}
      />

      {/* Delivered Order Rating Prompt (logged-in users) */}
      {user && <DeliveredOrderReviewPrompt user={user} />}
    </div>
  );
}
