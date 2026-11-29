"use client";

import { motion } from "framer-motion";
import { Search, SlidersHorizontal, MapPin } from "lucide-react";
import { useRouter } from "next/navigation";

export default function SearchBar() {
  const router = useRouter();

  const handleClick = () => {
    router.push("/search");
  };

  return (
    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.3, duration: 0.4 }}
      whileHover={{ scale: 1.01 }}
      whileTap={{ scale: 0.98 }}
      className="mt-2 relative z-20 group"
      onClick={handleClick}
    >
      <div className="absolute inset-0 bg-orange-400/30 blur-lg opacity-25 rounded-2xl group-hover:opacity-45 transition-opacity duration-300" />

      <div className="relative flex items-center bg-white dark:bg-zinc-900 rounded-2xl px-3 py-2.5 border border-orange-200/75 dark:border-orange-500/25 shadow-[0_10px_28px_rgba(249,115,22,0.10)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.28)] group-hover:border-orange-400 group-hover:shadow-[0_14px_34px_rgba(249,115,22,0.20)] dark:group-hover:border-orange-500/50 transition-all duration-300 cursor-pointer">
        <div className="p-1.5 bg-orange-50 dark:bg-orange-500/15 rounded-xl mr-2.5 group-hover:bg-orange-100 dark:group-hover:bg-orange-500/25 transition-colors">
          <Search className="text-orange-500 group-hover:text-orange-600 transition-colors" size={20} />
        </div>

        <div className="flex-1 flex flex-col gap-0.5">
          <span className="text-sm font-bold text-gray-800 dark:text-gray-200">
            What are you craving?
          </span>
          <span className="text-xs text-gray-400 dark:text-gray-500 font-medium tracking-wide">
            Search "Jollof Rice" or "Chicken"
          </span>
        </div>

        <div className="pl-3 border-l border-orange-100 dark:border-zinc-800">
          <div className="p-2 bg-gradient-to-tr from-orange-500 to-orange-600 rounded-xl shadow-md shadow-orange-500/25 group-hover:from-orange-400 group-hover:to-orange-600 group-hover:shadow-lg group-hover:shadow-orange-500/35 transition-all duration-300 text-white">
            <SlidersHorizontal size={18} />
          </div>
        </div>
      </div>
    </motion.div>
  );
}
