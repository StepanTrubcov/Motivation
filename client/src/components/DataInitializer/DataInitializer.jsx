'use client';

import { useUserDay } from '@/lib/hooks/useUserDay';
import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useBottomNav } from '@/context/BottomNavContext';
import { useLanguage } from '@/context/LanguageContext';
import LoadingScreen from '@/components/LoadingScreen/LoadingScreen';
import FirstTimeOnboarding from '@/components/FirstTimeOnboarding/FirstTimeOnboarding';
import { addProfile } from '@/redux/profile_reducer';
import { getReminderSettings } from '@/lib/api/reminders';
import { addStatus, checkTimeGoalsSaving } from '@/redux/goals_reducer';
import { ensureAchievementsInitialized, checkAchievementsInBackground } from '@/redux/assignments_reducer';
import AchievementCelebrationManager from '@/components/Achievements/AchievementCelebration/AchievementCelebrationManager';

const DataInitializer = ({ children }) => {
    const dispatch = useDispatch();
    const { setShowBottomNav } = useBottomNav();
    const { t, changeLanguage } = useLanguage();
    const user = useSelector((state) => state.profile.profile);
    const ThereAreUsers = useSelector((state) => state.goals.ThereAreUsers);
    const timeGoalsSaving = useSelector((state) => state.goals.timeGoalsSaving);
    const goals = useSelector((state) => state.goals.goals);
    const assignmentsLoaded = useSelector((state) => state.assignments.assignmentsLoaded);

    const [loadErrorKey, setLoadErrorKey] = useState(null);
    const [retry, setRetry] = useState(0);
    const [loadedOwner, setLoadedOwner] = useState(() => user?.id && ThereAreUsers && assignmentsLoaded ? user.id : null);
    const [reminderCheck, setReminderCheck] = useState(null);
    const today = useUserDay();
    const lastLoadedDay = useRef(null);
    const lastAppliedDbLanguageRef = useRef(null);

    useEffect(() => {
        let active = true;
        setLoadErrorKey(null);
        if (user?.id && retry === 0) return;
        dispatch(addProfile()).catch(error => {
            const unauthorized = [401, 403].includes(error.response?.status) || error.message?.includes('через Telegram');
            if (active) setLoadErrorKey(unauthorized ? 'loadErrorTelegram' : 'loadErrorApp');
        });
        return () => { active = false; };
    }, [dispatch, retry, user?.id]);

    useEffect(() => {
        if (!user?.id) return;
        setLoadedOwner(null);
        let active = true;
        setLoadErrorKey(null);
        Promise.all([
            dispatch(addStatus(user.id)),
            dispatch(checkTimeGoalsSaving(user.telegramId)),
            dispatch(ensureAchievementsInitialized(user.id)),
        ]).then(() => { if (active) setLoadedOwner(user.id); }).catch(() => {
            if (active) setLoadErrorKey('loadErrorData');
        });
        return () => { active = false; };
    }, [dispatch, user?.id, user?.telegramId, retry]);

    useEffect(() => {
        if (!user?.id) return;
        const controller = new AbortController();
        getReminderSettings(controller.signal).then(settings => {
            if (controller.signal.aborted) return;
            setReminderCheck({ userId: user.id, status: settings === null ? 'needed' : 'configured' });
        }).catch(() => {
            if (!controller.signal.aborted) setReminderCheck({ userId: user.id, status: 'unavailable' });
        });
        return () => controller.abort();
    }, [user?.id, retry]);

    useEffect(() => {
        const key = `${user?.id}:${user?.language}`;
        if (!user?.language || lastAppliedDbLanguageRef.current === key) return;
        lastAppliedDbLanguageRef.current = key;
        changeLanguage(user.language === 'ang' ? 'en' : 'ru');
    }, [user?.id, user?.language, changeLanguage]);

    const ready = Boolean(user?.id && loadedOwner === user.id && ThereAreUsers && assignmentsLoaded);
    useEffect(() => { setShowBottomNav(ready); }, [ready, setShowBottomNav]);

    useEffect(() => {
        if (ready) void dispatch(checkAchievementsInBackground(user.id));
    }, [ready, user?.id, user?.pts, user?.registrationDate, goals, timeGoalsSaving, dispatch]);

    useEffect(() => {
        if (!ready) return;
        const refresh = async () => {
            if (document.visibilityState !== 'visible') return;
            try {
                const previous = lastLoadedDay.current;
                if (previous?.userId !== user.id) {
                    lastLoadedDay.current = { userId: user.id, today };
                } else if (previous.today !== today) {
                    const next = { userId: user.id, today };
                    lastLoadedDay.current = next;
                    try {
                        await dispatch(addStatus(user.id));
                        await dispatch(checkTimeGoalsSaving(user.telegramId));
                    } catch (error) {
                        if (lastLoadedDay.current === next) lastLoadedDay.current = previous;
                        throw error;
                    }
                }
                await dispatch(checkAchievementsInBackground(user.id));
            } catch (error) { console.error('Не удалось обновить данные после смены дня:', error); }
        };
        void refresh();
        const interval = window.setInterval(refresh, 60000);
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.clearInterval(interval);
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [ready, user?.id, user?.telegramId, today, dispatch]);

    useEffect(() => {
        if (ready || loadErrorKey) return;
        const timer = window.setTimeout(() => setLoadErrorKey('loadErrorTimeout'), 45000);
        return () => window.clearTimeout(timer);
    }, [ready, loadErrorKey, retry]);

    if (!ready || loadErrorKey) {
        return <LoadingScreen error={loadErrorKey ? t(loadErrorKey) : null} onRetry={() => setRetry(value => value + 1)} />;
    }

    return (
        <FirstTimeOnboarding reminderStatus={reminderCheck?.userId === user.id ? reminderCheck.status : 'loading'}>
            {children}
            <AchievementCelebrationManager />
        </FirstTimeOnboarding>
    );
};

export default DataInitializer;
