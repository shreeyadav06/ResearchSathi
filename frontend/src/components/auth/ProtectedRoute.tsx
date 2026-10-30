import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

export const ProtectedRoute: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--bg-page-gradient, linear-gradient(135deg, #F9E8E0 0%, #F5D5C8 50%, #F2C4B8 100%))",
          fontFamily: "var(--font-sans, Inter, sans-serif)",
          color: "var(--text-primary, #1A1A1A)",
          gap: "16px",
        }}
      >
        <div
          style={{
            width: "48px",
            height: "48px",
            borderRadius: "50%",
            border: "3px solid rgba(232, 67, 42, 0.2)",
            borderTopColor: "var(--brand-primary, #E8432A)",
            animation: "rs-spin 0.8s linear infinite",
          }}
        />
        <style>
          {`
            @keyframes rs-spin {
              to { transform: rotate(360deg); }
            }
          `}
        </style>
        <span style={{ fontSize: "14px", fontWeight: 500, letterSpacing: "0.02em", opacity: 0.8 }}>
          Verifying Scholarly Identity...
        </span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};
