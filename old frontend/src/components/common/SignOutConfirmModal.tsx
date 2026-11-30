import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { LogOut, X } from "lucide-react";

interface SignOutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  userName?: string | null;
}

export const SignOutConfirmModal: React.FC<SignOutConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  userName,
}) => {
  // Close on Escape key press
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="rs-confirm-modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="signout-modal-title"
        >
          <motion.div
            className="rs-confirm-modal-card"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ type: "spring", stiffness: 450, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Close Button */}
            <button
              onClick={onClose}
              className="rs-confirm-modal-close"
              aria-label="Close dialog"
            >
              <X size={18} />
            </button>

            {/* Header Icon & Title */}
            <div className="rs-confirm-modal-header">
              <div className="rs-confirm-modal-icon">
                <LogOut size={22} strokeWidth={2.2} />
              </div>
              <div>
                <h3 id="signout-modal-title" className="rs-confirm-modal-title">
                  Sign out of ResearchSathi?
                </h3>
                <p className="rs-confirm-modal-subtitle">
                  {userName ? `Signed in as ${userName}` : "Active scholar session"}
                </p>
              </div>
            </div>

            {/* Body Description */}
            <p className="rs-confirm-modal-desc">
              Are you sure you want to sign out? Your saved workspaces and persistent turn memories remain securely stored on your account.
            </p>

            {/* Actions */}
            <div className="rs-confirm-modal-actions">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={onClose}
                className="rs-confirm-btn-cancel"
                type="button"
              >
                Cancel
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  onConfirm();
                  onClose();
                }}
                className="rs-confirm-btn-danger"
                type="button"
                autoFocus
              >
                <LogOut size={15} strokeWidth={2.2} />
                <span>Sign Out</span>
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
