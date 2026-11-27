import { useUserDay } from '@/lib/hooks/useUserDay';
import React, { useMemo } from 'react';
import Lights from './Lights';
import { connect } from 'react-redux';
import { getStreakSnapshot } from '@/lib/streakCelebrations.mjs';

const LightsConteiner = ({ timeGoalsSaving, userId }) => {
    const today = useUserDay();
    const snapshot = useMemo(() => getStreakSnapshot(timeGoalsSaving, today), [timeGoalsSaving, today]);
    return <Lights snapshot={snapshot} userId={userId} />;
};

const mapStateToProps = (state) => ({
    timeGoalsSaving: state.goals.timeGoalsSaving,
    userId: state.profile.profile?.id,
});

export default connect(mapStateToProps)(LightsConteiner);
