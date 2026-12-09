"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { Compass, Loader2, MapPin, Navigation, Search, X } from "lucide-react";
import toast from "react-hot-toast";
import { useLocationStore } from "@/app/store/userLocationStore";
import { LocationService } from "@/app/lib/locationService";
import {
  getDeliveryPosition,
  reverseGeocodeWithOpenStreetMap,
  searchOpenStreetMapAddress,
} from "@/app/lib/deliveryGeolocation";

export default function GuestLocationModal({ isOpen, onClose, required = false }) {
  const { setLocation } = useLocationStore();

  const [locating, setLocating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [availableLocations, setAvailableLocations] = useState([]);
  const [loadingCities, setLoadingCities] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event) => {
      if (required && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isOpen, required]);

  useEffect(() => {
    if (!isOpen || availableLocations.length > 0) return;
    let active = true;
    setLoadingCities(true);
    LocationService.fetchUserLocations()
      .then((res) => {
        if (!active) return;
        if (res?.success && Array.isArray(res.locations)) {
          const flat = [];
          res.locations.forEach((st) => {
            const stateName = st.state || st.name || "";
            const cities = Array.isArray(st.cities) ? st.cities : [];
            cities.forEach((c) => {
              const cityName = typeof c === "string" ? c : c.name || c.city || "";
              if (cityName && stateName) {
                flat.push({ city: cityName, state: stateName });
              }
            });
          });
          setAvailableLocations(flat);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingCities(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, availableLocations.length]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const results = await searchOpenStreetMapAddress(q);
        setSearchResults(results || []);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const handleUseGps = async () => {
    setLocating(true);
    try {
      const pos = await getDeliveryPosition();
      const lat = Number(pos?.coords?.latitude);
      const lng = Number(pos?.coords?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        throw new Error("Could not read your GPS coordinates.");
      }

      let resolved = null;
      try {
        resolved = await reverseGeocodeWithOpenStreetMap({ lat, lng });
      } catch {
        // Coordinates alone still work for nearby restaurants!
      }

      const nextLocation = {
        lat,
        lng,
        city: resolved?.city || "",
        state: resolved?.state || "",
        addressLine:
          resolved?.addressLine ||
          resolved?.formattedAddress ||
          [resolved?.city, resolved?.state].filter(Boolean).join(", ") ||
          "Current Location",
        source: "guest",
      };

      setLocation(nextLocation);
      toast.success("Location updated!");
      onClose?.();
    } catch (err) {
      toast.error(err?.message || "Could not get your location. Pick an area below.");
    } finally {
      setLocating(false);
    }
  };

  const handleSelectSearchResult = (item) => {
    const nextLocation = {
      lat: item?.coordinates?.lat ?? null,
      lng: item?.coordinates?.lng ?? null,
      city: item?.city || "",
      state: item?.state || "",
      addressLine:
        item?.addressLine ||
        item?.formattedAddress ||
        [item?.city, item?.state].filter(Boolean).join(", "),
      source: "guest",
    };
    setLocation(nextLocation);
    toast.success(`Showing restaurants near ${nextLocation.city || nextLocation.addressLine}`);
    onClose?.();
  };

  const handleSelectCity = (loc) => {
    setLocation({
      city: loc.city,
      state: loc.state,
      addressLine: `${loc.city}, ${loc.state}`,
      source: "guest",
    });
    toast.success(`Showing restaurants in ${loc.city}`);
    onClose?.();
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        onClick={!required ? onClose : undefined}
        className={
          required
            ? "fixed inset-0 z-[999999] flex h-[100dvh] w-full flex-col bg-white dark:bg-zinc-950"
            : "fixed inset-0 z-[10001] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
        }
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
          initial={{ y: required ? 12 : 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: required ? 12 : 40, opacity: 0 }}
          className={
            required
              ? "mx-auto flex h-full w-full max-w-lg flex-col bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] dark:bg-zinc-950"
              : "w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[85vh] flex flex-col"
          }
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-50 dark:bg-orange-500/15 text-orange-600">
                <MapPin size={20} />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
                  Where should we deliver?
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Set your location to discover nearby restaurants
                </p>
              </div>
            </div>
            {!required && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close location picker"
                className="rounded-full bg-zinc-100 dark:bg-zinc-800 p-2 text-zinc-500 dark:text-zinc-400"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto">
            {/* 1-Tap GPS */}
            <button
              type="button"
              onClick={handleUseGps}
              disabled={locating}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-orange-600 hover:bg-orange-700 py-3.5 px-4 text-sm font-bold text-white shadow-md shadow-orange-600/20 active:scale-[0.98] transition disabled:opacity-60"
            >
              {locating ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Finding your location...
                </>
              ) : (
                <>
                  <Navigation size={17} />
                  Use My Current Location
                </>
              )}
            </button>

            {/* Street / Area Search */}
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search street, estate, or area..."
                className="w-full rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 pl-10 pr-10 py-3 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40"
              />
              {searching && (
                <Loader2 size={16} className="animate-spin text-orange-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
              )}
            </div>

            {searchResults.length > 0 && (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950/50 overflow-hidden">
                {searchResults.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectSearchResult(item)}
                    className="flex w-full items-start gap-3 px-3.5 py-3 text-left hover:bg-orange-50/50 dark:hover:bg-zinc-800/70 transition"
                  >
                    <MapPin size={16} className="mt-0.5 shrink-0 text-orange-500" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                        {item.addressLine || item.city || "Selected Area"}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {[item.city, item.state].filter(Boolean).join(", ") || item.formattedAddress}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Quick City Chips */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Or choose a delivery area
              </p>
              {loadingCities ? (
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-9 w-24 rounded-full bg-zinc-100 dark:bg-zinc-800 animate-pulse" />
                  ))}
                </div>
              ) : availableLocations.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {availableLocations.map((loc, idx) => (
                    <button
                      key={`${loc.city}-${loc.state}-${idx}`}
                      type="button"
                      onClick={() => handleSelectCity(loc)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:border-orange-400 hover:text-orange-600 transition"
                    >
                      <Compass size={13} className="text-orange-500" />
                      {loc.city}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Use GPS or search your area above to see nearby restaurants.
                </p>
              )}
            </div>
            {/* Optional sign-in shortcut on mandatory full-page gate so existing customers can load saved addresses */}
            {required && (
              <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 text-center">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Already have an account?{" "}
                  <Link href="/auth/signin" className="font-bold text-orange-600 hover:underline">
                    Sign in
                  </Link>
                </p>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
