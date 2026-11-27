'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useLanguage } from '@/context/LanguageContext';
import { useTutorial } from '@/context/TutorialContext';
import { useFirstTimeOnboarding } from '@/components/FirstTimeOnboarding/FirstTimeOnboarding';
import { translateAchievements } from '@/utils/achievementsTranslations';
import { acknowledgeAchievement, achievementCelebrationId, celebrationStorageKey, pendingAchievements, readSeenAchievements } from '@/lib/achievementCelebrations.mjs';
import { resolveAchievementImage } from '@/lib/achievementImages';
import AchievementCelebration from './AchievementCelebration';
import ModalWindowMe from '../ModalWindowMe/ModalWindowMe';

const getStorage = () => { try { return window.localStorage; } catch { return null; } };

export default function AchievementCelebrationManager() {
  const userId = useSelector(state => state.profile.profile?.id);
  const achievements = useSelector(state => state.assignments.assignments);
  const { language } = useLanguage();
  const { isOpen: tutorialOpen } = useTutorial();
  const { stage: onboardingStage, rewardsFinished } = useFirstTimeOnboarding();
  const [session, setSession] = useState(null);
  const [blocked, setBlocked] = useState(true);
  const [visible, setVisible] = useState(false);
  const [shareAchievement, setShareAchievement] = useState(null);

  useEffect(() => {
    if (!userId) return;
    const url = new URL(window.location.href);
    const replay = process.env.NODE_ENV === 'development' && url.searchParams.get('achievementReplay') === '1';
    if (replay) {
      url.searchParams.delete('achievementReplay');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
    setSession(previous => previous?.userId === userId ? previous : {
      userId, replay, seen: replay ? new Set() : readSeenAchievements(userId, getStorage()), active: null,
    });
    const storageEvent = event => {
      if (event.key && event.key !== celebrationStorageKey(userId)) return;
      const seen = readSeenAchievements(userId, getStorage());
      setSession(previous => previous?.userId === userId && !previous.replay ? { ...previous, seen } : previous);
    };
    window.addEventListener('storage', storageEvent);
    return () => window.removeEventListener('storage', storageEvent);
  }, [userId]);

  useEffect(() => {
    const check = () => {
      setVisible(!document.hidden);
      // Wait for onboarding, streak celebrations and other dialogs to close.
      const otherDialog = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(element =>
        !element.closest('[data-achievement-celebration]') &&
        element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden'
      );
      setBlocked(otherDialog);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal', 'hidden'] });
    document.addEventListener('visibilitychange', check);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', check); };
  }, []);

  const translated = useMemo(() => translateAchievements(achievements || [], language), [achievements, language]);
  const currentSession = userId && session?.userId === userId ? session : null;
  const achievement = currentSession?.active;
  const currentShare = shareAchievement?.celebrationUserId === userId ? shareAchievement : null;
  const pending = currentSession ? pendingAchievements(translated, currentSession.seen, {
    onboardingRewards: onboardingStage === 'rewards', replay: currentSession.replay,
  }) : [];
  const next = pending[0];

  useEffect(() => {
    if (!next || achievement || currentShare || !visible || blocked || tutorialOpen ||
        !['done', 'rewards'].includes(onboardingStage)) return;
    const seen = acknowledgeAchievement(userId, next, getStorage());
    setSession(previous => previous?.userId === userId && !previous.active ? {
      ...previous,
      active: next,
      seen: previous.replay ? new Set([...previous.seen, achievementCelebrationId(next)]) : seen,
    } : previous);
  }, [next, achievement, currentShare, visible, blocked, tutorialOpen, onboardingStage, userId]);

  useEffect(() => {
    if (onboardingStage === 'rewards' && currentSession && !next && !achievement && !currentShare) rewardsFinished();
  }, [onboardingStage, currentSession, next, achievement, currentShare, rewardsFinished]);

  const close = () => {
    setSession(previous => previous?.userId === userId ? { ...previous, active: null } : previous);
  };
  const share = () => {
    setShareAchievement({
      ...achievement, active: achievement.rarity,
      img: resolveAchievementImage(achievement.image, achievement),
      celebrationUserId: userId,
    });
    close();
  };

  return <>
    {achievement && (
      <AchievementCelebration key={achievementCelebrationId(achievement)} achievement={achievement} onClose={close} onShare={share} />
    )}
    {currentShare && <ModalWindowMe isModalOpen={currentShare} closeModal={() => setShareAchievement(null)} />}
  </>;
}
