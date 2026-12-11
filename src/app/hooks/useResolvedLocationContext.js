"use client";

import { useMemo } from "react";
import { useLocationStore } from "@/app/store/userLocationStore";
import { getCoordinates } from "@/app/lib/deliveryEta";

export function useResolvedLocationContext(user) {
  const { userLocation } = useLocationStore();

  return useMemo(() => {
    const hasLoggedInEmptyAddresses = Boolean(
      user && (!Array.isArray(user.addresses) || user.addresses.length === 0)
    );
    const customerAddress =
      user?.addresses?.find((address) => address.isDefault) || user?.addresses?.[0] || null;
    const customerAddressId = customerAddress?._id || customerAddress?.id || null;
    const savedCoords = getCoordinates(customerAddress);
    const guestCoords =
      !user && Number.isFinite(Number(userLocation?.lat)) && Number.isFinite(Number(userLocation?.lng))
        ? { lat: Number(userLocation.lat), lng: Number(userLocation.lng) }
        : null;
    const customerCoords = savedCoords || guestCoords;
    const city = hasLoggedInEmptyAddresses
      ? ""
      : user
        ? (customerAddress?.city || customerAddress?.cityName || userLocation?.city || "")
        : (userLocation?.city || "");
    const state = hasLoggedInEmptyAddresses
      ? ""
      : user
        ? (customerAddress?.state || customerAddress?.stateName || userLocation?.state || "")
        : (userLocation?.state || "");
    const canQueryNearby =
      !hasLoggedInEmptyAddresses &&
      Boolean(customerAddressId || customerCoords || (city && state));

    return {
      customerAddress,
      customerAddressId,
      customerCoords,
      city,
      state,
      canQueryNearby,
      hasLoggedInEmptyAddresses,
      nearbyQueryKey: [
        "vendors-nearby",
        city,
        state,
        customerAddressId,
        customerCoords?.lat ?? null,
        customerCoords?.lng ?? null,
      ],
    };
  }, [user, userLocation]);
}
