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
      <div className="relative flex items-center bg-white dark:bg-zinc-900 rounded-2xl px-3 py-2.5 border border-zinc-200/80 dark:border-zinc-800 shadow-xs hover:border-zinc-300 dark:hover:border-zinc-700 transition-all duration-300 cursor-pointer">
        <div className="p-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-xl mr-2.5 transition-colors">
          <Search className="text-zinc-600 dark:text-zinc-300 transition-colors" size={20} />
        </div>

        <div className="flex-1 flex flex-col gap-0.5">
          <span className="text-sm font-bold text-gray-800 dark:text-gray-200">
            What are you craving?
          </span>
          <span className="text-xs text-gray-400 dark:text-gray-500 font-medium tracking-wide">
            Search "Jollof Rice" or "Chicken"
          </span>
        </div>

        <div className="pl-3 border-l border-zinc-200/80 dark:border-zinc-800">
          <div className="p-2 bg-zinc-100 dark:bg-zinc-800 rounded-xl transition-all duration-300 text-zinc-700 dark:text-zinc-200">
            <SlidersHorizontal size={18} />
          </div>
        </div>
      </div>
    </motion.div>
  );
}
