"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useApi } from "@/app/context/ApiContext";
import { useUserStorage } from "@/app/hooks/useUserStorage";
import { useQueryClient } from "@tanstack/react-query";
import { TokenManager } from "@/app/lib/auth-token";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Camera,
  Check,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import ProtectedRoute from "@/app/components/protected-route/ProtectedRoute";

const uploadToCloudinary = async (file) => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", "GrubDash");

  try {
    const res = await fetch(
      "https://api.cloudinary.com/v1_1/dypn7gna0/image/upload",
      {
        method: "POST",
        body: formData,
      }
    );
    if (!res.ok) throw new Error(`Cloudinary upload failed: ${res.status}`);
    const data = await res.json();
    return data.secure_url;
  } catch (err) {
    console.error("Cloudinary upload error:", err);
    return null;
  }
};

export default function EditProfilePage() {
  const { baseUrl } = useApi();
  const router = useRouter();
  const { user, isLoading: isUserLoading } = useUserStorage();
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);

  const [userState, setUserState] = useState({
    firstname: "",
    lastname: "",
    email: "",
    phone: "",
    avatar: "",
  });

  const [loading, setLoading] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState(false);

  useEffect(() => {
    if (user) {
      setUserState({
        firstname: user.firstname || "",
        lastname: user.lastname || "",
        email: user.email || "",
        phone: user.phone || "",
        avatar: user.avatar || "",
      });
    }
  }, [user]);

  const buildAuthHeaders = () => {
    const headers = { "Content-Type": "application/json" };
    const token = TokenManager.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  };

  const hasChanges =
    Boolean(user) &&
    (userState.firstname.trim() !== (user.firstname || "").trim() ||
      userState.lastname.trim() !== (user.lastname || "").trim() ||
      userState.phone.trim() !== (user.phone || "").trim() ||
      userState.avatar !== (user.avatar || ""));

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!userState.firstname.trim()) {
      toast.error("First name is required");
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`${baseUrl}/user/auth/update-profile`, {
        method: "PATCH",
        credentials: "include",
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          firstname: userState.firstname.trim(),
          lastname: userState.lastname.trim(),
          phone: userState.phone.trim(),
          avatar: userState.avatar,
        }),
      });
      const data = await res.json();
      if (res.ok && (data.status || data.success)) {
        toast.success("Profile updated");
        queryClient.invalidateQueries({ queryKey: ["userProfile"] });
        queryClient.invalidateQueries({ queryKey: ["user"] });
      } else {
        toast.error(data?.message || "Failed to update profile");
      }
    } catch (err) {
      console.error("Update profile error:", err);
      toast.error("Connection error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleAvatarClick = () => {
    if (!avatarLoading) fileInputRef.current?.click();
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAvatarLoading(true);
    try {
      const url = await uploadToCloudinary(file);
      if (!url) throw new Error("Failed to upload image");

      setUserState((prev) => ({ ...prev, avatar: url }));

      const res = await fetch(`${baseUrl}/user/auth/update-profile`, {
        method: "PATCH",
        credentials: "include",
        headers: buildAuthHeaders(),
        body: JSON.stringify({ avatar: url }),
      });
      const data = await res.json();

      if (res.ok && (data.status || data.success)) {
        toast.success("Profile photo updated");
        queryClient.invalidateQueries({ queryKey: ["userProfile"] });
        queryClient.invalidateQueries({ queryKey: ["user"] });
      } else {
        toast.error(data?.message || "Failed to save photo");
      }
    } catch (err) {
      console.error(err);
      toast.error("Could not upload photo");
    } finally {
      setAvatarLoading(false);
      if (e.target) e.target.value = "";
    }
  };

  const displayName =
    [userState.firstname, userState.lastname].filter(Boolean).join(" ") ||
    user?.fullName ||
    "MelaChow Customer";

  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 pb-28">
        {/* Native-style App Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200/70 dark:border-zinc-800/80 px-4 py-3">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 active:scale-95 transition"
          >
            <ArrowLeft size={18} />
          </button>
          <h1 className="text-[15px] font-bold tracking-tight text-zinc-900 dark:text-white">
            Edit Profile
          </h1>
          <div className="w-9" />
        </header>

        {isUserLoading && !user ? (
          <div className="mx-auto max-w-md px-4 pt-6 space-y-6">
            <div className="flex flex-col items-center gap-3">
              <div className="h-24 w-24 rounded-full bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
              <div className="h-4 w-36 rounded-full bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
              <div className="h-3 w-44 rounded-full bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
            </div>
            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 p-4 space-y-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="space-y-1.5">
                  <div className="h-3 w-20 rounded bg-zinc-100 dark:bg-zinc-800 animate-pulse" />
                  <div className="h-11 w-full rounded-xl bg-zinc-100 dark:bg-zinc-800 animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveProfile} className="mx-auto max-w-md px-4 pt-6 space-y-6">
            {/* Avatar Card */}
            <div className="flex flex-col items-center text-center">
              <div className="relative">
                <button
                  type="button"
                  onClick={handleAvatarClick}
                  className="relative h-24 w-24 rounded-full p-1 bg-gradient-to-tr from-orange-500 to-amber-400 shadow-md active:scale-95 transition"
                >
                  <div className="relative h-full w-full overflow-hidden rounded-full bg-white dark:bg-zinc-900 flex items-center justify-center">
                    {userState.avatar ? (
                      <img
                        src={userState.avatar}
                        alt={displayName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-2xl font-black text-orange-600 dark:text-orange-400">
                        {initials || <User size={30} />}
                      </span>
                    )}
                    {avatarLoading && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                        <Loader2 size={22} className="animate-spin text-white" />
                      </div>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleAvatarClick}
                  disabled={avatarLoading}
                  aria-label="Change profile photo"
                  className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-orange-600 text-white ring-2 ring-zinc-50 dark:ring-zinc-950 shadow-sm active:scale-90 transition"
                >
                  <Camera size={14} />
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </div>

              <h2 className="mt-3 text-base font-bold text-zinc-900 dark:text-white">
                {displayName}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {userState.email}
              </p>
              <button
                type="button"
                onClick={handleAvatarClick}
                disabled={avatarLoading}
                className="mt-1.5 text-xs font-semibold text-orange-600 dark:text-orange-400"
              >
                {avatarLoading ? "Uploading photo..." : "Change photo"}
              </button>
            </div>

            {/* Personal Details Group */}
            <div className="space-y-2">
              <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Personal Information
              </p>
              <div className="overflow-hidden rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-100 dark:divide-zinc-800/80 shadow-xs">
                {/* First Name */}
                <label className="flex items-center gap-3 px-4 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400">
                    <User size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      First Name
                    </span>
                    <input
                      type="text"
                      value={userState.firstname}
                      onChange={(e) =>
                        setUserState((prev) => ({ ...prev, firstname: e.target.value }))
                      }
                      placeholder="Enter first name"
                      required
                      className="mt-0.5 w-full bg-transparent text-sm font-semibold text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none"
                    />
                  </div>
                </label>

                {/* Last Name */}
                <label className="flex items-center gap-3 px-4 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400">
                    <User size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Last Name
                    </span>
                    <input
                      type="text"
                      value={userState.lastname}
                      onChange={(e) =>
                        setUserState((prev) => ({ ...prev, lastname: e.target.value }))
                      }
                      placeholder="Enter last name"
                      className="mt-0.5 w-full bg-transparent text-sm font-semibold text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none"
                    />
                  </div>
                </label>

                {/* Phone Number */}
                <label className="flex items-center gap-3 px-4 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <Phone size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Phone Number
                    </span>
                    <input
                      type="tel"
                      value={userState.phone}
                      onChange={(e) =>
                        setUserState((prev) => ({ ...prev, phone: e.target.value }))
                      }
                      placeholder="0801 234 5678"
                      className="mt-0.5 w-full bg-transparent text-sm font-semibold text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none"
                    />
                  </div>
                </label>
              </div>
            </div>

            {/* Account Info Group */}
            <div className="space-y-2">
              <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Account
              </p>
              <div className="overflow-hidden rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
                <div className="flex items-center gap-3 px-4 py-3.5 opacity-80">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                    <Mail size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Email Address
                    </span>
                    <p className="mt-0.5 truncate text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      {userState.email}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                    <Lock size={10} />
                    Locked
                  </span>
                </div>
              </div>
              <p className="flex items-center gap-1.5 px-1 text-[11px] text-zinc-400">
                <ShieldCheck size={13} className="shrink-0 text-emerald-500" />
                Your email is linked to your account security and receipts.
              </p>
            </div>

            {/* Primary Save Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading || avatarLoading || !hasChanges}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-600/20 active:scale-[0.98] transition disabled:opacity-50 disabled:shadow-none"
              >
                {loading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Saving changes...
                  </>
                ) : (
                  <>
                    <Check size={18} />
                    Save Changes
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </ProtectedRoute>
  );
}
