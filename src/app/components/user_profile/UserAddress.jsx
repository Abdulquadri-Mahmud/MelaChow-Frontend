"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Loader2,
  LocateFixed,
  MapPin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import axios from "axios";
import { useApi } from "@/app/context/ApiContext";
import { normalizeAddress, normalizeUserAddresses } from "@/app/lib/addressUtils";
import { ANALYTICS_EVENTS, trackEvent } from "@/app/lib/analytics/posthog";
import { extractCoarseDeliveryArea } from "@/app/lib/analytics/events";
import AddressSkeleton from "../skeleton/AddressSkeleton";
import AddressAutocomplete from "../AddressAutocomplete";
import { getDeliveryPosition, reverseGeocodeWithOpenStreetMap } from "@/app/lib/deliveryGeolocation";
import { useLocationStore } from "@/app/store/userLocationStore";

export default function AddressPage() {
  const router = useRouter();
  const { baseUrl } = useApi();
  const queryClient = useQueryClient();

  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [settingDefaultId, setSettingDefaultId] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [addresses, setAddresses] = useState([]);
  const [editingId, setEditingId] = useState(null);

  // Sheet & delete modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState(null);

  const [form, setForm] = useState({ addressLine: "", city: "", state: "", isDefault: true });
  const [coordinates, setCoordinates] = useState(null);
  const [locating, setLocating] = useState(false);
  const [resolvedLocation, setResolvedLocation] = useState(null);

  const fetchAddresses = async () => {
    try {
      const res = await axios.get(`${baseUrl}/user/auth/my-address`, {
        withCredentials: true,
      });
      setAddresses((res.data.addresses || []).map(normalizeAddress));
    } catch (err) {
      console.error(err);
      toast.error("Failed to load addresses");
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    fetchAddresses();
  }, []);

  // Sort default address first
  const sortedAddresses = useMemo(
    () => [...addresses].sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault))),
    [addresses]
  );

  const captureDeliveryPin = async () => {
    setLocating(true);
    try {
      const { coords } = await getDeliveryPosition();
      const pin = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
      setCoordinates(pin);
      try {
        const location = await reverseGeocodeWithOpenStreetMap(pin);
        setResolvedLocation(location);
        setForm((current) => ({
          ...current,
          addressLine: location.addressLine || current.addressLine,
          city: location.city || current.city,
          state: location.state || current.state,
        }));
        toast.success("Location captured");
      } catch {
        setResolvedLocation({ provider: "openstreetmap", locationSource: "device_gps" });
        toast.success("GPS pinned. Confirm your street address.");
      }
    } catch (error) {
      toast.error(error.message || "Could not get GPS location", { duration: 6000 });
    } finally {
      setLocating(false);
    }
  };

  const saveAddress = async () => {
    if (!form.addressLine.trim()) {
      toast.error("Enter your delivery address");
      return;
    }
    if (!coordinates) {
      toast.error("Tap 'Use current location' or search an address to pin GPS coordinates");
      return;
    }

    setLoading(true);
    try {
      const addressData = {
        state: resolvedLocation?.state || form.state || "",
        city: resolvedLocation?.city || form.city || "",
        addressLine: form.addressLine.trim(),
        coordinates,
        provider: resolvedLocation?.provider || "openstreetmap",
        providerPlaceId: resolvedLocation?.providerPlaceId || "",
        formattedAddress: form.addressLine.trim(),
        locationSource: resolvedLocation?.locationSource || "device_gps",
        isDefault: addresses.length === 0 ? true : Boolean(form.isDefault),
      };

      let res;
      if (!editingId) {
        res = await axios.post(`${baseUrl}/user/auth/address`, addressData, { withCredentials: true });
        toast.success("Address saved");
      } else {
        res = await axios.patch(
          `${baseUrl}/user/auth/address/update-address`,
          addressData,
          { params: { addressId: editingId }, withCredentials: true }
        );
        toast.success("Address updated");
      }

      const nextList = (res.data.addresses || []).map(normalizeAddress);
      setAddresses(nextList);
      queryClient.setQueryData(["userProfile"], (prev) => {
        if (!prev) return prev;
        const updated = normalizeUserAddresses({ ...prev, addresses: nextList });
        try { localStorage.setItem("melachow_user_cache", JSON.stringify(updated)); } catch {}
        useLocationStore.getState().syncWithUserAddress(updated);
        return updated;
      });
      queryClient.invalidateQueries({ queryKey: ["userProfile"] });
      queryClient.invalidateQueries({ queryKey: ["vendors-nearby"] });
      queryClient.invalidateQueries({ queryKey: ["smartRecommendations"] });
      closeForm();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save address");
    } finally {
      setLoading(false);
    }
  };

  const deleteAddress = async () => {
    if (!selectedAddressId) return;
    setDeletingId(selectedAddressId);
    try {
      const res = await axios.delete(`${baseUrl}/user/auth/address/delete-address`, {
        params: { addressId: selectedAddressId },
        withCredentials: true,
      });
      const nextList = Array.isArray(res.data?.addresses)
        ? res.data.addresses.map(normalizeAddress)
        : addresses.filter((addr) => addr._id !== selectedAddressId);
      setAddresses(nextList);
      queryClient.setQueryData(["userProfile"], (prev) => {
        if (!prev) return prev;
        const updated = normalizeUserAddresses({ ...prev, addresses: nextList });
        try { localStorage.setItem("melachow_user_cache", JSON.stringify(updated)); } catch {}
        return updated;
      });
      if (nextList.length === 0) {
        useLocationStore.getState().clearLocation();
        queryClient.removeQueries({ queryKey: ["vendors-nearby"] });
        queryClient.removeQueries({ queryKey: ["smartRecommendations"] });
      } else {
        useLocationStore.getState().syncWithUserAddress({ addresses: nextList });
        queryClient.invalidateQueries({ queryKey: ["vendors-nearby"] });
        queryClient.invalidateQueries({ queryKey: ["smartRecommendations"] });
      }
      queryClient.invalidateQueries({ queryKey: ["userProfile"] });
      toast.success("Address removed");
    } catch {
      toast.error("Failed to delete address");
    } finally {
      setDeletingId(null);
      setSelectedAddressId(null);
      setShowDeleteModal(false);
    }
  };

  const setDefault = async (id) => {
    if (!id || settingDefaultId) return;
    setSettingDefaultId(id);
    try {
      const res = await axios.patch(
        `${baseUrl}/user/auth/address/update-address`,
        { isDefault: true },
        { params: { addressId: id }, withCredentials: true }
      );
      const nextList = (res.data.addresses || []).map(normalizeAddress);
      setAddresses(nextList);
      queryClient.setQueryData(["userProfile"], (prev) => {
        if (!prev) return prev;
        const updated = normalizeUserAddresses({ ...prev, addresses: nextList });
        try { localStorage.setItem("melachow_user_cache", JSON.stringify(updated)); } catch {}
        useLocationStore.getState().syncWithUserAddress(updated);
        return updated;
      });
      queryClient.invalidateQueries({ queryKey: ["userProfile"] });
      queryClient.invalidateQueries({ queryKey: ["vendors-nearby"] });
      queryClient.invalidateQueries({ queryKey: ["smartRecommendations"] });
      toast.success("Default delivery address updated");
      const updatedDefault = nextList.find((a) => a._id === id || a.isDefault);
      trackEvent(ANALYTICS_EVENTS.CHECKOUT_DELIVERY_ADDRESS_CHANGED, {
        source: "address_book",
        ...extractCoarseDeliveryArea(updatedDefault),
      });
    } catch {
      toast.error("Failed to switch default address");
    } finally {
      setSettingDefaultId(null);
    }
  };

  const openForm = (addr = null) => {
    if (addr) {
      setEditingId(addr._id);
      setForm({
        addressLine: addr.addressLine || "",
        city: addr.city || addr.cityName || "",
        state: addr.state || addr.stateName || "",
        isDefault: Boolean(addr.isDefault),
      });
      setCoordinates(addr.coordinates || null);
      setResolvedLocation(null);
    } else {
      setEditingId(null);
      setForm({ addressLine: "", city: "", state: "", isDefault: true });
      setCoordinates(null);
      setResolvedLocation(null);
    }
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    setForm({ addressLine: "", city: "", state: "", isDefault: true });
    setCoordinates(null);
    setResolvedLocation(null);
    setLocating(false);
  };

  return (
    <div className="min-h-screen bg-zinc-50 pb-28 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Clean Flat Mobile Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto flex max-w-xl items-center justify-between px-3 py-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => router.back()}
              aria-label="Go back"
              className="grid h-9 w-9 place-items-center rounded-full bg-zinc-100 text-zinc-800 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <ArrowLeft size={17} />
            </button>
            <div>
              <h1 className="text-base font-extrabold leading-tight tracking-tight">Delivery Addresses</h1>
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Tap any address to set as default</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openForm()}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-zinc-900 px-3.5 text-xs font-bold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-900"
          >
            <Plus size={15} /> Add
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-xl space-y-3 px-3 pt-4">
        {fetching ? (
          <AddressSkeleton count={3} />
        ) : sortedAddresses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              <MapPin size={22} />
            </div>
            <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white">No saved addresses yet</h3>
            <p className="mx-auto mt-1 max-w-xs text-xs text-zinc-500 dark:text-zinc-400">
              Add your home or work location for faster checkout and accurate delivery fees.
            </p>
            <button
              type="button"
              onClick={() => openForm()}
              className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-full bg-[#FF6B00] px-5 text-xs font-bold text-white hover:bg-[#e55f00]"
            >
              <Plus size={15} /> Add Address
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {sortedAddresses.map((addr, index) => {
              const isSwitching = settingDefaultId === addr._id;
              return (
                <div
                  key={addr._id || index}
                  onClick={() => {
                    if (!addr.isDefault && !isSwitching) setDefault(addr._id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && !addr.isDefault && !isSwitching) {
                      e.preventDefault();
                      setDefault(addr._id);
                    }
                  }}
                  className={`flex items-start gap-3 rounded-2xl border bg-white p-3.5 transition dark:bg-zinc-900 ${
                    addr.isDefault
                      ? "border-emerald-500/70 ring-1 ring-emerald-500/20"
                      : "cursor-pointer border-zinc-200/80 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700"
                  }`}
                >
                  {/* Radio / Default Indicator */}
                  <div className="mt-0.5 shrink-0">
                    {isSwitching ? (
                      <Loader2 size={20} className="animate-spin text-[#FF6B00]" />
                    ) : addr.isDefault ? (
                      <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <span className="block h-5 w-5 rounded-full border-2 border-zinc-300 dark:border-zinc-600" />
                    )}
                  </div>

                  {/* Address Text */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-bold leading-snug text-zinc-900 dark:text-white sm:text-sm">
                        {addr.addressLine}
                      </p>
                      {addr.isDefault && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          Default
                        </span>
                      )}
                    </div>
                    {(addr.city || addr.state) && (
                      <p className="mt-0.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        {[addr.city, addr.state].filter(Boolean).join(", ")}
                      </p>
                    )}
                    {!addr.isDefault && (
                      <p className="mt-1.5 text-[11px] font-bold text-[#FF6B00]">
                        {isSwitching ? "Setting as default..." : "Tap to set as default"}
                      </p>
                    )}
                  </div>

                  {/* Edit / Delete Actions */}
                  <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => openForm(addr)}
                      aria-label="Edit address"
                      className="grid h-8 w-8 place-items-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAddressId(addr._id);
                        setShowDeleteModal(true);
                      }}
                      aria-label="Delete address"
                      className="grid h-8 w-8 place-items-center rounded-xl text-zinc-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-zinc-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Standard Mobile Bottom Sheet for Add / Update Location */}
      <AnimatePresence>
        {isFormOpen && (
          <div className="fixed inset-0 z-[10005] flex items-end justify-center sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeForm}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="relative z-10 flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white dark:bg-zinc-900 sm:rounded-3xl"
            >
              {/* Drag Handle */}
              <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-zinc-200 dark:bg-zinc-700 sm:hidden" />

              {/* Sheet Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-zinc-100 px-5 py-3.5 dark:border-zinc-800">
                <div>
                  <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
                    {editingId ? "Update Location" : "Add Delivery Address"}
                  </h2>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Use GPS or search your street to pin your delivery spot
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeForm}
                  aria-label="Close"
                  className="grid h-8 w-8 place-items-center rounded-full bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Sheet Body */}
              <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
                <button
                  type="button"
                  onClick={captureDeliveryPin}
                  disabled={locating}
                  className={`flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-xs font-extrabold transition disabled:opacity-60 ${
                    coordinates
                      ? "bg-emerald-600 text-white"
                      : "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900"
                  }`}
                >
                  {locating ? <Loader2 className="animate-spin" size={16} /> : coordinates ? <CheckCircle2 size={16} /> : <LocateFixed size={16} />}
                  {locating ? "Finding your location..." : coordinates ? "GPS location pinned · Tap to refresh" : "Use my current location"}
                </button>

                {coordinates && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] dark:border-emerald-500/25 dark:bg-emerald-500/10">
                    <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                      ✓ GPS pinned ({Number(coordinates.lat).toFixed(5)}, {Number(coordinates.lng).toFixed(5)})
                    </span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    Street Address or Landmark *
                  </label>
                  <AddressAutocomplete
                    value={form.addressLine}
                    onChange={(val) => setForm((current) => ({ ...current, addressLine: val }))}
                    onPlaceSelect={(place) => {
                      if (place?.coordinates) setCoordinates(place.coordinates);
                      setResolvedLocation(place);
                      setForm((current) => ({
                        ...current,
                        addressLine: place.addressLine || current.addressLine,
                        city: place.city || current.city,
                        state: place.state || current.state,
                      }));
                    }}
                    placeholder="Type house number, street, area, or landmark..."
                    className="w-full resize-none rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-xs font-medium text-zinc-900 outline-none focus:border-[#FF6B00] focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                  />
                </div>

                {addresses.length > 0 && (
                  <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-zinc-200/80 bg-zinc-50 px-3.5 py-3 text-xs font-bold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-200">
                    <span>Set as default delivery address</span>
                    <input
                      type="checkbox"
                      checked={Boolean(form.isDefault)}
                      onChange={(e) => setForm((current) => ({ ...current, isDefault: e.target.checked }))}
                      className="h-4 w-4 accent-[#FF6B00]"
                    />
                  </label>
                )}
              </div>

              {/* Sticky Sheet Footer */}
              <div className="shrink-0 border-t border-zinc-100 bg-white px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-zinc-800 dark:bg-zinc-900">
                <button
                  type="button"
                  disabled={loading || !form.addressLine.trim() || !coordinates}
                  onClick={saveAddress}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#FF6B00] text-sm font-extrabold text-white transition hover:bg-[#e55f00] disabled:bg-zinc-200 disabled:text-zinc-500 dark:disabled:bg-zinc-800"
                >
                  {loading ? <Loader2 className="animate-spin" size={18} /> : editingId ? "Update Address" : "Save Address"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Sheet */}
      <AnimatePresence>
        {showDeleteModal && (
          <div className="fixed inset-0 z-[10006] flex items-end justify-center sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowDeleteModal(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              className="relative z-10 w-full max-w-sm rounded-t-3xl bg-white p-6 text-center dark:bg-zinc-900 sm:rounded-3xl pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            >
              <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
                <Trash2 size={22} />
              </div>
              <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">Delete this address?</h3>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">This saved location will be removed from your account.</p>
              <div className="mt-5 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  className="h-11 flex-1 rounded-full border border-zinc-200 text-xs font-bold text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={Boolean(deletingId)}
                  onClick={deleteAddress}
                  className="h-11 flex-1 rounded-full bg-rose-600 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {deletingId ? "Removing..." : "Delete"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
