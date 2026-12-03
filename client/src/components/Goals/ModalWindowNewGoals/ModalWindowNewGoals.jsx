'use client';
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Clock3, X } from "lucide-react";
import { useLanguage } from '@/context/LanguageContext';
import { useTutorial } from '@/context/TutorialContext';
import styles from "./ModalWindowNewGoals.module.css";
import { Formik, Form, Field } from 'formik';
import { formatGoalDurationChoice } from '@/lib/goalTimeOptions';
import { notifications } from '@/lib/notifications';
import { CUSTOM_GOAL_TITLE_MAX_LENGTH, normalizeCustomGoalTitle } from '@/lib/customGoalTitle.mjs';
import { ACTIVE_GOAL_LIMIT, ACTIVE_GOAL_LIMIT_REACHED } from '@/lib/goalActivity.mjs';


const ModalWindowNewGoals = ({ NewGoals, isModalOpen, closeModal, userId, goalLimit }) => {
    const { t, language } = useLanguage();
    const { createGoalModalTutorialPhase, setCreateGoalModalTutorialPhase } = useTutorial();
    const [categoryOpen, setCategoryOpen] = useState(false);
    const durationOptions = [10, 20, 30, 60, 90, 120];
    const periodOptions = [30, 60, 120];
    const categoryOptions = [
        ['Sport', 'sport'],
        ['Discipline', 'discipline'],
        ['Spirituality', 'spirituality'],
        ['Self_development', 'selfDevelopment'],
    ];

    useEffect(() => {
        if (!isModalOpen) {
            setCategoryOpen(false);
            setCreateGoalModalTutorialPhase(null);
        }
    }, [isModalOpen, setCreateGoalModalTutorialPhase]);

    const handleSubmit = async (values, { setSubmitting, resetForm }) => {
        const title = normalizeCustomGoalTitle(values.title);
        if (goalLimit || !title) {
            setSubmitting(false);
            return;
        }
        const notice = notifications.begin(t('adding'));
        try {
            await NewGoals(
                userId,
                title,
                values.category,
                resetForm,
                closeModal,
                {
                    durationMinutes: values.durationMinutes,
                    selectedOption: values.selectedOption,
                }
            );
            setCreateGoalModalTutorialPhase?.(null);
            notice.success(t('goalCreatedAndTaken'));
        } catch (error) {
            if (error.response?.data?.code === ACTIVE_GOAL_LIMIT_REACHED) {
                notice.error(t('activeGoalLimit').replace('{limit}', ACTIVE_GOAL_LIMIT));
            } else {
                console.error(t('addGoalError'), error);
                notice.error(t('addGoalErrorRetry'));
            }
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AnimatePresence>
            {isModalOpen && (
                <motion.div
                    className={styles.modalBackdrop}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    onClick={closeModal}
                >
                    <motion.div
                        className={styles.modalContent}
                        data-goal-limit={goalLimit ? '' : undefined}
                        initial={{ scale: 0.8, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.8, opacity: 0 }}
                        transition={{ duration: 0.3 }}
                        onClick={(e) => {
                            e.stopPropagation();
                            if (!e.target.closest(`.${styles.categoryPicker}`)) setCategoryOpen(false);
                        }}
                        data-tutorial-id="goals-create-modal"
                    >
                        <header className={styles.modalHeader}>
                            <h2 className={styles.modalTitle}>
                                {t('addCustomGoal')}
                            </h2>
                            <button
                                type="button"
                                onClick={closeModal}
                                className={styles.closeButton}
                                aria-label={t('close')}
                            >
                                <X size={22} aria-hidden="true" />
                            </button>
                        </header>
                        <div className={styles.modalTextInfo}>
                            {t('addCustomGoalInfo')}
                        </div>

                        <Formik
                            initialValues={{
                                title: '',
                                category: 'Discipline',
                                durationMinutes: null,
                                selectedOption: null,
                            }}
                            onSubmit={handleSubmit}
                        >
                            {({ isSubmitting, values, setFieldValue }) => (
                                <Form>
                                    <fieldset className={styles.goalForm} disabled={Boolean(goalLimit)}>
                                        <div className={styles.formGroup} data-tutorial-id="goals-create-input">
                                            <div className={styles.formLabel}>
                                                <label htmlFor="title">{t('goalTitle')}</label>
                                                <span id="custom-goal-title-length" className={styles.labelHint}>
                                                    {values.title.length} / {CUSTOM_GOAL_TITLE_MAX_LENGTH}
                                                </span>
                                            </div>
                                            <Field
                                                type="text"
                                                id="title"
                                                name="title"
                                                placeholder={t('goalTitlePlaceholder')}
                                                className={styles.formInput}
                                                aria-describedby="custom-goal-title-length"
                                                maxLength={CUSTOM_GOAL_TITLE_MAX_LENGTH}
                                                required
                                                onBlur={() => { if (createGoalModalTutorialPhase === 'name' && values.title.trim()) setCreateGoalModalTutorialPhase?.('category'); }}
                                            />
                                        </div>

                                        {createGoalModalTutorialPhase === 'category' && (
                                            <p className={styles.tutorialHint} role="status">{t('tutorialCreateGoalPhaseCategory')}</p>
                                        )}
                                        <div className={styles.categoryPicker} data-tutorial-id="goals-create-category">
                                            <button
                                                type="button"
                                                className={styles.fixedCategory}
                                                aria-expanded={categoryOpen}
                                                aria-controls="custom-goal-category-options"
                                                onClick={() => setCategoryOpen((open) => !open)}
                                            >
                                                <span>{t('goalCategory')}</span>
                                                <strong>{t(categoryOptions.find(([value]) => value === values.category)?.[1] || 'discipline')}</strong>
                                                <ChevronDown className={categoryOpen ? styles.categoryChevronOpen : ''} size={18} aria-hidden="true" />
                                            </button>
                                            {categoryOpen && (
                                                <div className={styles.categoryOptions} id="custom-goal-category-options" role="group" aria-label={t('goalCategory')}>
                                                    {categoryOptions.map(([value, label]) => (
                                                        <button
                                                            key={value}
                                                            type="button"
                                                            className={`${styles.categoryOption} ${values.category === value ? styles.categoryOptionSelected : ''}`}
                                                            aria-pressed={values.category === value}
                                                            onClick={() => {
                                                                setFieldValue('category', value);
                                                                setCategoryOpen(false);
                                                                if (createGoalModalTutorialPhase === 'category') setCreateGoalModalTutorialPhase?.('options');
                                                            }}
                                                        >
                                                            {t(label)}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        <div className={styles.formGroup} data-tutorial-id="goals-create-options">
                                            <div className={styles.formLabel}><span className={styles.labelMain}><Clock3 size={16} />{t('goalTimePerDay')}</span><span className={styles.labelHint}>{t('everyDay')}</span></div>
                                            <div className={styles.choiceGroup} role="group" aria-label={t('goalTimePerDay')}>
                                                <button
                                                    type="button"
                                                    className={`${styles.choiceButton} ${values.durationMinutes === null ? styles.choiceButtonSelected : ''}`}
                                                    aria-pressed={values.durationMinutes === null}
                                                    onClick={() => {
                                                        setFieldValue('durationMinutes', null);
                                                        if (createGoalModalTutorialPhase === 'options') setCreateGoalModalTutorialPhase('period');
                                                    }}
                                                >
                                                    {t('noGoalTime')}
                                                </button>
                                                {durationOptions.map((minutes) => (
                                                    <button
                                                        key={minutes}
                                                        type="button"
                                                        className={`${styles.choiceButton} ${values.durationMinutes === minutes ? styles.choiceButtonSelected : ''}`}
                                                        aria-pressed={values.durationMinutes === minutes}
                                                        onClick={() => {
                                                            setFieldValue('durationMinutes', minutes);
                                                            if (createGoalModalTutorialPhase === 'options') setCreateGoalModalTutorialPhase('period');
                                                        }}
                                                    >
                                                        {formatGoalDurationChoice(minutes, language)}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <div className={styles.formGroup} data-tutorial-id="goals-create-period">
                                            <div className={styles.formLabel}>{t('goalCommitment')}</div>
                                            <div className={styles.choiceGroup} role="group" aria-label={t('goalCommitment')}>
                                                {periodOptions.map((days) => (
                                                    <button
                                                        key={days}
                                                        type="button"
                                                        className={`${styles.choiceButton} ${styles.periodChoiceButton} ${values.selectedOption === days ? styles.choiceButtonSelected : ''}`}
                                                        aria-pressed={values.selectedOption === days}
                                                        onClick={() => {
                                                            setFieldValue('selectedOption', days);
                                                            if (['period', 'category', 'options'].includes(createGoalModalTutorialPhase)) setCreateGoalModalTutorialPhase?.('button');
                                                        }}
                                                    >
                                                        {t(`days${days}`)}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <button
                                            type="submit"
                                            disabled={Boolean(goalLimit) || isSubmitting || !normalizeCustomGoalTitle(values.title) || !values.selectedOption}
                                            className={styles.submitButton}
                                            data-tutorial-id="goals-create-submit"
                                        >
                                            {isSubmitting
                                                ? t('adding')
                                                : `${t('createAndTakeGoal')} ${values.selectedOption ? `${values.selectedOption} ${t('goalTakenDays')}` : ''}`.trim()}
                                        </button>
                                    </fieldset>
                                    {goalLimit && <p className={styles.goalLimitNotice} role="status">{goalLimit}</p>}
                                </Form>
                            )}
                        </Formik>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default ModalWindowNewGoals;
