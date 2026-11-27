import { useUserDay } from '@/lib/hooks/useUserDay';
import { shiftDay } from '@/lib/userDay.mjs';
import { getStreakSnapshot } from '@/lib/streakCelebrations.mjs';
import React, { useMemo } from "react";
import Yesterday from "./Yesterday";
import { connect } from "react-redux";
import { useLanguage } from '@/context/LanguageContext';
import { translateGoals } from '@/utils/goalsTranslations';
import { addStatus, addStatusNew, checkTimeGoalsSaving, newStatusSavingGoal } from "@/redux/goals_reducer";
import { deletePoints, setPoints } from "@/redux/profile_reducer";
import { addTextGenerationData } from "@/redux/generation_reducer";

const YesterdayConteiner = (props) => {
    const { language } = useLanguage();
    const today = useUserDay();
    const date = shiftDay(today, -1);

    const goalsForSelectedDate = useMemo(() => {
        const goalsData = props.timeGoalsSaving;

        if (!date || !goalsData || !props.goals) {
            return [];
        }
        const dateEntry = goalsData.find(entry => entry.date === date);

        if (!dateEntry || !dateEntry.goalData) {
            return [];
        }
        const resultGoals = dateEntry.goalData.map(goalData => {
            const goal = props.goals.find(g => g.id === goalData.idGoals);

            if (goal) {
                return {
                    ...goal,
                    status: goalData.status,
                    quantity: goalData.quantity ?? null,
                    ...(goalData.durationMinutes !== undefined ? { durationMinutes: goalData.durationMinutes } : {}),
                    ...(goalData.targetTime ? { targetTime: goalData.targetTime } : {}),
                };
            }

            return null;
        }).filter(Boolean);

        // Переводим цели перед возвратом
        try {
            const goalsCopy = resultGoals.map(g => ({ ...g }));
            const translated = translateGoals(goalsCopy, language);
            return Array.isArray(translated) && translated.length === resultGoals.length 
                ? translated 
                : goalsCopy;
        } catch (error) {
            console.error('Error translating goals in YesterdayConteiner:', error);
            return resultGoals;
        }
    }, [date, props.timeGoalsSaving, props.goals, language]);

    const series = useMemo(() => getStreakSnapshot(props.timeGoalsSaving, today).days, [props.timeGoalsSaving, today]);

    const isTodayCompleted = useMemo(() => {
        if (!props.timeGoalsSaving || !Array.isArray(props.timeGoalsSaving)) return false;
        const todayDay = props.timeGoalsSaving.find((item) => item.date === today);
        return todayDay?.goalData?.some((g) => g.status === "completed") ?? false;
    }, [props.timeGoalsSaving, today]);

    return <div>

        {goalsForSelectedDate.length !== 0 && <Yesterday addTextGenerationData={props.addTextGenerationData} series={series} isTodayCompleted={isTodayCompleted} setDisplay={props.setDisplay} deletePoints={props.deletePoints} newStatusSavingGoal={props.newStatusSavingGoal} profile={props.profile} userId={props.userId} addStatus={props.addStatus} setPoints={props.setPoints} checkTimeGoalsSaving={props.checkTimeGoalsSaving} selectedDate={date} goalsForSelectedDate={goalsForSelectedDate} addStatusNew={props.addStatusNew} />}
    </div>
}

const mapStateToProps = (state) => ({
    timeGoalsSaving: state.goals.timeGoalsSaving,
    userId: state.profile.profile.id,
    profile: state.profile.profile,
    goals: state.goals.goals
})

export default connect(mapStateToProps, { addTextGenerationData, deletePoints, newStatusSavingGoal, addStatusNew, checkTimeGoalsSaving, setPoints, addStatus })(YesterdayConteiner);
