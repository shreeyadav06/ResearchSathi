import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, FolderKanban, LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { UserAvatar } from "./UserAvatar";
import { SignOutConfirmModal } from "./SignOutConfirmModal";

interface UserProfileMenuProps {
  compact?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export const UserProfileMenu: React.FC<UserProfileMenuProps> = ({
  compact = false,
  className = "",
  style,
}) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    if (!dropdownOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [dropdownOpen]);

  if (!user) return null;

  const handleSignOutClick = () => {
    setDropdownOpen(false);
    setShowSignOutConfirm(true);
  };

  const handleConfirmedLogout = async () => {
    await logout();
    navigate("/");
  };

  const displayName = user.displayName || "Scholar";
  const avatarSize = compact ? 24 : 28;

  return (
    <>
      <div 
        className={`rs-profile-dropdown-wrapper ${className}`} 
        ref={dropdownRef}
        style={style}
      >
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setDropdownOpen(!dropdownOpen)}
          className={`rs-profile-btn ${compact ? "compact" : ""}`}
          aria-label="User Account Menu"
          aria-expanded={dropdownOpen}
          type="button"
        >
          <UserAvatar 
            photoURL={user.photoURL} 
            displayName={displayName} 
            size={avatarSize} 
          />
          <span className="rs-nav-user-name">{displayName}</span>
          <ChevronDown 
            size={compact ? 13 : 14} 
            className={`rs-chevron ${dropdownOpen ? "open" : ""}`} 
          />
        </motion.button>

        <AnimatePresence>
          {dropdownOpen && (
            <motion.div
              className="rs-profile-dropdown-menu"
              initial={{ opacity: 0, scale: 0.94, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="rs-profile-dropdown-header">
                <div className="rs-profile-dropdown-name">{displayName}</div>
                <div className="rs-profile-dropdown-email">{user.email || ""}</div>
              </div>

              <div className="rs-profile-dropdown-divider" />

              <button
                type="button"
                onClick={() => {
                  setDropdownOpen(false);
                  navigate("/projects");
                }}
                className="rs-profile-dropdown-item"
              >
                <FolderKanban size={15} />
                <span>My Workspaces</span>
              </button>

              <button
                type="button"
                onClick={handleSignOutClick}
                className="rs-profile-dropdown-item rs-item-danger"
              >
                <LogOut size={15} />
                <span>Sign Out</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Confirmation Modal */}
      <SignOutConfirmModal
        isOpen={showSignOutConfirm}
        onClose={() => setShowSignOutConfirm(false)}
        onConfirm={handleConfirmedLogout}
        userName={displayName}
      />
    </>
  );
};

