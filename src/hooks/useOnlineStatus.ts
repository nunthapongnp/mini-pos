import { useEffect, useState } from 'react';
import { useOnlineStore } from '../stores';

export default function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const { setOnline } = useOnlineStore();

  useEffect(() => {
    // Set initial state in store
    setOnline(navigator.onLine);

    const handleOnline = () => {
      setIsOnline(true);
      setOnline(true);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [setOnline]);

  return isOnline;
}
