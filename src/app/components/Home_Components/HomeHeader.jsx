"use client";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MapPin, ChevronDown, ShoppingBag, Search } from "lucide-react";
import { useUserStorage } from "@/app/hooks/useUserStorage";
import Link from "next/link";
import { useCart } from "@/app/context/CartContext";
import { useRouter } from "next/navigation";
import NotificationBell from "@/app/components/NotificationBell";
import ProfileIconWithBadge from "../App_Header/ProfileIconWithBadge";
import { useLocationStore } from "@/app/store/userLocationStore";

export default function HomeHeader({ onGuestLocationClick }) {
  const { user, isLoading } = useUserStorage();
  const { userLocation } = useLocationStore();
  const { cartItemCount } = useCart();
  const router = useRouter();
  const totalItems = cartItemCount;
  const [greeting, setGreeting] = useState("Hello");
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const hour = new Date().getHours();
    if (hour < 12) setGreeting("Good Morning");
    else if (hour < 18) setGreeting("Good Afternoon");
    else setGreeting("Good Evening");
  }, []);

  const defaultAddress = user?.addresses?.find(addr => addr.isDefault) || user?.addresses?.[0];
  const defaultCity = defaultAddress?.city || defaultAddress?.cityName || userLocation?.city;
  const defaultState = defaultAddress?.state || defaultAddress?.stateName || userLocation?.state;
  const defaultLocation = defaultAddress?.addressLine
    || defaultAddress?.formattedAddress
    || userLocation?.addressLine
    || [defaultCity, defaultState].filter(Boolean).join(", ");

  const handleLocationClick = () => {
    if (user) {
      router.push('/profile/address');
    } else if (typeof onGuestLocationClick === "function") {
      onGuestLocationClick();
    } else {
      router.push('/auth/signin');
    }
  };

  return (
    <header
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="sticky top-0 z-50 w-full"
    >
      {/* Premium Glassmorphism Container */}
      <div className="bg-white dark:bg-zinc-900 border-b border-orange-100/80 dark:border-b-orange-500/20">
        <div className="max-w-7xl mx-auto lg:px-6 pr-2 py-2 sm:py-4">
          <div className="flex items-center justify-between">

            {/* Left Section: Branding & Location */}
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-4">
              {/* Optional: Logo Mark */}
              <Link href="/" className="hidden lg:flex items-center gap-2 group">
                <div className="w-10 h-10 bg-orange-500 rounded-2xl flex items-center justify-center group-hover:rotate-6 transition-transform">
                  <span className="text-white font-black italic text-xl">G</span>
                </div>
              </Link>

              {/* Location Picker - Refined UI */}
              <motion.div
                onClick={handleLocationClick}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex min-w-0 flex-col cursor-pointer group px-2 transition-colors"
              >
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className="text-[10px] font-black uppercase text-orange-500 tracking-widest italic opacity-80">
                    Deliver to
                  </span>
                  <ChevronDown size={10} className="text-orange-400 group-hover:translate-y-0.5 transition-transform" />
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin size={12} className="text-orange-500" />
                  <span className="min-w-0 max-w-[42vw] truncate text-sm font-black text-gray-900 dark:text-gray-100 sm:max-w-[240px]">
                    {!isMounted ? "Select Location" : (defaultLocation || "Select Location")}
                  </span>
                </div>
              </motion.div>
            </div>

            {/* Right Section: Actions & User */}
            <div className="flex items-center gap-3 md:gap-4">

              {/* Notification Bell (logged in) or Sign In pill (guest) */}
              {user ? (
                <div className="p-0.5">
                  <NotificationBell />
                </div>
              ) : (
                <Link
                  href="/auth/signin"
                  className="rounded-xl bg-orange-600 px-3 py-2 text-xs font-bold text-white shadow-sm shadow-orange-600/20 active:scale-95 transition"
                >
                  Sign In
                </Link>
              )}

              {/* Cart Button - Styled for Premium Feel */}
              <Link href="/orders?activeTab=cart" className="p-0.5">
                <motion.div
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="relative p-2 bg-orange-50/80 dark:bg-orange-500/10 rounded-xl hover:bg-orange-500 dark:hover:bg-orange-500 text-orange-600 dark:text-orange-400 hover:text-white transition-all border border-orange-200/70 dark:border-orange-500/25 hover:border-orange-500 group"
                >
                  <ShoppingBag className="text-orange-600 dark:text-orange-400 group-hover:text-white transition-colors" size={17} />
                  <AnimatePresence>
                    {totalItems > 0 && (
                      <motion.span
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        className="absolute -top-1.5 -right-1.5 bg-orange-500 text-white text-[10px] w-5 h-5 rounded-full flex items-center justify-center font-black ring-2 ring-white dark:ring-zinc-900"
                      >
                        {totalItems}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.div>
              </Link>

              
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

{/* <h2 className="font-semibold text-gray-800 text-sm">
  {defaultAddress 
    ? defaultAddress.addressLine 
    : "Select your address"}
</h2> */}
