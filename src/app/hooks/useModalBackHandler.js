"use client";

import { useEffect, useRef } from "react";

let modalBackSeq = 0;

/**
 * Registers an open modal, drawer, or sub-step with the browser history stack
 * so Android hardware back, iOS/mobile swipe-back, and browser back close the
 * topmost overlay instead of navigating away from the current page.
 */
export function useModalBackHandler(isOpen, onClose, modalKey = "modal") {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || typeof window === "undefined") return;

    const entryId = `${modalKey}:${++modalBackSeq}`;
    let closedByPop = false;

    window.history.pushState(
      { ...(window.history.state || {}), melachowModal: entryId },
      ""
    );

    const handlePopState = () => {
      // Only close if THIS modal's history entry was popped (another nested modal
      // on top may still own a different entryId, or may have just popped to us).
      if (window.history.state?.melachowModal === entryId) return;
      closedByPop = true;
      onCloseRef.current?.();
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      if (!closedByPop && window.history.state?.melachowModal === entryId) {
        window.history.back();
      }
    };
  }, [isOpen, modalKey]);
}
