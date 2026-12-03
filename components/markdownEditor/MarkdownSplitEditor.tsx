import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Code2, Columns2, FileText, Moon, Search, Sun, WrapText } from 'lucide-react';
import { MarkdownPreview } from '../MarkdownPreview';
import { PlanningContentEditor } from '../PlanningContentEditor';
import type { CodeMirrorMarkdownHandle } from './CodeMirrorMarkdown';

/** 편집기는 처음 열 때만 불러온다. */
const CodeMirrorMarkdown = lazy(() => import('./CodeMirrorMarkdown'));
const WysiwygMarkdown = lazy(() => import('./WysiwygMarkdown'));

/** doc: 문서(WYSIWYG) 편집, edit: 원문(마크다운), split: 원문 + 미리보기 */
type ViewMode = 'doc' | 'edit' | 'split';

interface EditorPrefs {
  mode: ViewMode;
  wrap: boolean;
  dark: boolean;
}

// v2: 문서 편집이 생기면서 기본 보기를 '문서'로 바꿨다(이전 키의 줄바꿈·색상 설정은 이어받는다).
const PREFS_KEY = 'docapp.markdownEditor.prefs.v2';
const OLD_PREFS_KEY = 'docapp.markdownEditor.prefs';
const DEFAULT_PREFS: EditorPrefs = { mode: 'doc', wrap: true, dark: true };

function loadPrefs(): EditorPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY) ?? window.localStorage.getItem(OLD_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<EditorPrefs> & { mode?: string };
    const isCurrent = window.localStorage.getItem(PREFS_KEY) !== null;
    return {
      mode: isCurrent && (p.mode === 'doc' || p.mode === 'edit' || p.mode === 'split') ? p.mode : DEFAULT_PREFS.mode,
      wrap: typeof p.wrap === 'boolean' ? p.wrap : DEFAULT_PREFS.wrap,
      dark: typeof p.dark === 'boolean' ? p.dark : DEFAULT_PREFS.dark,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export interface MarkdownSplitEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onStructuredPaste?: () => void;
  ariaLabel?: string;
  /** 도구줄 오른쪽에 잠시 띄울 안내(예: 붙여넣기 구조화 완료) */
  notice?: string;
}

// 헤더 1행 통합으로 회수한 72px를 본문 편집창 높이에 반영한다.
const PANE_HEIGHT = 'h-[clamp(360px,calc(65vh+72px),880px)]';

const MODES: { id: ViewMode; label: string; title: string; icon: React.ReactNode }[] = [
  { id: 'doc', label: '문서', title: '보이는 그대로 편집 (표 칸을 눌러 바로 수정)', icon: <FileText size={14} /> },
  { id: 'edit', label: '원문', title: '마크다운 원문 편집', icon: <Code2 size={14} /> },
  { id: 'split', label: '분할', title: '원문 편집 + 미리보기', icon: <Columns2 size={14} /> },
];

/** 기획서·보고서 본문: 문서(WYSIWYG) 편집 / 원문(CodeMirror) / 원문 + 미리보기. 저장 형식은 마크다운. */
export const MarkdownSplitEditor: React.FC<MarkdownSplitEditorProps> = ({
  value,
  onChange,
  placeholder,
  onStructuredPaste,
  ariaLabel,
  notice,
}) => {
  const [prefs, setPrefs] = useState<EditorPrefs>(loadPrefs);
  const editorRef = useRef<CodeMirrorMarkdownHandle>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* 저장 불가 환경이면 이번 화면에서만 유지 */
    }
  }, [prefs]);

  const update = (patch: Partial<EditorPrefs>) => setPrefs((p) => ({ ...p, ...patch }));
  const isDoc = prefs.mode === 'doc';
  const showEditor = prefs.mode === 'edit' || prefs.mode === 'split';
  const showPreview = prefs.mode === 'split';

  const toolBtn = 'inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs border transition-colors';
  const toolIdle = 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50';
  const toolOn = 'border-indigo-300 bg-indigo-50 text-indigo-700';

  return (
    <div className="flex flex-col gap-2 min-w-0" data-md-split-editor>
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="본문 편집 도구">
        <div className="inline-flex rounded-md border border-slate-200 bg-white overflow-hidden" role="group" aria-label="보기 방식">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={prefs.mode === m.id}
              title={m.title}
              onClick={() => update({ mode: m.id })}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs border-r last:border-r-0 border-slate-200 ${
                prefs.mode === m.id ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {m.icon}
              {m.label}
            </button>
          ))}
        </div>
        {showEditor && (
        <>
        <button
          type="button"
          aria-pressed={prefs.wrap}
          disabled={!showEditor}
          onClick={() => update({ wrap: !prefs.wrap })}
          className={`${toolBtn} ${prefs.wrap ? toolOn : toolIdle} disabled:opacity-40`}
          title="긴 줄을 화면 폭에서 줄바꿈"
        >
          <WrapText size={14} />
          줄바꿈
        </button>
        <button
          type="button"
          disabled={!showEditor}
          onClick={() => update({ dark: !prefs.dark })}
          className={`${toolBtn} ${toolIdle} disabled:opacity-40`}
          title="편집기 색상 전환"
        >
          {prefs.dark ? <Sun size={14} /> : <Moon size={14} />}
          {prefs.dark ? '밝게' : '어둡게'}
        </button>
        <button
          type="button"
          disabled={!showEditor}
          onClick={() => editorRef.current?.openSearch()}
          className={`${toolBtn} ${toolIdle} disabled:opacity-40`}
          title="찾기·바꾸기 (Ctrl+F)"
        >
          <Search size={14} />
          찾기
        </button>
        </>
        )}
        <div className="ml-auto flex items-center gap-3 text-xs">
          {notice && (
            <span role="status" className="text-green-700 font-medium">
              {notice}
            </span>
          )}
          {showPreview && (
            <span className="text-slate-500">
              미리보기 · Paste Normalizer <span className="text-[10px] text-indigo-600 font-semibold uppercase">v2</span>
            </span>
          )}
        </div>
      </div>

      {isDoc && (
        <div className={`${PANE_HEIGHT} min-w-0 border border-slate-200 rounded-xl bg-white overflow-hidden focus-within:ring-2 ring-indigo-500`}>
          <Suspense fallback={<div className="p-4 text-sm text-slate-400">문서 편집기를 불러오는 중…</div>}>
            <WysiwygMarkdown
              value={value}
              onChange={onChange}
              placeholder={placeholder}
              onStructuredPaste={onStructuredPaste}
              ariaLabel={ariaLabel}
            />
          </Suspense>
        </div>
      )}

      {!isDoc && (
      <div className={`grid gap-4 grid-cols-1 ${prefs.mode === 'split' ? 'xl:grid-cols-2' : ''}`}>
        {showEditor && (
          <div
            className={`${PANE_HEIGHT} min-w-0 border rounded-xl overflow-hidden focus-within:ring-2 ring-indigo-500 ${
              prefs.dark ? 'border-slate-700 bg-[#282c34]' : 'border-slate-200 bg-white'
            }`}
          >
            <Suspense
              fallback={
                <PlanningContentEditor
                  className="w-full h-full p-4 resize-none outline-none font-mono text-sm bg-slate-50"
                  placeholder={placeholder}
                  value={value}
                  onChange={onChange}
                  onStructuredPaste={onStructuredPaste}
                />
              }
            >
              <CodeMirrorMarkdown
                ref={editorRef}
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                onStructuredPaste={onStructuredPaste}
                dark={prefs.dark}
                wrap={prefs.wrap}
                ariaLabel={ariaLabel}
              />
            </Suspense>
          </div>
        )}
        {showPreview && (
          <div className={`${PANE_HEIGHT} flex flex-col min-w-0 border rounded-xl bg-white overflow-hidden`}>
            <div className="flex-1 overflow-auto p-4 min-w-0" aria-label="미리보기">
              <MarkdownPreview mode="planning" content={value} />
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
};
