import { useEffect, useRef } from 'react';
import { bootstrapUserData } from '@/data';
import { useAuth } from './AuthContext';

export function DataBootstrap() {
  const { user } = useAuth();
  const lastUid = useRef<string | null>(null);

  useEffect(() => {
    if (!user?.uid || lastUid.current === user.uid) {
      return;
    }
    lastUid.current = user.uid;
    bootstrapUserData(user.uid).catch(() => {
      lastUid.current = null;
    });
  }, [user?.uid]);

  return null;
}
