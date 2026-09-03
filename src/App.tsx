import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Toaster } from 'sonner';
import { auth } from './lib/firebase';
import { getUserProfile } from './lib/firestore';
import { useAuthStore } from './stores';
import useOnlineStatus from './hooks/useOnlineStatus';
import Layout from './components/layout/Layout';
import ProtectedRoute from './components/layout/ProtectedRoute';
import Login from './pages/Login';
import POS from './pages/POS';
import Checkout from './pages/Checkout';
import Orders from './pages/Orders';
import Summary from './pages/Summary';
import Dashboard from './pages/Dashboard';
import Expenses from './pages/Expenses';
import Setting from './pages/Setting';

function App() {
  const { setUser, setUserProfile, setLoading, userProfile } = useAuthStore();
  useOnlineStatus();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUser(user);
        const profile = await getUserProfile(user.uid);
        setUserProfile(profile);
      } else {
        setUser(null);
        setUserProfile(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const getDefaultRoute = () => {
    if (!userProfile) return '/login';
    switch (userProfile.role) {
      case 'admin': return '/pos';
      case 'owner': return '/dashboard';
      case 'employee': return '/pos';
      default: return '/login';
    }
  };

  return (
    <BrowserRouter>
      <Toaster position="top-right" richColors />
      <Routes>
        <Route path="/login" element={<Login />} />

        <Route element={
          <ProtectedRoute allowedRoles={['admin', 'owner', 'employee']}>
            <Layout />
          </ProtectedRoute>
        }>
          {/* Employee + Admin routes */}
          <Route path="/pos" element={
            <ProtectedRoute allowedRoles={['admin', 'employee']}>
              <POS />
            </ProtectedRoute>
          } />
          <Route path="/checkout" element={
            <ProtectedRoute allowedRoles={['admin', 'employee']}>
              <Checkout />
            </ProtectedRoute>
          } />
          <Route path="/orders" element={
            <ProtectedRoute allowedRoles={['admin', 'employee']}>
              <Orders />
            </ProtectedRoute>
          } />
          <Route path="/summary" element={
            <ProtectedRoute allowedRoles={['admin', 'employee']}>
              <Summary />
            </ProtectedRoute>
          } />

          {/* Owner + Admin routes */}
          <Route path="/dashboard" element={
            <ProtectedRoute allowedRoles={['admin', 'owner']}>
              <Dashboard />
            </ProtectedRoute>
          } />
          <Route path="/expenses" element={
            <ProtectedRoute allowedRoles={['admin', 'owner']}>
              <Expenses />
            </ProtectedRoute>
          } />
          <Route path="/setting" element={
            <ProtectedRoute allowedRoles={['admin', 'owner']}>
              <Setting />
            </ProtectedRoute>
          } />
        </Route>

        <Route path="*" element={<Navigate to={getDefaultRoute()} replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
