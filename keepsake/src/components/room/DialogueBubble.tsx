import {useEffect, useState} from 'react';

/*
 * Bottom-of-scene dialogue, laid out like messenger.abeto.co:
 * name plate overlapping the top-left and a thick-bordered paper box, with
 * labelled Skip and Next buttons along the bottom. Materials are
 * Keepsake (cream paper, ink outline, offset block shadow) rather than
 * Messenger's cool cel-shade, so it sits in the room instead of on top of it.
 */
export function DialogueBubble({
  speaker,
  text,
  step,
  total,
  onNext,
  onSkip,
  last = false,
  nextLabel = 'Next',
}: {
  speaker: string;
  text: string;
  step: number;
  total: number;
  onNext: () => void;
  onSkip?: () => void;
  last?: boolean;
  nextLabel?: string;
}) {
  const [shown, setShown] = useState('');

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setShown(text);
      return;
    }
    let i = 0;
    const id = window.setInterval(() => {
      i = Math.min(text.length, i + 3);
      setShown(text.slice(0, i));
      if (i >= text.length) window.clearInterval(id);
    }, 18);
    return () => window.clearInterval(id);
  }, [text]);

  const complete = shown.length >= text.length;

  return (
    <div
      className="ks-say"
      role="dialog"
      aria-modal="true"
      data-tour-bubble=""
      aria-label={`${speaker} says`}
      data-complete={complete ? 'true' : 'false'}
    >
      <div className="ks-say-name">{speaker}</div>
      <div className="ks-say-box">
        <p className="sr-only">{text}</p>
        <p className="ks-say-text" aria-hidden="true">
          {shown}
          {!complete && <span className="ks-say-caret" />}
          {/* The rest is laid out unseen, so the box keeps one size while the words arrive. */}
          <span className="invisible">{text.slice(shown.length)}</span>
        </p>
        <div className="ks-say-actions">
          <span className="ks-say-count">
            {step + 1} / {total}
          </span>
          {onSkip && !last && (
            <button type="button" className="ks-say-skip" onClick={onSkip}>
              Skip
            </button>
          )}
          {/* Always moves on: the first press no longer just finishes the typing. */}
          <button type="button" className="ks-say-next" onClick={onNext}>
            {nextLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
