import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, Loader2 } from 'lucide-react';
import type { DocumentView, DocumentKind } from '../types/documentModel';
import { fetchAllDocumentViews } from '../services/projectDocuments';
import { toMillis } from '../utils/itemRecency';

const KIND_LABEL: Record<DocumentKind, string> = {
  planning: '기획서',
  reports: '보고서',
  prompts: 'BARN',
  memos: '참고',
  freeDocs: 'TASK',
  issues: '트러블슈팅',
  screenshots: '스크린샷',
  notes: '메모',
  mdDocs: 'MD 문서',
};

const RESULTS_ID = 'project-search-results';
const normalizeWhitespace = (text: string) => text.replace(/\s+/g, ' ').trim();

function highlightMatch(text: string, match: RegExpExecArray | null, excerpt = false) {
  if (!match) return excerpt && text.length > 160 ? text.slice(0, 160) + '…' : text;
  const { index, 0: matchedText } = match;
  const start = excerpt ? Math.max(0, index - 40) : 0;
  const matchEnd = index + matchedText.length;
  const end = excerpt ? Math.min(text.length, Math.max(start + 160, matchEnd + 30)) : text.length;
  return <>
    {start > 0 && '…'}{text.slice(start, index)}
    <mark className="rounded bg-amber-100 text-inherit">{matchedText}</mark>
    {text.slice(matchEnd, end)}{end < text.length && '…'}
  </>;
}

interface ProjectSearchModalProps {
  appId: string;
  onClose: () => void;
  onSelectResult: (kind: DocumentKind, docId: string) => void;
}

const ProjectSearchModal: React.FC<ProjectSearchModalProps> = ({ appId, onClose, onSelectResult }) => {
  const [query, setQuery] = useState('');
  const [docs, setDocs] = useState<DocumentView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    inputRef.current?.focus();
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchAllDocumentViews(appId)
      .then((all) => { if (!cancelled) setDocs(all); })
      .catch(() => { if (!cancelled) setError('문서를 불러오지 못했습니다.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [appId]);

  const q = normalizeWhitespace(query);
  const results = useMemo(() => {
    if (q.length < 2) return [];
    const match = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu');
    return docs.flatMap((doc) => {
      const title = normalizeWhitespace(doc.title);
      const body = normalizeWhitespace(doc.bodyText);
      const titleMatch = match.exec(title);
      const bodyMatch = match.exec(body);
      if (!titleMatch && !bodyMatch) return [];
      const rank = !titleMatch ? 3 : titleMatch[0].length === title.length ? 0 : titleMatch.index === 0 ? 1 : 2;
      const recency = Math.max(toMillis(doc.updatedAt), toMillis(doc.createdAt));
      return [{ doc, title, body, titleMatch, bodyMatch, rank, recency }];
    }).sort((a, b) => a.rank - b.rank || b.recency - a.recency);
  }, [docs, q]);

  useEffect(() => {
    document.getElementById(`${RESULTS_ID}-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, results]);

  const selectResult = (doc: DocumentView) => {
    onClose();
    onSelectResult(doc.kind, doc.id);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      if (document.activeElement === inputRef.current) closeRef.current?.focus();
      else inputRef.current?.focus();
      return;
    }
    if (event.target !== inputRef.current || loading || !results.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((index) => (index + step + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      selectResult(results[activeIndex].doc);
    }
  };

  const showResults = !loading && results.length > 0;
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4 bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label="프로젝트 통합 검색"
      onClick={onClose}
      onKeyDown={onKeyDown}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
          <Search className="shrink-0 text-slate-400" size={20} />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-label="제목·본문 검색"
            aria-autocomplete="list"
            aria-controls={RESULTS_ID}
            aria-expanded={showResults}
            aria-activedescendant={showResults ? `${RESULTS_ID}-${activeIndex}` : undefined}
            placeholder="제목·본문 검색 (2글자 이상)"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            className="min-w-0 flex-1 text-sm outline-none placeholder:text-slate-400"
          />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
            aria-label="닫기"
          >
            <X size={20} />
          </button>
        </div>
        <div className="max-h-[min(60vh,420px)] overflow-y-auto text-sm">
          {loading && (
            <div role="status" className="flex items-center justify-center gap-2 py-12 text-slate-500">
              <Loader2 className="animate-spin" size={20} />
              불러오는 중…
            </div>
          )}
          {error && <p role="alert" className="p-4 text-red-600">{error}</p>}
          {!loading && !error && !showResults && (
            <p role="status" className="p-4 text-slate-500">
              {q.length < 2 ? '검색어를 2글자 이상 입력하세요.' : '결과가 없습니다.'}
            </p>
          )}
          <div id={RESULTS_ID} role="listbox" aria-label="검색 결과" hidden={!showResults}>
            {showResults && results.map(({ doc, title, body, titleMatch, bodyMatch }, index) => (
              <div
                id={`${RESULTS_ID}-${index}`}
                key={`${doc.kind}-${doc.id}`}
                role="option"
                aria-selected={index === activeIndex}
                onClick={() => selectResult(doc)}
                className={`cursor-pointer border-b border-slate-50 px-4 py-3 text-left hover:bg-indigo-50 ${index === activeIndex ? 'bg-indigo-50' : ''}`}
              >
                <div className="break-words font-medium text-slate-800">{highlightMatch(title, titleMatch)}</div>
                <div className="mt-0.5 text-xs text-indigo-600">{KIND_LABEL[doc.kind]}</div>
                {body && <div className="mt-1 break-words text-xs text-slate-600">{highlightMatch(body, bodyMatch, true)}</div>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProjectSearchModal;
