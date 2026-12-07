import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { SearchResult } from '../../types';
import { searchWorkspace } from '../../services/ipc';
import { SearchIcon, CloseIcon, ChevronRightIcon } from '../common/Icons';
import { useTranslation } from '../../i18n';

export interface SearchNavigateContext {
  column?: number;
  query: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  isRegex: boolean;
}

interface SearchModalProps {
  isOpen: boolean;
  workspacePath?: string;
  onClose: () => void;
  onNavigate: (file: string, line: number, context?: SearchNavigateContext) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  workspacePath,
  onClose,
  onNavigate,
}) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [isRegex, setIsRegex] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [collapsedFiles, setCollapsedFiles] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsContainerRef = useRef<HTMLDivElement>(null);
  const prevWorkspaceRef = useRef<string | undefined>(workspacePath);
  const searchSeqRef = useRef(0);

  // Clear saved search state only when switching workspaces
  useEffect(() => {
    if (prevWorkspaceRef.current !== workspacePath) {
      prevWorkspaceRef.current = workspacePath;
      setQuery('');
      setResults([]);
      setCollapsedFiles(new Set());
    }
  }, [workspacePath]);

  const runSearch = useCallback(
    async (q: string, opts: { caseSensitive: boolean; wholeWord: boolean; isRegex: boolean }, showSpinner: boolean) => {
      const seq = ++searchSeqRef.current;
      if (!q.trim()) {
        setResults([]);
        setIsLoading(false);
        return;
      }

      if (showSpinner) setIsLoading(true);
      try {
        const res = await searchWorkspace(q, opts);
        if (seq !== searchSeqRef.current) return;
        setResults(res || []);
      } catch (err) {
        if (seq !== searchSeqRef.current) return;
        console.error('Search error:', err);
        setResults([]);
      } finally {
        if (seq === searchSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  // Focus and select all existing keyword on open so user can overwrite or reuse immediately
  useEffect(() => {
    if (isOpen) {
      const focusTimer = setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.select();
        }
      }, 30);

      // Silently refresh matches in background in case files were edited since last open
      if (query.trim()) {
        runSearch(query, { caseSensitive, wholeWord, isRegex }, results.length === 0);
      }

      return () => clearTimeout(focusTimer);
    }
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) return;
    if (!query.trim()) {
      searchSeqRef.current++;
      setResults([]);
      setIsLoading(false);
      return;
    }

    const timer = setTimeout(() => {
      runSearch(query, { caseSensitive, wholeWord, isRegex }, true);
    }, 200);

    return () => clearTimeout(timer);
  }, [isOpen, query, caseSensitive, wholeWord, isRegex, runSearch]);

  // Group results by file
  const grouped = useMemo(() => {
    return results.reduce<Record<string, SearchResult[]>>((acc, item) => {
      if (!acc[item.file]) acc[item.file] = [];
      acc[item.file].push(item);
      return acc;
    }, {});
  }, [results]);

  const fileKeys = useMemo(() => Object.keys(grouped), [grouped]);
  const totalFiles = fileKeys.length;
  const allCollapsed =
    totalFiles > 0 && fileKeys.every((f) => collapsedFiles.has(f));

  const toggleFileCollapsed = (file: string) => {
    setCollapsedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(file)) {
        next.delete(file);
      } else {
        next.add(file);
      }
      return next;
    });
  };

  const toggleAllCollapsed = () => {
    if (allCollapsed) {
      setCollapsedFiles(new Set());
    } else {
      setCollapsedFiles(new Set(fileKeys));
    }
  };

  const navigateWithSearchContext = (item: SearchResult) => {
    onNavigate(item.file, item.line, {
      column: item.column,
      query,
      caseSensitive,
      wholeWord,
      isRegex,
    });
    onClose();
  };

  // Helper to highlight pattern occurrences in the target line
  const highlightLine = (text?: string) => {
    if (!text) return '';
    if (!query.trim()) return text;

    try {
      const flags = caseSensitive ? 'g' : 'gi';
      const pattern = isRegex
        ? `(${query})`
        : `(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`;
      const re = new RegExp(pattern, flags);
      const parts = text.split(re);
      if (parts.length <= 1) return text;

      return parts.map((part, i) => {
        const isMatch = isRegex
          ? new RegExp(`^${query}$`, flags).test(part)
          : caseSensitive
          ? part === query
          : part.toLowerCase() === query.toLowerCase();

        if (isMatch) {
          return (
            <mark key={i} className="search-keyword-highlight">
              {part}
            </mark>
          );
        }
        return part;
      });
    } catch {
      return text;
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="search-modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="search-modal-dialog"
        onWheel={(e) => {
          if (
            resultsContainerRef.current &&
            !resultsContainerRef.current.contains(e.target as Node)
          ) {
            resultsContainerRef.current.scrollTop += e.deltaY;
          }
        }}
      >
        {/* Search Input Bar */}
        <div className="search-input-header">
          <SearchIcon size={18} className="search-input-icon" />
          <input
            ref={inputRef}
            className="search-text-input"
            placeholder={t('search.placeholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'PageDown') {
                e.preventDefault();
                resultsContainerRef.current?.scrollBy({ top: 320, behavior: 'smooth' });
              } else if (e.key === 'PageUp') {
                e.preventDefault();
                resultsContainerRef.current?.scrollBy({ top: -320, behavior: 'smooth' });
              } else if (e.key === 'ArrowDown' && (e.altKey || e.ctrlKey)) {
                e.preventDefault();
                resultsContainerRef.current?.scrollBy({ top: 90, behavior: 'smooth' });
              } else if (e.key === 'ArrowUp' && (e.altKey || e.ctrlKey)) {
                e.preventDefault();
                resultsContainerRef.current?.scrollBy({ top: -90, behavior: 'smooth' });
              }
            }}
          />
          <div className="search-options-group">
            <button
              className={`search-option-btn ${caseSensitive ? 'active' : ''}`}
              onClick={() => setCaseSensitive(!caseSensitive)}
              title={t('search.caseSensitive')}
            >
              Aa
            </button>
            <button
              className={`search-option-btn ${wholeWord ? 'active' : ''}`}
              onClick={() => setWholeWord(!wholeWord)}
              title={t('search.wholeWord')}
            >
              \b
            </button>
            <button
              className={`search-option-btn ${isRegex ? 'active' : ''}`}
              onClick={() => setIsRegex(!isRegex)}
              title={t('search.regex')}
            >
              .*
            </button>
          </div>
          <button className="btn btn-icon search-close-btn" onClick={onClose} title={`${t('common.close')} (Esc)`}>
            <CloseIcon size={16} />
          </button>
        </div>

        {/* Results Count Banner */}
        {query.trim() && (
          <div className="search-summary-bar">
            <div>
              {isLoading ? (
                <span className="search-status-text">{t('search.searching')}</span>
              ) : results.length > 0 ? (
                <span className="search-status-success">
                  {t('search.resultsCount', { matches: results.length, files: totalFiles })}
                </span>
              ) : (
                <span className="search-status-empty">
                  {t('search.noResults', { query })}
                </span>
              )}
            </div>
            {!isLoading && totalFiles > 1 && (
              <button
                type="button"
                className="search-collapse-all-btn"
                onClick={toggleAllCollapsed}
                title={allCollapsed ? t('search.expandAll') : t('search.collapseAll')}
              >
                {allCollapsed ? t('search.expandAll') : t('search.collapseAll')}
              </button>
            )}
          </div>
        )}

        {/* Search Results List */}
        <div
          ref={resultsContainerRef}
          tabIndex={0}
          className="search-results-scrollable"
        >
          {!isLoading && !query.trim() && (
            <div className="search-empty-prompt">
              <SearchIcon size={32} style={{ opacity: 0.3, marginBottom: '8px' }} />
              <div>{t('search.emptyPromptTitle')}</div>
              <div style={{ fontSize: '11px', opacity: 0.6, marginTop: '4px' }}>
                {t('search.emptyPromptSubtitle')}
              </div>
            </div>
          )}

          {Object.entries(grouped).map(([file, items]) => {
            const isFileCollapsed = collapsedFiles.has(file);
            return (
              <div key={file} className={`search-file-card ${isFileCollapsed ? 'collapsed' : ''}`}>
                {/* File Title Bar */}
                <div
                  className="search-file-header"
                  onClick={() => {
                    if (items.length > 0) {
                      navigateWithSearchContext(items[0]);
                    }
                  }}
                  title={t('search.openFileTooltip')}
                >
                  <div className="search-file-info">
                    <button
                      type="button"
                      className={`search-file-collapse-btn ${isFileCollapsed ? '' : 'expanded'}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFileCollapsed(file);
                      }}
                      aria-expanded={!isFileCollapsed}
                      title={isFileCollapsed ? t('search.expandFile') : t('search.collapseFile')}
                    >
                      <ChevronRightIcon size={14} />
                    </button>
                    <span className="search-file-icon">📄</span>
                    <span className="search-file-path">{file}</span>
                  </div>
                  <span className="search-file-badge">
                    {t('search.matchCount', { count: items.length })}
                  </span>
                </div>

                {/* Matches within this file */}
                {!isFileCollapsed && (
                  <div className="search-file-matches">
                    {items.map((item, idx) => {
                      const prevItem = idx > 0 ? items[idx - 1] : null;
                      const isGap = prevItem ? item.line > prevItem.line + 2 : false;

                      return (
                        <React.Fragment key={`${file}-${item.line}-${idx}`}>
                          {/* Gap separator if matches are separated */}
                          {(idx > 0 && isGap) && (
                            <div className="search-match-gap">
                              <span>•••••</span>
                            </div>
                          )}

                          {/* 3-line Context Match Snippet */}
                          <div
                            className="search-snippet-block"
                            onClick={() => navigateWithSearchContext(item)}
                            title={t('search.jumpToLineTooltip', { line: item.line, file })}
                          >
                            {/* 1. Context Line Above (dòng p - 1) */}
                            {item.lineBefore !== null && item.lineBefore !== undefined && (
                              <div className="search-snippet-line context-line">
                                <span className="snippet-line-num">L{item.line - 1}</span>
                                <span className="snippet-line-code">{item.lineBefore || ' '}</span>
                              </div>
                            )}

                            {/* 2. Target Match Line (dòng chứa pattern - highlighted) */}
                            <div className="search-snippet-line target-line">
                              <span className="snippet-line-num target-badge">L{item.line}</span>
                              <span className="snippet-line-code target-code">
                                {highlightLine(item.lineContent || item.context)}
                              </span>
                            </div>

                            {/* 3. Context Line Below (dòng p + 1) */}
                            {item.lineAfter !== null && item.lineAfter !== undefined && (
                              <div className="search-snippet-line context-line">
                                <span className="snippet-line-num">L{item.line + 1}</span>
                                <span className="snippet-line-code">{item.lineAfter || ' '}</span>
                              </div>
                            )}
                          </div>
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
