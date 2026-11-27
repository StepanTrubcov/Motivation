'use client';

import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { userDay } from '../userDay.mjs';

export function useUserDay() {
  const timeZone = useSelector(state => state.profile.profile?.timeZone);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let timer;
    function update() {
      window.clearTimeout(timer);
      const timestamp = Date.now();
      setNow(timestamp);
      timer = window.setTimeout(update, 60_000 - timestamp % 60_000);
    }
    update();
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  return userDay(now, timeZone);
}
