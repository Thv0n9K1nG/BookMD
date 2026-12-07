import React, { useEffect, useRef } from 'react';
import { InFileSearchMatchInfo, InFileSearchState } from '../../types';
import { CloseIcon, ChevronRightIcon } from '../common/Icons';
import { useTranslation } from '../../i18n';

interface FindReplaceBarProps {
  state: InFileSearchState;
  matchInfo: InFileSearchMatchInfo;
  canReplace: boolean;
  onUpdate: (patch: Partial<InFileSearchState>) => void;
  onFindNext: () => void;
  onFindPrev: () => void;
  onReplaceNext: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({
  state,
  matchInfo,
  canReplace,
  onUpdate,
  onFindNext,
  onFindPrev,
  onReplaceNext,
  onReplaceAll,
  onClose,
}) => {
  const { t } = useTranslation();
  const findInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const prevOpenKeyRef = useRef<string>('');

  // Auto-focus and select all text on open or Workspace Search handoff
  useEffect(() => {
    if (!state.isOpen) {
      prevOpenKeyRef.current = '';
      return;
    }

    const openKey = `${state.isOpen}::${state.requestKey}`;
    if (prevOpenKeyRef.current !== openKey) {
      prevOpenKeyRef.current = openKey;
      const timer = setTimeout(() => {
        if (findInputRef.current) {
          findInputRef.current.focus();
          findInputRef.current.select();
        }
      }, 25);
      return () => clearTimeout(timer);
    }
  }, [state.isOpen, state.requestKey]);

  if (!state.isOpen) return null;

  const hasQuery = state.query.length > 0;
  const hasMatches = matchInfo.total > 0;
  const countText = !hasQuery
    ? t('findReplace.emptyCount')
    : matchInfo.invalidRegex
    ? t('findReplace.invalidRegex')
    : hasMatches
    ? `${matchInfo.currentIndex >= 0 ? matchInfo.currentIndex + 1 : 0} / ${matchInfo.total}`
    : t('findReplace.noResults');

  const countClassName = `find-replace-count${
    matchInfo.invalidRegex
      ? ' is-error'
      : hasQuery && !hasMatches
      ? ' is-empty'
      : ''
  }`;

  return (
    <div
      className="find-replace-bar"
      role="dialog"
      aria-label={t('findReplace.ariaLabel')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
    >
      {/* Find Row */}
      <div className="find-replace-row">
        {canReplace && (
          <button
            type="button"
            className={`find-replace-toggle-btn ${state.showReplace ? 'expanded' : ''}`}
            onClick={() => onUpdate({ showReplace: !state.showReplace })}
            title={t('findReplace.toggleReplace')}
            aria-expanded={state.showReplace}
          >
            <ChevronRightIcon size={13} />
          </button>
        )}

        <div className="find-replace-input-wrap">
          <input
            ref={findInputRef}
            type="text"
            className="find-replace-input"
            placeholder={t('findReplace.findPlaceholder')}
            value={state.query}
            onChange={(e) =>
              onUpdate({
                query: e.target.value,
                fromWorkspaceHandoff: false,
                anchorLine: undefined,
                anchorColumn: undefined,
              })
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (e.shiftKey) {
                  onFindPrev();
                } else {
                  onFindNext();
                }
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                onFindNext();
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                onFindPrev();
              }
            }}
          />
          <div className="find-replace-flags">
            <button
              type="button"
              className={`search-option-btn ${state.caseSensitive ? 'active' : ''}`}
              onClick={() =>
                onUpdate({
                  caseSensitive: !state.caseSensitive,
                  fromWorkspaceHandoff: false,
                })
              }
              title={t('search.caseSensitive')}
            >
              Aa
            </button>
            <button
              type="button"
              className={`search-option-btn ${state.wholeWord ? 'active' : ''}`}
              onClick={() =>
                onUpdate({
                  wholeWord: !state.wholeWord,
                  fromWorkspaceHandoff: false,
                })
              }
              title={t('search.wholeWord')}
            >
              \b
            </button>
            <button
              type="button"
              className={`search-option-btn ${state.isRegex ? 'active' : ''}`}
              onClick={() =>
                onUpdate({
                  isRegex: !state.isRegex,
                  fromWorkspaceHandoff: false,
                })
              }
              title={t('search.regex')}
            >
              .*
            </button>
          </div>
        </div>

        <span className={countClassName}>{countText}</span>

        <div className="find-replace-nav">
          <button
            type="button"
            className="find-replace-icon-btn"
            onClick={onFindPrev}
            disabled={!hasMatches}
            title={t('findReplace.previousMatch')}
            aria-label={t('findReplace.previousMatch')}
          >
            ▲
          </button>
          <button
            type="button"
            className="find-replace-icon-btn"
            onClick={onFindNext}
            disabled={!hasMatches}
            title={t('findReplace.nextMatch')}
            aria-label={t('findReplace.nextMatch')}
          >
            ▼
          </button>
          <button
            type="button"
            className="find-replace-icon-btn"
            onClick={onClose}
            title={`${t('common.close')} (Esc)`}
            aria-label={t('common.close')}
          >
            <CloseIcon size={13} />
          </button>
        </div>
      </div>

      {/* Replace Row */}
      {canReplace && state.showReplace && (
        <div className="find-replace-row replace-row">
          <span className="find-replace-row-spacer" />
          <div className="find-replace-input-wrap">
            <input
              ref={replaceInputRef}
              type="text"
              className="find-replace-input"
              placeholder={t('findReplace.replacePlaceholder')}
              value={state.replaceText}
              onChange={(e) => onUpdate({ replaceText: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (e.altKey) {
                    onReplaceAll();
                  } else {
                    onReplaceNext();
                  }
                } else if (e.key === 'ArrowUp' && e.altKey) {
                  e.preventDefault();
                  findInputRef.current?.focus();
                }
              }}
            />
          </div>

          <div className="find-replace-replace-actions">
            <button
              type="button"
              className="find-replace-action-btn"
              onClick={onReplaceNext}
              disabled={!hasMatches}
              title={t('findReplace.replaceOne')}
            >
              {t('findReplace.replaceBtn')}
            </button>
            <button
              type="button"
              className="find-replace-action-btn"
              onClick={onReplaceAll}
              disabled={!hasMatches}
              title={t('findReplace.replaceAll')}
            >
              {t('findReplace.replaceAllBtn')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
