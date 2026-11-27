'use client';

import { useEffect, useRef, useState } from 'react';

const TITLE_FONT_MAX = 17;
const TITLE_FONT_MIN = 11;

export default function GoalTitle({ title, className, hasMeta }) {
    const titleRef = useRef(null);
    const [fontSize, setFontSize] = useState(TITLE_FONT_MAX);

    useEffect(() => {
        const element = titleRef.current;
        if (!element) return;

        const fitTitle = () => {
            const width = element.clientWidth;
            const card = element.closest('[data-goal-card]');
            const textColumn = element.parentElement;
            if (!width || !card || !textColumn) return;

            const computed = window.getComputedStyle(element);
            const cardStyle = window.getComputedStyle(card);
            const textStyle = window.getComputedStyle(textColumn);
            const metadata = Array.from(textColumn.querySelectorAll('[data-goal-meta]'));
            const metadataHeight = metadata.reduce((height, item) => height + item.getBoundingClientRect().height, 0);
            const rowGap = parseFloat(textStyle.rowGap) || 0;
            const verticalPadding = (parseFloat(cardStyle.paddingTop) || 0) + (parseFloat(cardStyle.paddingBottom) || 0);
            const availableTextHeight = Math.max(0, card.clientHeight - verticalPadding - metadataHeight - rowGap * metadata.length);
            const baseLineHeight = parseFloat(computed.lineHeight);
            const lineHeightRatio = Number.isFinite(baseLineHeight) && parseFloat(computed.fontSize)
                ? baseLineHeight / parseFloat(computed.fontSize)
                : 1.1;

            const measuringElement = document.createElement('div');
            Object.assign(measuringElement.style, {
                position: 'fixed',
                left: '-10000px',
                top: '0',
                width: `${width}px`,
                height: 'auto',
                display: 'block',
                visibility: 'hidden',
                padding: '0',
                margin: '0',
                border: '0',
                fontFamily: computed.fontFamily,
                fontWeight: computed.fontWeight,
                fontSize: `${TITLE_FONT_MAX}px`,
                lineHeight: `${TITLE_FONT_MAX * lineHeightRatio}px`,
                letterSpacing: computed.letterSpacing,
                whiteSpace: 'normal',
                overflowWrap: computed.overflowWrap,
                wordBreak: computed.wordBreak,
            });
            measuringElement.textContent = title;
            document.body.appendChild(measuringElement);

            let nextSize = TITLE_FONT_MAX;
            while (nextSize > TITLE_FONT_MIN) {
                const maxTitleHeight = Math.min(availableTextHeight, 2 * nextSize * lineHeightRatio);
                if (measuringElement.scrollHeight <= maxTitleHeight + 1) break;
                nextSize = Math.max(TITLE_FONT_MIN, nextSize - 0.5);
                measuringElement.style.fontSize = `${nextSize}px`;
                measuringElement.style.lineHeight = `${nextSize * lineHeightRatio}px`;
            }

            measuringElement.remove();
            setFontSize(current => current === nextSize ? current : nextSize);
        };

        fitTitle();
        const observer = new ResizeObserver(fitTitle);
        observer.observe(element);
        if (element.parentElement) observer.observe(element.parentElement);
        window.addEventListener('resize', fitTitle);

        return () => {
            observer.disconnect();
            window.removeEventListener('resize', fitTitle);
        };
    }, [title, hasMeta]);

    return <div ref={titleRef} className={className} title={title} style={{ fontSize: `${fontSize}px` }}>{title}</div>;
}
