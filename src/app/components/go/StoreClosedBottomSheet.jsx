"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Clock } from "lucide-react";

export default function StoreClosedBottomSheet({ market, isOpen, onClose, onBrowseOpenStores }) {
  if (!market) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[10020] flex items-end justify-center bg-black/50 backdrop-blur-[1px]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0"
          />
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 300 }}
            className="relative z-10 w-full max-w-lg rounded-t-3xl bg-white px-5 pb-8 pt-3 shadow-2xl dark:bg-zinc-900"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">Store closed</h3>
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-bold text-[#FF6B00] hover:underline"
              >
                Close
              </button>
            </div>

            <div className="mt-6 flex flex-col items-center text-center">
              <div className="grid h-14 w-14 place-items-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                <Clock size={26} />
              </div>

              <p className="mt-4 text-sm font-extrabold text-zinc-900 dark:text-white">
                {market.name} {market.nextOpenText ? market.nextOpenText.toLowerCase() : "is currently closed"}
              </p>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                This store is currently closed and will be open for orders soon. You can still browse items or explore other open stores.
              </p>

              <button
                type="button"
                onClick={onBrowseOpenStores}
                className="mt-6 h-12 w-full rounded-2xl bg-[#FF6B00] text-sm font-extrabold text-white shadow-sm transition hover:bg-[#e55f00] active:scale-[0.99]"
              >
                Browse open stores
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
