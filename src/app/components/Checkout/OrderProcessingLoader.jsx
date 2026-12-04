"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle, Clock, Loader2, CreditCard, ShieldCheck, ExternalLink } from "lucide-react";

/**
 * Loading state component displayed during order processing & Paystack handoff
 *
 * @param {Object} props
 * @param {string} props.currentStep - validating | checking | calculating | preparing | redirecting
 * @param {string|null} props.redirectUrl - Paystack authorization URL when redirecting
 * @param {string|null} props.orderId - Created order reference when redirecting
 * @param {Function|null} props.onCancelRedirect - Optional fallback to dismiss if redirect stalls
 */
export default function OrderProcessingLoader({
    currentStep = "validating",
    redirectUrl = null,
    orderId = null,
    onCancelRedirect = null,
}) {
    const [showFallbackLink, setShowFallbackLink] = useState(false);
    const isRedirecting = currentStep === "redirecting";

    useEffect(() => {
        if (!isRedirecting) {
            setShowFallbackLink(false);
            return undefined;
        }
        const timer = window.setTimeout(() => setShowFallbackLink(true), 4500);
        return () => window.clearTimeout(timer);
    }, [isRedirecting]);

    const steps = [
        { id: "validating", label: "Validating items", icon: CheckCircle },
        { id: "checking", label: "Checking availability", icon: CheckCircle },
        { id: "calculating", label: "Calculating total", icon: Loader2 },
        { id: "preparing", label: "Preparing payment", icon: Clock },
        { id: "redirecting", label: "Opening Paystack checkout", icon: ShieldCheck },
    ];

    const getStepStatus = (stepId) => {
        const currentIndex = steps.findIndex(s => s.id === currentStep);
        const stepIndex = steps.findIndex(s => s.id === stepId);

        if (stepIndex < currentIndex) return "completed";
        if (stepIndex === currentIndex) return "loading";
        return "pending";
    };

    return (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-md flex items-center justify-center z-[10002] p-4">
            <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.25 }}
                className="bg-white dark:bg-zinc-900 rounded-[32px] p-6 sm:p-7 max-w-sm w-full shadow-2xl border border-zinc-100 dark:border-zinc-800 relative overflow-hidden"
            >
                {/* Decorative background glow */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-orange-500/10 rounded-full -translate-y-12 translate-x-12 blur-3xl pointer-events-none" />
                <div className="absolute bottom-0 left-0 w-24 h-24 bg-orange-500/10 rounded-full translate-y-12 -translate-x-12 blur-2xl pointer-events-none" />

                {/* Spinner */}
                <div className="flex justify-center mb-5">
                    <div className="relative">
                        <div className="w-20 h-20 border-4 border-zinc-100 dark:border-zinc-800 rounded-full"></div>
                        <div className={`w-20 h-20 border-4 border-t-transparent rounded-full animate-spin absolute top-0 left-0 ${isRedirecting ? "border-emerald-500" : "border-orange-500"}`}></div>
                        <div className="absolute inset-0 flex items-center justify-center">
                            {isRedirecting ? (
                                <ShieldCheck className="text-emerald-500" size={32} strokeWidth={2.3} />
                            ) : (
                                <CreditCard className="text-orange-500" size={30} strokeWidth={2.3} />
                            )}
                        </div>
                    </div>
                </div>

                {/* Title */}
                <h3 className="text-xl font-black text-zinc-900 dark:text-white text-center mb-1 tracking-tight">
                    {isRedirecting ? "Opening Secure Payment" : "Confirming Your Order"}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center mb-6 font-medium">
                    {isRedirecting
                        ? orderId
                            ? `Order #${orderId} is ready — connecting you to Paystack...`
                            : "Connecting you safely to Paystack checkout..."
                        : "Hang tight, preparing your order"}
                </p>

                {/* Progress Steps */}
                <div className="space-y-2.5 mb-5">
                    {steps.map((step, index) => {
                        const status = getStepStatus(step.id);

                        return (
                            <motion.div
                                key={step.id}
                                initial={{ opacity: 0, x: -12 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: index * 0.06 }}
                                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl transition-all border ${status === "completed"
                                        ? "bg-emerald-50/60 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30"
                                        : status === "loading"
                                            ? "bg-orange-50/70 dark:bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-200/80 dark:border-orange-500/30 shadow-xs"
                                            : "bg-zinc-50 dark:bg-zinc-800/40 text-zinc-400 border-zinc-100 dark:border-zinc-800"
                                    }`}
                            >
                                <div className={`flex-shrink-0 ${status === "loading" ? "animate-spin" : ""}`}>
                                    {status === "completed" ? (
                                        <CheckCircle size={17} className="text-emerald-500" />
                                    ) : status === "loading" ? (
                                        <Loader2 size={17} className="text-orange-500" />
                                    ) : (
                                        <Clock size={17} className="text-zinc-400" />
                                    )}
                                </div>

                                <span className="text-xs font-bold tracking-tight">
                                    {step.label}
                                </span>

                                {status === "completed" && (
                                    <motion.div
                                        initial={{ scale: 0 }}
                                        animate={{ scale: 1 }}
                                        className="ml-auto"
                                    >
                                        <div className="w-2 h-2 bg-emerald-500 rounded-full"></div>
                                    </motion.div>
                                )}
                            </motion.div>
                        );
                    })}
                </div>

                {/* Manual fallback link if Paystack redirect takes longer than 4.5s */}
                {isRedirecting && showFallbackLink && redirectUrl ? (
                    <div className="space-y-2">
                        <a
                            href={redirectUrl}
                            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 py-3 text-xs font-bold text-white shadow-md shadow-orange-600/20 active:scale-[0.98] transition"
                        >
                            <span>Continue to Paystack</span>
                            <ExternalLink size={14} />
                        </a>
                        {onCancelRedirect && (
                            <button
                                type="button"
                                onClick={onCancelRedirect}
                                className="w-full py-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-white"
                            >
                                Cancel &amp; go back
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/60 rounded-2xl px-3.5 py-2.5 flex items-center justify-center gap-2">
                        <ShieldCheck size={14} className="text-emerald-500 shrink-0" />
                        <p className="text-[11px] text-zinc-600 dark:text-zinc-300 font-semibold">
                            {isRedirecting ? "Secured by Paystack • Do not close" : "Please do not close or refresh"}
                        </p>
                    </div>
                )}
            </motion.div>
        </div>
    );
}

/**
 * Minimal loading spinner for inline use
 * 
 * @param {Object} props
 * @param {string} props.message - Loading message to display
 * @returns {JSX.Element}
 */
export function InlineLoader({ message = "Loading..." }) {
    return (
        <div className="flex items-center justify-center gap-3 py-4">
            <Loader2 className="animate-spin text-orange-600" size={18} />
            <span className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-widest italic">{message}</span>
        </div>
    );
}
