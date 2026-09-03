import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../stores';
import { useTranslation } from 'react-i18next';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { t } = useTranslation();
  const { user, userProfile, loading } = useAuthStore();
  const location = useLocation();

  if (loading) {
    return (
      <div className="app-frame flex h-screen w-full items-center justify-center">
        <div className="flex flex-col items-center">
          <svg className="mb-4 h-10 w-10 animate-spin text-[var(--pos-teal)]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span className="font-bold text-[var(--pos-muted)]">{t('common.loading')}</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const role = userProfile?.role;

  if (allowedRoles && !allowedRoles.includes(role)) {
    if (role === 'admin' || role === 'employee') {
      return <Navigate to="/pos" replace />;
    } else if (role === 'owner') {
      return <Navigate to="/dashboard" replace />;
    } else {
      return <Navigate to="/login" replace />;
    }
  }

  return children;
}
