'use client';

import { useLayoutEffect, useRef } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import c from './TimeWheel.module.css';

const HOURS = Array.from({ length: 24 }, (_, index) => index);
const MINUTES = Array.from({ length: 60 }, (_, index) => index);
const pad = value => String(value).padStart(2, '0');

function WheelColumn({ label, values, value, disabled, onChange }) {
  const wheel = useRef(null);
  const current = useRef(null);
  const max = values.length - 1;

  useLayoutEffect(() => {
    if (current.current === value) return;
    const list = wheel.current;
    current.current = value;
    list.scrollTop = value * list.firstElementChild.offsetHeight;
  }, [value]);

  function commit(next) {
    if (next === current.current) return;
    current.current = next;
    onChange(next);
  }

  function move(next) {
    if (disabled) return;
    const selected = Math.max(0, Math.min(max, next));
    const list = wheel.current;
    list.scrollTop = selected * list.firstElementChild.offsetHeight;
    commit(selected);
  }

  function onScroll(event) {
    if (disabled) return;
    const list = event.currentTarget;
    const index = Math.round(list.scrollTop / list.firstElementChild.offsetHeight);
    commit(Math.max(0, Math.min(max, index)));
  }

  function onKeyDown(event) {
    const value = current.current;
    const next = {
      ArrowUp: value + 1,
      ArrowDown: value - 1,
      PageUp: value + 5,
      PageDown: value - 5,
      Home: 0,
      End: max,
    }[event.key];
    if (typeof next !== 'number') return;
    event.preventDefault();
    move(next);
  }

  return (
    <div
      ref={wheel}
      className={c.wheel}
      role="spinbutton"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={pad(value)}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      onScroll={onScroll}
      onKeyDown={onKeyDown}
      onClick={event => {
        const row = event.target.closest('[data-time-value]');
        if (row) move(Number(row.dataset.timeValue));
      }}
    >
      {values.map(item => (
        <div key={item} className={c.number} data-time-value={item} data-selected={item === value} aria-hidden="true">
          {pad(item)}
        </div>
      ))}
    </div>
  );
}

export default function TimeWheel({ time, disabled, onChange }) {
  const { t } = useLanguage();
  const [hours, minutes] = time.split(':').map(Number);

  const setPart = (part, next) => onChange(previous => {
    const values = previous.split(':');
    values[part] = pad(next);
    return values.join(':');
  });

  return (
    <fieldset className={c.picker}>
      <legend>{t('reminderTime')}</legend>
      <div className={c.labels} aria-hidden="true">
        <span>{t('reminderHours')}</span>
        <span>{t('reminderMinutes')}</span>
      </div>
      <div className={c.wheels} data-disabled={disabled}>
        <WheelColumn label={t('reminderHours')} values={HOURS} value={hours} disabled={disabled} onChange={value => setPart(0, value)} />
        <span className={c.separator} aria-hidden="true">:</span>
        <WheelColumn label={t('reminderMinutes')} values={MINUTES} value={minutes} disabled={disabled} onChange={value => setPart(1, value)} />
      </div>
    </fieldset>
  );
}
