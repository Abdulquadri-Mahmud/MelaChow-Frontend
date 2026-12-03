"use client";

import React, { useEffect, useState } from "react";
import Header2 from "@/app/components/App_Header/Header2";
import { BiQuestionMark } from "react-icons/bi";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { fetchUser } from "@/app/lib/api";
import User_Profile from "@/app/components/user_profile/User_Profile";
import { useUserStorage } from "@/app/hooks/useUserStorage";
import ProtectedRoute from "@/app/components/protected-route/ProtectedRoute";
import ProfilePageSkeleton from "@/app/skeleton/ProfilePageSkeleton";

export default function ProfilePage() {
  // const [token, setToken] = useState(undefined); // Removed
  const { user, hasCheckedSession } = useUserStorage();

  // Fetch user profile only when authenticated
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["user"],
    queryFn: () => fetchUser(),
    enabled: Boolean(user),
    staleTime: 1000 * 60 * 15, // 15 minutes
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: false,
  });

  const [userData, setUserData] = useState(null);

  useEffect(() => {
    if (data?.user) {
      setUserData(data.user);
    }
  }, [data]);

  const refreshUser = () => refetch();

  // Guest / unauthenticated view — clean Sign In & Create Account card
  if ((hasCheckedSession && !user) || isError) {
    return (
      <div className="bg-zinc-50 dark:bg-zinc-950 min-h-screen font-display text-[#181410] dark:text-white pb-28">
        <Header2 />
        <div className="p-4 max-w-md mx-auto">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-3xl mt-6 border border-zinc-200/80 dark:border-zinc-800 shadow-lg">
            <div className="w-full flex justify-center items-center mb-4">
              <img
                src="/logo.png"
                alt="MelaChow Logo"
                className="w-24 h-24 object-contain"
              />
            </div>
            <h2 className="text-xl font-bold text-zinc-900 dark:text-white mb-1.5 text-center">
              Welcome to MelaChow
            </h2>
            <p className="text-center text-xs text-zinc-500 dark:text-zinc-400 mb-6">
              Sign in or create an account to checkout faster, track orders, and earn referral rewards.
            </p>
            <div className="space-y-2.5">
              <Link href="/auth/signin" className="block">
                <button className="w-full rounded-2xl bg-orange-600 py-3.5 text-sm font-bold text-white shadow-md shadow-orange-600/20 active:scale-[0.98] transition">
                  Sign In
                </button>
              </Link>
              <Link href="/auth/signup" className="block">
                <button className="w-full rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 py-3.5 text-sm font-bold text-zinc-800 dark:text-zinc-100 active:scale-[0.98] transition">
                  Create Account
                </button>
              </Link>
            </div>
            <Link href="/get-help" className="block mt-5">
              <div className="border border-orange-500/20 dark:border-orange-500/10 p-3.5 rounded-2xl flex justify-between items-center bg-orange-50/40 dark:bg-orange-500/5 group hover:bg-orange-50 dark:hover:bg-orange-500/10 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="bg-orange-100 dark:bg-orange-500/20 p-1 h-9 w-9 rounded-full flex items-center justify-center">
                    <div className="bg-orange-500 text-white p-1 h-6 w-6 rounded-full flex items-center justify-center">
                      <BiQuestionMark size={15} />
                    </div>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-white">FAQs &amp; Support</h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Get help or send feedback
                    </p>
                  </div>
                </div>
                <span className="text-orange-500 text-xl font-bold opacity-50 group-hover:opacity-100 transition">›</span>
              </div>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Show loading if query is in progress or userData is not yet available
  if (isLoading || !userData) return <ProfilePageSkeleton />;

  // Show user profile once data is ready
  return (
    <ProtectedRoute>
      <div className="bg-zinc-50 dark:bg-zinc-950 min-h-screen font-display text-[#181410] dark:text-white">
        {/* <Header2 /> */}
        <div className="">
          <User_Profile
            userData={userData}
            isLoading={isLoading}
            onProfileUpdate={refreshUser}
          />
        </div>
      </div>
    </ProtectedRoute>
  );
}

