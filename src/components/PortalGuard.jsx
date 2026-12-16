import { Navigate } from "react-router-dom";
import { useAuth } from "../lib/authContext.jsx";

export default function PortalGuard({ children }) {
  const { user, authReady, roleLoading, isAdmin } = useAuth();

  if (!authReady || roleLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="liquid-glass rounded-xl px-5 py-3 text-xs font-semibold text-[var(--color-ink-soft)]">
          Verifying Super Admin session...
        </div>
      </div>
    );
  }

  // Only authorized Super Admins may enter /admin; unauthenticated visitors return to /
  if (!user || !isAdmin) {
    return <Navigate to="/" replace />;
  }

  return children;
}
