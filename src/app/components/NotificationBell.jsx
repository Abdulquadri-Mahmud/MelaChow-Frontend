'use client';

import { Bell } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useSocket } from '@/app/context/SocketContext';

export default function NotificationBell({ href = '/notifications' }) {
    const router = useRouter();
    const { unreadCount, isConnected: isRealtimeConnected } = useSocket();

    return (
        <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => router.push(href)}
            className="relative p-2 bg-orange-50/75 dark:bg-orange-500/10 border border-orange-200/70 dark:border-orange-500/25 rounded-xl hover:bg-orange-500 hover:border-orange-500 transition-all group"
            aria-label="Notifications"
            title={isRealtimeConnected ? 'Real-time updates active' : 'Using fallback polling'}
        >
            <Bell
                size={17}
                className={`transition-all duration-300 ${unreadCount > 0
                    ? 'text-orange-600 dark:text-orange-400 group-hover:text-white scale-110'
                    : 'text-orange-600/80 dark:text-orange-400 group-hover:text-white'
                    }`}
            />

            <AnimatePresence>
                {unreadCount > 0 && (
                    <motion.div
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        className="absolute -top-1 -right-1 flex"
                    >
                        <span className="relative flex h-5 w-5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-5 w-5 bg-orange-600 text-white text-[10px] items-center justify-center font-black shadow-lg shadow-orange-500/30 border-2 border-white dark:border-slate-900">
                                {unreadCount > 9 ? '9+' : unreadCount}
                            </span>
                        </span>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Premium Connection indicator */}
            <div className="absolute -bottom-0.5 -right-0.5">
                <div className={`w-2.5 h-2.5 rounded-full border-2 border-white dark:border-slate-900 shadow-sm transition-colors duration-500 ${isRealtimeConnected ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`} />
                {isRealtimeConnected && (
                    <div className="absolute inset-0 w-2.5 h-2.5 bg-emerald-500 rounded-full animate-ping opacity-30" />
                )}
            </div>
        </motion.button>
    );
}
