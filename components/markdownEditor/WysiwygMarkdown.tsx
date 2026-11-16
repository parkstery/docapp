import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { DOMParser as PMDOMParser, Slice } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import { Markdown } from 'tiptap-markdown';
import {
  Bold,
  Code,
  Columns3,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Rows3,
  Strikethrough,
  Table as TableIcon,
  Trash2,
} from 'lucide-react';
import 'github-markdown-css/github-markdown.css';
import '../../styles/markdown-docapp.css';
import '../../styles/doc-editor.css';
import {
  MARKDOWN_PREVIEW_CLASS,
  renderMarkdownForDisplay,
  renderPlanningContentForDisplay,
} from '../../services/markdownRender';
import { chatPasteToMarkdown } from '../../utils/structuredPaste';
import { readClipboardHtml } from '../../utils/clipboardHtml';
import { shouldNormalizeChatPaste, shouldPreferChatPasteOverClipboardHtml } from '../../utils/chatPasteParser';

export interface WysiwygMarkdownProps {
  value: string;
  onChange: (markdown: string) => void;
  placeholder?: string;
  onStructuredPaste?: () => void;
  ariaLabel?: string;
}

export interface WysiwygMarkdownHandle {
  focus: () => void;
}

/** 저장된 본문(마크다운 + 예전 :::docapp-chat / :::docapp-html 블록)을 미리보기와 같은 HTML로 바꿔 문서 상태를 만든다. */
function buildDocState(editor: Editor, value: string): EditorState {
  const html = value.trim() ? renderPlanningContentForDisplay(value) : '';
  const dom = new window.DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const doc = PMDOMParser.fromSchema(editor.schema).parse(dom.body);
  return EditorState.create({ doc, plugins: editor.state.plugins });
}

/** Cursor 채팅 평문처럼 표가 글자로 그려진 붙여넣기는 기존 파서로 표를 만든다. 그 외 HTML·마크다운은 편집기 기본 처리. */
function chatPasteHtml(data: DataTransfer | null): string | null {
  if (!data) return null;
  const plain = data.getData('text/plain') ?? '';
  if (!plain.trim()) return null;
  const html = readClipboardHtml(data);
  const lines = plain.split('\n').filter((l) => l.trim()).length;
  const useChat =
    shouldPreferChatPasteOverClipboardHtml(plain, html) || (!html && lines >= 2 && shouldNormalizeChatPaste(plain));
  if (!useChat) return null;
  return renderMarkdownForDisplay(chatPasteToMarkdown(plain).trim());
}

/**
 * 편집기가 내보낸 마크다운 정리(코드 블록 안은 그대로):
 * 공백만 있는 줄(HTML 사이 공백이 만든 빈 문단) 제거, <http://...> 자동 링크 꺾쇠 제거, 3줄 이상 빈 줄 축소.
 */
export function tidyEditorMarkdown(md: string): string {
  const out: string[] = [];
  let fence: string | null = null;
  for (const line of md.split('\n')) {
    const m = line.match(/^\s*(```|~~~)/);
    if (fence) {
      out.push(line);
      if (m && m[1] === fence) fence = null;
      continue;
    }
    if (m) {
      fence = m[1];
      out.push(line);
      continue;
    }
    if (/^[ \t\u00a0]+$/.test(line)) {
      out.push('');
      continue;
    }
    out.push(line.replace(/<(https?:\/\/[^\s<>]+)>/g, '$1'));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

const tb = 'inline-flex items-center justify-center h-7 min-w-7 px-1.5 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent';
const tbOn = 'bg-slate-200 text-slate-900';

const Toolbar: React.FC<{ editor: Editor }> = ({ editor }) => {
  const inTable = editor.isActive('table');
  const btn = (
    label: string,
    icon: React.ReactNode,
    run: () => void,
    opts: { active?: boolean; disabled?: boolean; text?: string } = {}
  ) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={opts.active}
      disabled={opts.disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
      className={`${tb} ${opts.active ? tbOn : ''}`}
    >
      {icon}
      {opts.text && <span className="ml-1 text-xs">{opts.text}</span>}
    </button>
  );
  const sep = <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden />;
  const c = () => editor.chain().focus();
  return (
    <div className="flex flex-wrap items-center gap-0.5 px-2 py-1 border-b border-slate-200 bg-slate-50 shrink-0" role="toolbar" aria-label="문서 서식">
      {btn('제목 2', <Heading2 size={16} />, () => c().toggleHeading({ level: 2 }).run(), { active: editor.isActive('heading', { level: 2 }) })}
      {btn('제목 3', <Heading3 size={16} />, () => c().toggleHeading({ level: 3 }).run(), { active: editor.isActive('heading', { level: 3 }) })}
      {sep}
      {btn('굵게', <Bold size={16} />, () => c().toggleBold().run(), { active: editor.isActive('bold') })}
      {btn('기울임', <Italic size={16} />, () => c().toggleItalic().run(), { active: editor.isActive('italic') })}
      {btn('취소선', <Strikethrough size={16} />, () => c().toggleStrike().run(), { active: editor.isActive('strike') })}
      {btn('코드', <Code size={16} />, () => c().toggleCode().run(), { active: editor.isActive('code') })}
      {sep}
      {btn('글머리 목록', <List size={16} />, () => c().toggleBulletList().run(), { active: editor.isActive('bulletList') })}
      {btn('번호 목록', <ListOrdered size={16} />, () => c().toggleOrderedList().run(), { active: editor.isActive('orderedList') })}
      {sep}
      {btn('표 넣기', <TableIcon size={16} />, () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), { disabled: inTable })}
      {inTable && (
        <>
          {btn('아래에 행 추가', <Rows3 size={16} />, () => c().addRowAfter().run(), { text: '행+' })}
          {btn('오른쪽에 열 추가', <Columns3 size={16} />, () => c().addColumnAfter().run(), { text: '열+' })}
          {btn('행 삭제', <Rows3 size={16} />, () => c().deleteRow().run(), { text: '행−' })}
          {btn('열 삭제', <Columns3 size={16} />, () => c().deleteColumn().run(), { text: '열−' })}
          {btn('표 삭제', <Trash2 size={16} />, () => c().deleteTable().run(), { text: '표' })}
        </>
      )}
    </div>
  );
};

/**
 * 기획서·보고서 본문의 문서(WYSIWYG) 편집기.
 * 미리보기와 같은 모양으로 보여 주고, 고친 내용은 마크다운(표는 GFM, 복잡한 표는 HTML)으로 돌려준다.
 * 열기만 하고 고치지 않으면 onChange를 부르지 않으므로 저장된 원문이 바뀌지 않는다.
 */
const WysiwygMarkdown = forwardRef<WysiwygMarkdownHandle, WysiwygMarkdownProps>(function WysiwygMarkdown(
  { value, onChange, placeholder, onStructuredPaste, ariaLabel },
  ref
) {
  const onChangeRef = useRef(onChange);
  const onPasteRef = useRef(onStructuredPaste);
  onChangeRef.current = onChange;
  onPasteRef.current = onStructuredPaste;
  // 이 편집기가 마지막으로 내보낸 값: 같은 값이 되돌아오면 다시 불러오지 않는다
  const emittedRef = useRef<string | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3, 4, 5, 6] } }),
      Link.configure({ openOnClick: false, autolink: true }),
      Placeholder.configure({ placeholder: placeholder || '' }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Markdown.configure({
        html: true,
        tightLists: true,
        bulletListMarker: '-',
        linkify: true,
        breaks: false,
        transformPastedText: true,
        transformCopiedText: false,
      }),
    ],
    editorProps: {
      attributes: {
        class: `${MARKDOWN_PREVIEW_CLASS} doc-editor-content`,
        'aria-label': ariaLabel || '본문 편집기',
      },
      handlePaste(view, event) {
        // 코드 블록 안에서는 표로 바꾸지 않고 글자 그대로 붙여 넣는다(표가 코드 블록을 쪼개지 않도록).
        if (view.state.selection.$from.parent.type.spec.code) return false;
        const html = chatPasteHtml(event.clipboardData);
        if (!html) return false;
        event.preventDefault();
        const dom = new window.DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
        const parsed = PMDOMParser.fromSchema(view.state.schema).parseSlice(dom.body);
        // 표로 끝나는 붙여넣기는 끝을 닫는다: 커서 뒤에 있던 글이 표의 마지막 칸으로 딸려 들어가지 않게.
        const endsWithTable = parsed.content.lastChild?.type.name === 'table';
        const slice = endsWithTable ? new Slice(parsed.content, parsed.openStart, 0) : parsed;
        view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView().setMeta('paste', true));
        onPasteRef.current?.();
        return true;
      },
    },
    onUpdate({ editor: ed }) {
      const md = tidyEditorMarkdown((ed.storage.markdown as { getMarkdown: () => string }).getMarkdown());
      emittedRef.current = md;
      onChangeRef.current(md);
    },
  });

  // 처음 열 때와, 다른 문서로 바뀌는 등 바깥에서 값이 바뀔 때 다시 불러온다(되돌리기 기록도 초기화).
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (emittedRef.current !== null && value === emittedRef.current) return;
    emittedRef.current = value;
    editor.view.updateState(buildDocState(editor, value));
  }, [editor, value]);

  useImperativeHandle(ref, () => ({ focus: () => editor?.commands.focus() }), [editor]);

  if (!editor) return null;
  return (
    <div className="h-full min-h-0 flex flex-col" data-md-editor="wysiwyg">
      <Toolbar editor={editor} />
      <div
        data-doc-scroll
        className="flex-1 min-h-0 overflow-auto px-5 py-4 cursor-text"
        onClick={(e) => {
          if (e.target === e.currentTarget) editor.commands.focus('end');
        }}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
});

export default WysiwygMarkdown;
