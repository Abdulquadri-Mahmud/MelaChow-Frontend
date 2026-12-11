"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Loader2, LocateFixed, MapPin, Plus, X } from "lucide-react";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useApi } from "../context/ApiContext";
import { normalizeAddress, normalizeUserAddresses } from "../lib/addressUtils";
import { getDeliveryPosition, reverseGeocodeWithOpenStreetMap } from "../lib/deliveryGeolocation";
import AddressAutocomplete from "../components/AddressAutocomplete";
import { useLocationStore } from "../store/userLocationStore";
import { getNearbyVendors } from "../lib/userApi";
import { getRecommendations } from "../lib/api";

const subscribe = () => () => {};
const hasCoordinates = (address) =>
  Number.isFinite(Number(address?.coordinates?.lat ?? address?.latitude)) &&
  Number.isFinite(Number(address?.coordinates?.lng ?? address?.longitude));

export default function AddressModal({ user, isOpen, setIsOpen, required = false }) {
  const [showAddNew, setShowAddNew] = useState(false);
  const [addressLine, setAddressLine] = useState("");
  const [coordinates, setCoordinates] = useState(null);
  const [resolvedLocation, setResolvedLocation] = useState(null);
  const [locationError, setLocationError] = useState("");
  const [locating, setLocating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [switchingId, setSwitchingId] = useState(null);
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const { baseUrl } = useApi();
  const queryClient = useQueryClient();

  const savedAddresses = useMemo(() => {
    const raw = Array.isArray(user?.addresses) ? user.addresses : [];
    return raw
      .map(normalizeAddress)
      .sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)));
  }, [user?.addresses]);

  const hasUsableAddress = savedAddresses.some(hasCoordinates);
  const isGuest = !user;
  const isMandatory = Boolean(required || (user && !hasUsableAddress));

  useEffect(() => {
    if (!isOpen || !isMandatory) return;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, isMandatory]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "unset";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setShowAddNew(false);
      setAddressLine("");
      setCoordinates(null);
      setResolvedLocation(null);
      setLocationError("");
      setSwitchingId(null);
    } else if (savedAddresses.length === 0) {
      setShowAddNew(true);
    }
  }, [isOpen, savedAddresses.length]);

  const switchDefaultAddress = async (addr) => {
    const id = addr?._id || addr?.id;
    if (!id || switchingId) return;
    if (addr.isDefault) {
      setIsOpen(false);
      return;
    }
    setSwitchingId(id);
    try {
      const response = await axios.patch(
        `${baseUrl}/user/auth/address/update-address`,
        { isDefault: true },
        { params: { addressId: id }, withCredentials: true, timeout: 20000 }
      );
      const addresses = response.data?.addresses || [];
      const updatedUser = normalizeUserAddresses(previousUser(user, addresses));
      queryClient.setQueryData(["userProfile"], updatedUser);
      try {
        localStorage.setItem("melachow_user_cache", JSON.stringify(updatedUser));
      } catch {}
      useLocationStore.getState().syncWithUserAddress(updatedUser);
      toast.success("Delivery location updated");
      setIsOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["userProfile"] });
      void queryClient.invalidateQueries({ queryKey: ["vendors-nearby"] });
      void queryClient.invalidateQueries({ queryKey: ["smartRecommendations"] });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not switch default address");
    } finally {
      setSwitchingId(null);
    }
  };

  const prefetchHomeFeeds = (pin, place = null) => {
    const lat = Number(pin?.lat);
    const lng = Number(pin?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const city = place?.city || "";
    const state = place?.state || "";
    void queryClient.prefetchQuery({
      queryKey: ["vendors-nearby", city, state, null, lat, lng],
      queryFn: () => getNearbyVendors({ city: city || undefined, state: state || undefined, lat, lng }),
      staleTime: 5 * 60 * 1000,
    });
    void queryClient.prefetchQuery({
      queryKey: ["smartRecommendations", city, state, null, lat, lng],
      queryFn: () => getRecommendations({ city: city || undefined, state: state || undefined, lat, lng }),
      staleTime: 5 * 60 * 1000,
    });
  };

  const useCurrentLocation = async () => {
    setLocating(true);
    setShowAddNew(true);
    setLocationError("");
    try {
      const { coords } = await getDeliveryPosition();
      const pin = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
      setCoordinates(pin);
      prefetchHomeFeeds(pin);
      try {
        const location = await reverseGeocodeWithOpenStreetMap(pin);
        if (location?.addressLine?.trim()) {
          setResolvedLocation(location);
          setAddressLine(location.addressLine.trim());
          prefetchHomeFeeds(pin, location);
          toast.success("Address and GPS coordinates captured");
        } else {
          setResolvedLocation({ provider: "openstreetmap", locationSource: "device_gps" });
          toast.success("GPS pinned! Enter your street or area name.");
        }
      } catch {
        setResolvedLocation({ provider: "openstreetmap", locationSource: "device_gps" });
        toast.success("GPS pinned! Enter your street or area name.");
      }
    } catch (error) {
      const message = error.message || "Could not get your GPS location. Search your address below.";
      setLocationError(message);
      toast.error(message, { duration: 6000 });
    } finally {
      setLocating(false);
    }
  };

  const saveAddress = async () => {
    if (!coordinates) {
      toast.error("Use your current location or search and select an address to set a location.");
      return;
    }
    if (!addressLine.trim()) {
      toast.error("Enter your full delivery address.");
      return;
    }

    if (isGuest) {
      useLocationStore.getState().setLocation({
        lat: Number(coordinates.lat),
        lng: Number(coordinates.lng),
        city: resolvedLocation?.city || "",
        state: resolvedLocation?.state || "",
        addressLine: addressLine.trim(),
        source: "guest",
      });
      setIsOpen(false);
      toast.success("Delivery location set");
      return;
    }

    setLoading(true);
    const toastId = toast.loading("Saving your delivery location...");
    try {
      const response = await axios.post(
        `${baseUrl}/user/auth/address`,
        {
          addressLine: addressLine.trim(),
          city: resolvedLocation?.city || "",
          state: resolvedLocation?.state || "",
          coordinates,
          provider: resolvedLocation?.provider || "openstreetmap",
          providerPlaceId: resolvedLocation?.providerPlaceId || "",
          formattedAddress: addressLine.trim(),
          locationSource: resolvedLocation?.locationSource || "device_gps",
          isDefault: true,
        },
        { withCredentials: true, timeout: 25000 }
      );

      const addresses = response.data?.addresses || [];
      const updatedUser = normalizeUserAddresses({ ...(user || {}), addresses });
      queryClient.setQueryData(["userProfile"], (previous) =>
        normalizeUserAddresses(previous ? { ...previous, addresses } : updatedUser)
      );
      try {
        localStorage.setItem("melachow_user_cache", JSON.stringify(updatedUser));
      } catch {}
      useLocationStore.getState().syncWithUserAddress(updatedUser);
      setIsOpen(false);
      toast.success("Delivery location saved", { id: toastId });
      void queryClient.invalidateQueries({ queryKey: ["vendors-nearby"] });
      void queryClient.invalidateQueries({ queryKey: ["smartRecommendations"] });
    } catch (error) {
      const message =
        error.code === "ECONNABORTED"
          ? "Saving took too long. Please try again."
          : error.response?.data?.message || "Failed to save your location. Try again.";
      toast.error(message, { id: toastId });
    } finally {
      setLoading(false);
    }
  };

  const previousUser = (current, addresses) => ({ ...(current || {}), addresses });

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className={
            isMandatory
              ? "fixed inset-0 z-[999999] flex h-[100dvh] w-full flex-col bg-white dark:bg-zinc-950"
              : "fixed inset-0 z-[999999] flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
          }
        >
          {!isMandatory && (
            <motion.button
              type="button"
              aria-label="Close location dialog"
              className="absolute inset-0 cursor-default"
              onClick={() => setIsOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
          )}

          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="location-title"
            className={
              isMandatory
                ? "relative z-10 mx-auto flex h-full w-full max-w-lg flex-col bg-white pt-[env(safe-area-inset-top)] dark:bg-zinc-950"
                : "relative z-10 flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white dark:bg-zinc-900 sm:max-w-md sm:rounded-3xl"
            }
            initial={{ opacity: 0, y: isMandatory ? 12 : "100%" }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: isMandatory ? 12 : "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
          >
            {/* Mobile Drag Handle (voluntary sheet mode only) */}
            {!isMandatory && (
              <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-zinc-200 dark:bg-zinc-700 sm:hidden" />
            )}

            {/* Clean Flat Header */}
            <header className="flex shrink-0 items-center justify-between border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                {isMandatory && (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 dark:bg-orange-500/15">
                    <MapPin size={20} />
                  </div>
                )}
                <div>
                  <h2 id="location-title" className="text-base font-extrabold text-zinc-900 dark:text-white">
                    {isMandatory ? "Set Your Delivery Location" : "Delivery Location"}
                  </h2>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {isMandatory
                      ? "Add your delivery address to discover restaurants and fees near you"
                      : isGuest
                        ? "Update your location to see nearby restaurants"
                        : "Switch your default address or add a new spot"}
                  </p>
                </div>
              </div>
              {!isMandatory && (hasUsableAddress || isGuest) && (
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close"
                  className="grid h-8 w-8 place-items-center rounded-full bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  <X size={16} />
                </button>
              )}
            </header>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* Saved Addresses Quick Switcher */}
              {savedAddresses.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Saved Addresses
                    </p>
                    {!showAddNew && (
                      <button
                        type="button"
                        onClick={() => setShowAddNew(true)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#FF6B00] hover:underline"
                      >
                        <Plus size={13} /> Add New
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {savedAddresses.map((addr) => {
                      const id = addr._id || addr.id;
                      const isSwitching = switchingId === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={Boolean(switchingId)}
                          onClick={() => switchDefaultAddress(addr)}
                          className={`flex w-full items-start gap-2.5 rounded-2xl border p-3 text-left transition ${
                            addr.isDefault
                              ? "border-emerald-500/70 bg-emerald-50/40 dark:bg-emerald-500/10"
                              : "border-zinc-200/80 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900"
                          }`}
                        >
                          <div className="mt-0.5 shrink-0">
                            {isSwitching ? (
                              <Loader2 size={18} className="animate-spin text-[#FF6B00]" />
                            ) : addr.isDefault ? (
                              <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <span className="block h-[18px] w-[18px] rounded-full border-2 border-zinc-300 dark:border-zinc-600" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-xs font-bold text-zinc-900 dark:text-white">
                                {addr.addressLine}
                              </p>
                              {addr.isDefault && (
                                <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                                  Default
                                </span>
                              )}
                            </div>
                            {(addr.city || addr.state) && (
                              <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                                {[addr.city, addr.state].filter(Boolean).join(", ")}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick GPS Capture */}
              <button
                type="button"
                onClick={useCurrentLocation}
                disabled={locating || loading}
                className={`flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-xs font-extrabold transition disabled:opacity-60 ${
                  coordinates
                    ? "bg-emerald-600 text-white"
                    : "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900"
                }`}
              >
                {locating ? <Loader2 size={16} className="animate-spin" /> : coordinates ? <CheckCircle2 size={16} /> : <LocateFixed size={16} />}
                {locating ? "Finding your location..." : coordinates ? "Address generated · Tap to refresh" : "Use my current location"}
              </button>

              {/* Add New Address Form */}
              {showAddNew && (
                <div className="space-y-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-800/40">
                  {coordinates && (
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      ✓ GPS pinned ({Number(coordinates.lat).toFixed(5)}, {Number(coordinates.lng).toFixed(5)})
                    </p>
                  )}
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 dark:text-zinc-300">
                      <MapPin size={13} className="text-[#FF6B00]" />
                      Delivery Address *
                    </label>
                    <AddressAutocomplete
                      value={addressLine}
                      onChange={(value) => {
                        setAddressLine(value);
                        setLocationError("");
                      }}
                      onPlaceSelect={(place) => {
                        if (place?.coordinates) {
                          setCoordinates(place.coordinates);
                          prefetchHomeFeeds(place.coordinates, place);
                        }
                        setResolvedLocation(place);
                        if (place?.addressLine) setAddressLine(place.addressLine);
                      }}
                      placeholder="Search a street, area, landmark or place..."
                      className="w-full resize-none rounded-xl border border-zinc-200 bg-white p-3 text-xs font-medium text-zinc-900 outline-none focus:border-[#FF6B00] dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                    />
                    {locationError && (
                      <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">
                        {locationError}
                      </p>
                    )}
                    <p className="text-[10px] text-zinc-400">
                      Use your current location to auto-fill, or search and select an address.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {showAddNew && (
              <div className="shrink-0 border-t border-zinc-100 bg-white px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-zinc-800 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={saveAddress}
                  disabled={loading || locating || !coordinates || !addressLine.trim()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#FF6B00] text-sm font-extrabold text-white transition hover:bg-[#e55f00] disabled:bg-zinc-200 disabled:text-zinc-500 dark:disabled:bg-zinc-800"
                >
                  {loading ? <Loader2 size={17} className="animate-spin" /> : null}
                  {loading
                    ? "Saving..."
                    : isGuest
                      ? "Use This Delivery Location"
                      : "Save & Set as Default"}
                </button>
              </div>
            )}
          </motion.section>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
