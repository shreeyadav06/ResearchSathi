import React, { useState, useEffect } from "react";

interface UserAvatarProps {
  photoURL?: string | null;
  displayName?: string | null;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  photoURL,
  displayName,
  size = 28,
  className = "rs-nav-avatar",
  style,
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [photoURL]);

  const initial = (displayName && displayName.trim())
    ? displayName.trim().charAt(0).toUpperCase()
    : "S";

  if (photoURL && !hasError) {
    return (
      <img
        src={photoURL}
        alt={displayName || "Avatar"}
        className={className}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          objectFit: "cover",
          display: "inline-block",
          flexShrink: 0,
          ...style,
        }}
      />
    );
  }

  return (
    <div
      className="rs-nav-avatar-placeholder"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size * 0.42)),
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: "50%",
        flexShrink: 0,
        ...style,
      }}
    >
      {initial}
    </div>
  );
};
