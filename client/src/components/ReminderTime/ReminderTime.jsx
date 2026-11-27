'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Bell, Clock, Globe, Moon, Sun, Sunrise, X } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useDispatch, useSelector } from 'react-redux';
import { getReminderSettings, saveReminderSettings } from '@/lib/api/reminders';
import { REMINDER_WINDOWS, normalizeReminderSettings } from '@/lib/reminderSettings.mjs';
import TimeWheel from './TimeWheel';
import c from './ReminderTime.module.css';

const PERIODS = [
  { id: 'morning', label: 'reminderMorning', Icon: Sunrise },
  { id: 'day', label: 'reminderDay', Icon: Sun },
  { id: 'evening', label: 'reminderEvening', Icon: Moon },
];

function deviceTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
}

function localTimeZoneName(timeZone, language) {
  if (!timeZone || timeZone === 'UTC') return timeZone;
  try {
    return new Intl.DateTimeFormat(language, { timeZone, timeZoneName: 'longGeneric' })
      .formatToParts().find(part => part.type === 'timeZoneName')?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

function initialFields(settings) {
  return {
    choice: settings?.mode === 'window' ? settings.period : 'exact',
    time: settings?.time ?? '20:00',
    timeZone: settings?.timeZone ?? deviceTimeZone(),
  };
}

function overviewTime(settings) {
  if (settings.mode === 'exact') return settings.time;
  const { start, end } = REMINDER_WINDOWS[settings.period];
  return `${start}–${end}`;
}

export default function ReminderTime({ onSaved, onClose, onDefer, loadSaved = false }) {
  const { t, language } = useLanguage();
  const dispatch = useDispatch();
  const userId = useSelector(state => state.profile.profile?.id);
  const titleId = useId();
  const zoneListId = useId();
  const dialogRef = useRef(null);
  const headingRef = useRef(null);
  const isSaving = useRef(false);
  const [fields, setFields] = useState(() => initialFields(null));
  const [savedSettings, setSavedSettings] = useState(null);
  const [editing, setEditing] = useState(false);
  const [editingZone, setEditingZone] = useState(false);
  const [loading, setLoading] = useState(loadSaved);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errorKey, setErrorKey] = useState(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (!loadSaved) return;
    const controller = new AbortController();
    getReminderSettings(controller.signal).then(settings => {
      if (controller.signal.aborted) return;
      setSavedSettings(settings);
      setFields(initialFields(settings));
    }).catch(error => {
      if (controller.signal.aborted) return;
      setLoadError(true);
      setErrorKey(error.response?.status === 401 ? 'reminderSessionError' : 'reminderLoadError');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [loadSaved, retry]);

  const updateField = (name, value) => {
    setFields(previous => ({ ...previous, [name]: value }));
    setErrorKey(null);
  };

  const updateTime = getTime => {
    setFields(previous => ({ ...previous, time: getTime(previous.time) }));
    setErrorKey(null);
  };

  async function save(input) {
    if (isSaving.current || loading || loadError) return;
    const settings = normalizeReminderSettings(input);
    if (!settings) {
      if (input.mode === 'exact' && !input.time) {
        setErrorKey('reminderInvalidTime');
      } else {
        setEditingZone(true);
        setErrorKey('reminderInvalidZone');
      }
      return;
    }

    isSaving.current = true;
    setSaving(true);
    setErrorKey(null);
    try {
      const saved = await saveReminderSettings(settings);
      if (userId && saved.timeZone) dispatch({ type: 'profile/SET_TIME_ZONE', userId, timeZone: saved.timeZone });
      if (loadSaved) {
        setSavedSettings(saved.settings);
        setEditing(false);
        setEditingZone(false);
      }
      onSaved?.(saved);
    } catch (error) {
      setErrorKey(error.response?.status === 401 ? 'reminderSessionError' : 'reminderSaveError');
    } finally {
      isSaving.current = false;
      setSaving(false);
    }
  }

  function saveSchedule(event) {
    event.preventDefault();
    const { choice, time, timeZone } = fields;
    if (showOverview) return;
    void save(choice === 'exact'
      ? { mode: 'exact', time, timeZone }
      : { mode: 'window', period: choice, timeZone });
  }

  function turnOff() {
    void save({ mode: 'off' });
  }

  function editSettings() {
    setFields(initialFields(savedSettings));
    setEditing(true);
    setErrorKey(null);
  }

  function cancelEditing() {
    setEditing(false);
    setEditingZone(false);
    setErrorKey(null);
  }

  function dismiss(event) {
    event.preventDefault();
    if (!isSaving.current) onClose?.();
  }

  const { choice, time, timeZone } = fields;
  const blocked = loading || loadError || saving;
  const timeZoneLabel = localTimeZoneName(timeZone, language);
  const showOverview = loadSaved && !loading && !loadError && savedSettings !== null && !editing;
  const overviewOff = showOverview && savedSettings.mode === 'off';
  const titleKey = showOverview
    ? (overviewOff ? 'reminderOffStatus' : 'reminderOverviewTitle')
    : 'reminderTitle';
  const zoneOptions = editingZone
    ? [...new Set([timeZone, deviceTimeZone(), 'UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])])].filter(Boolean)
    : [];

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [showOverview, editing, loading]);

  return (
    <dialog ref={dialogRef} className={c.dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} onCancel={dismiss}>
      <form onSubmit={saveSchedule} className={c.form}>
        <header className={c.heading}>
          <span className={c.icon}><Bell size={18} aria-hidden="true" /></span>
          {onClose && <button type="button" className={c.close} disabled={saving} onClick={onClose} aria-label={t('close')}><X size={19} /></button>}
          <h2 id={titleId} ref={headingRef} tabIndex={-1}>{t(titleKey)}</h2>
          {(!showOverview || overviewOff) && <p>{t(overviewOff ? 'reminderOffIntro' : 'reminderIntro')}</p>}
        </header>
        {loading && <p role="status" className={c.status}>{t('reminderLoading')}</p>}
        {showOverview && !overviewOff && <>
          <div className={c.schedule}>
            <Clock size={20} aria-hidden="true" />
            <div>
              <p className={c.scheduleTime}>{overviewTime(savedSettings)}</p>
              <p className={c.status}>{t(savedSettings.mode === 'exact' ? 'reminderExactSummary' : 'reminderWindowSummary')}</p>
            </div>
          </div>
          <p className={c.overviewZone}>
            <Globe size={15} aria-hidden="true" />
            <span>{t('reminderZone')} · {localTimeZoneName(savedSettings.timeZone, language)}</span>
          </p>
        </>}
        {!showOverview && !loading && !loadError && <>
          <div className={c.choices} role="group" aria-label={t('reminderTitle')}>
            {PERIODS.map(({ id, label, Icon }) => (
              <button type="button" className={c.choice} key={id} aria-pressed={choice === id} disabled={blocked} onClick={() => updateField('choice', id)}>
                <Icon size={17} aria-hidden="true" />
                <span>{t(label)}</span>
                <small>{REMINDER_WINDOWS[id].start}–{REMINDER_WINDOWS[id].end}</small>
              </button>
            ))}
          </div>
          <button className={c.exact} type="button" aria-pressed={choice === 'exact'} disabled={blocked} onClick={() => updateField('choice', 'exact')}>
            <Clock size={17} aria-hidden="true" />
            {t('reminderExact')}
          </button>
          {choice === 'exact' && <TimeWheel time={time} disabled={blocked} onChange={updateTime} />}
          <div className={c.zone}>
            <Globe size={15} aria-hidden="true" />
            <span>{t('reminderZone')}{timeZoneLabel && ` · ${timeZoneLabel}`}</span>
            <button type="button" className={c.quiet} aria-expanded={editingZone} disabled={blocked} onClick={() => setEditingZone(value => !value)}>{t('reminderChangeZone')}</button>
          </div>
          {editingZone && <label className={c.field}>
            <span>{t('reminderZone')}</span>
            <input type="text" list={zoneListId} value={timeZone} disabled={blocked} onChange={event => updateField('timeZone', event.target.value)} placeholder="Europe/Moscow" autoComplete="off" spellCheck="false" maxLength={100} />
            <datalist id={zoneListId}>{zoneOptions.map(zone => <option key={zone} value={zone} />)}</datalist>
          </label>}
        </>}
        {errorKey && <p className={c.error} role="alert">{t(errorKey)}</p>}
        {loadError && <button type="button" className={c.primary} onClick={() => {
          setLoadError(false); setErrorKey(null); setLoading(true); setRetry(value => value + 1);
        }}>{t('retry')}</button>}
        {showOverview && <div className={c.actions}>
          <button type="button" className={c.primary} disabled={saving} onClick={editSettings}>
            {t(overviewOff ? 'reminderSetUp' : 'reminderChangeTime')}
          </button>
          {!overviewOff && <button type="button" className={c.quiet} disabled={saving} onClick={turnOff}>
            {t(saving ? 'reminderSaving' : 'reminderRemove')}
          </button>}
        </div>}
        {!showOverview && !loading && !loadError && <div className={c.actions}>
          <button type="submit" className={c.primary} disabled={blocked}>{t(saving ? 'reminderSaving' : 'reminderSave')}</button>
          {editing
            ? <button type="button" className={c.quiet} disabled={blocked} onClick={cancelEditing}>{t('cancel')}</button>
            : <button type="button" className={c.quiet} disabled={blocked} onClick={turnOff}>{t('reminderOff')}</button>}
        </div>}
        {errorKey && onDefer && <button type="button" className={c.quiet} disabled={saving} onClick={onDefer}>{t('later')}</button>}
      </form>
    </dialog>
  );
}
