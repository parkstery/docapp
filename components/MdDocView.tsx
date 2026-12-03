import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Code2, Eye, FileCode, Loader2, Plus, Trash2, Upload } from 'lucide-react';
import type { MdDoc } from '../types';
import { storage } from '../services/storage';
import { useUnsavedEditGuard, type GuardSaveResult } from '../hooks/useUnsavedEditGuard';
import { useTabNavigation } from '../hooks/useTabHistory';
import { useDragListReorder } from '../hooks/useDragListReorder';
import { sortTabListItems, withListSortRankForCreate } from '../utils/listRowOrder';
import { markdownListPreview } from '../utils/documentMarkdown';
import { suggestTitleFromBody } from '../utils/titleSuggestion';
import { openDocumentPreviewInBrowser } from '../services/markdownRender';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { TitleSuggestionBar, useTitleSuggestion } from './TitleSuggestionBar';
import { DocMergeHeader } from './DocMergeHeader';
import { MarkdownPreview } from './MarkdownPreview';

const MD_MAX_BYTES = 5 * 1024 * 1024;
const MD_FILE_PATTERN = /\.(md|markdown|mdown|mkd|txt)$/i;

type ViewMode = 'preview' | 'source';

const mdDocEditSnapshot = (f: Partial<MdDoc>) =>
  JSON.stringify({ t: (f.title ?? '').trim(), c: f.content ?? '' });

/** 파일명에서 확장자를 떼어 제목 후보로 쓴다 */
const titleFromFileName = (name: string) => name.replace(/\.[^.]+$/, '').trim();

/** 문서 첫 '# 제목' 줄을 제목 후보로 쓴다 */
const titleFromHeading = (md: string) => md.match(/^\s*#\s+(.+?)\s*#*\s*$/m)?.[1]?.trim() ?? '';

/** MD 문서 탭: .md 파일을 드래그하거나 마크다운을 붙여넣으면 렌더링해 보여준다. */
export const MdDocView: React.FC<{ appId: string }> = ({ appId }) => {
  const [docs, setDocs] = useState<MdDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<MdDoc>>({});
  const [isNewDraft, setIsNewDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessageVisible, setSaveMessageVisible] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<ViewMode>('preview');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    ordered,
    savingOrder: reorderBusy,
    onDragStart,
    onDragEnd,
    onDragOver,
    onDrop,
    dragRowClassName,
  } = useDragListReorder(docs, setDocs, (row) => storage.mdDocs.save(row));

  const loadDocs = useCallback(async () => {
    setLoading(true);
    const list = await storage.mdDocs.list(appId);
    setDocs(sortTabListItems(list));
    setLoading(false);
  }, [appId]);

  useEffect(() => { void loadDocs(); }, [loadDocs]);

  const exitDetail = useCallback(() => {
    setSelectedId(null);
    setEditForm({});
    setIsNewDraft(false);
  }, []);

  const titleSuggest = useTitleSuggestion(selectedId);

  const persistEdit = useCallback(async (): Promise<GuardSaveResult> => {
    if (saving) return false;
    if (!editForm.title || editForm.title.trim() === '') {
      const suggested = titleFromHeading(editForm.content || '') || suggestTitleFromBody(editForm.content);
      if (!suggested) {
        alert('제목을 입력하세요');
        return false;
      }
      setEditForm(prev => ({ ...prev, title: suggested }));
      titleSuggest.show();
      return 'stay';
    }
    if (!editForm.id) return false;
    setSaving(true);
    try {
      const firstSave = isNewDraft;
      const item: MdDoc = {
        id: editForm.id,
        appId,
        title: editForm.title.trim(),
        content: editForm.content ?? '',
        createdAt: firstSave ? Date.now() : (editForm.createdAt ?? Date.now()),
        updatedAt: Date.now(),
      };
      if (editForm.listSortRank != null) item.listSortRank = editForm.listSortRank;
      const toSave = firstSave ? withListSortRankForCreate(sortTabListItems(docs), item) : item;
      await storage.mdDocs.save(toSave);
      await loadDocs();
      setEditForm(toSave);
      setIsNewDraft(false);
      setSaveMessageVisible(true);
      setTimeout(() => setSaveMessageVisible(false), 2000);
      return true;
    } catch (error: any) {
      console.error('[MdDocView] 저장 실패:', error);
      alert(`MD 문서 저장에 실패했습니다.\n\n에러: ${error?.message || '알 수 없는 오류'}`);
      return false;
    } finally {
      setSaving(false);
    }
  }, [editForm, appId, isNewDraft, docs, saving, loadDocs, titleSuggest]);

  const unsaved = useUnsavedEditGuard({
    active: !!(selectedId && editForm.id),
    editKey: selectedId ?? '',
    buildSnapshot: () => mdDocEditSnapshot(editForm),
    exit: exitDetail,
    save: persistEdit,
  });

  const handleSelect = (d: MdDoc) => {
    setIsNewDraft(false);
    setSelectedId(d.id);
    setEditForm({ ...d });
    setMode('preview');
  };

  useTabNavigation({
    tab: 'mdDocs',
    items: docs,
    loading,
    currentId: selectedId,
    isDraft: isNewDraft,
    select: handleSelect,
    requestExitThen: unsaved.requestExitThen,
  });

  const openInlineCreate = () => {
    const id = crypto.randomUUID();
    setSelectedId(id);
    setEditForm({ id, appId, title: '', content: '' });
    setIsNewDraft(true);
    setMode('preview');
  };

  const handleEditSave = async () => {
    if (saving) return;
    const ok = await persistEdit();
    if (ok === true) {
      titleSuggest.hide();
      unsaved.syncBaseline();
    }
  };

  /** 본문을 새 마크다운으로 채운다. 기존 본문이 있으면 덮어쓸지 묻는다. */
  const applyMarkdown = (text: string, fileName?: string) => {
    const md = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    if (!md.trim()) return;
    if ((editForm.content || '').trim() && !confirm('현재 본문을 새 내용으로 바꾸시겠습니까?')) return;
    setEditForm(prev => ({
      ...prev,
      content: md,
      title: prev.title?.trim() ? prev.title : (fileName ? titleFromFileName(fileName) : titleFromHeading(md)) || prev.title,
    }));
    setMode('preview');
  };

  const readMarkdownFile = async (file: File) => {
    if (!MD_FILE_PATTERN.test(file.name) && !file.type.startsWith('text/')) {
      alert('.md 형식의 텍스트 파일만 열 수 있습니다.');
      return;
    }
    if (file.size > MD_MAX_BYTES) {
      alert('파일 크기는 5MB 이하여야 합니다.');
      return;
    }
    try {
      applyMarkdown(await file.text(), file.name);
    } catch (error) {
      console.error('[MdDocView] 파일 읽기 실패:', error);
      alert('파일을 읽지 못했습니다.');
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await readMarkdownFile(file);
      return;
    }
    const text = e.dataTransfer.getData('text/plain');
    if (text) applyMarkdown(text);
  };

  const handlePreviewPaste = (e: React.ClipboardEvent) => {
    const file = e.clipboardData.files?.[0];
    if (file) {
      e.preventDefault();
      void readMarkdownFile(file);
      return;
    }
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;
    e.preventDefault();
    applyMarkdown(text);
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedIds(selectedIds.size === ordered.length ? new Set() : new Set(ordered.map(d => d.id)));
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`선택한 ${selectedIds.size}개의 항목을 삭제하시겠습니까?`)) return;
    for (const id of selectedIds) await storage.mdDocs.delete(id);
    setSelectedIds(new Set());
    await loadDocs();
  };

  const deleteDoc = async (id: string) => {
    if (!confirm('삭제하시겠습니까?')) return;
    await storage.mdDocs.delete(id);
    await loadDocs();
    if (selectedId === id) exitDetail();
  };

  // 상세(편집) 페이지
  if (selectedId && editForm.id) {
    const content = editForm.content || '';
    const hasContent = !!content.trim();
    const modeBtn = (id: ViewMode, label: string, icon: React.ReactNode) => (
      <button
        type="button"
        aria-pressed={mode === id}
        onClick={() => setMode(id)}
        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs border-r last:border-r-0 border-slate-200 ${
          mode === id ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-50'
        }`}
      >
        {icon}
        {label}
      </button>
    );

    return (
      <>
        <UnsavedChangesDialog
          open={unsaved.dialogOpen}
          saving={unsaved.savingDialog}
          onClose={unsaved.closeDialog}
          onDiscard={unsaved.discardAndExit}
          onSave={unsaved.saveAndExit}
        />
        {saveMessageVisible && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-green-600 text-white px-5 py-2.5 rounded-lg shadow-lg text-sm font-medium">
            저장되었습니다
          </div>
        )}
        <div className="h-full flex flex-col min-h-0" data-edit-scope="">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex-1 flex flex-col min-h-0">
            <DocMergeHeader
              badge="MD 문서"
              titleId={`mddoc-title-${editForm.id}`}
              title={editForm.title || ''}
              onTitleChange={(title) => setEditForm({ ...editForm, title })}
              titleRef={titleSuggest.inputRef}
              createdAt={editForm.createdAt}
              updatedAt={editForm.updatedAt}
              isNew={isNewDraft}
              onBack={unsaved.requestExit}
              onSave={handleEditSave}
              saveDisabled={saving}
              onDelete={isNewDraft ? undefined : () => void deleteDoc(editForm.id!)}
              extraActions={
                <button
                  type="button"
                  onClick={() =>
                    openDocumentPreviewInBrowser(content, editForm.title ? `MD 문서 - ${editForm.title}` : 'MD 문서', { format: 'planning' })
                  }
                  className="px-4 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg text-sm transition-colors"
                >
                  .md 보기
                </button>
              }
              suggestion={
                <TitleSuggestionBar
                  open={titleSuggest.open}
                  disabled={saving}
                  onYes={handleEditSave}
                  onNo={() => {
                    setEditForm(prev => ({ ...prev, title: '' }));
                    titleSuggest.reject();
                  }}
                />
              }
            />
            <div className="flex flex-wrap items-center gap-2 px-4 sm:px-8 pt-4" role="toolbar" aria-label="MD 문서 도구">
              <div className="inline-flex rounded-md border border-slate-200 bg-white overflow-hidden" role="group" aria-label="보기 방식">
                {modeBtn('preview', '보기', <Eye size={14} />)}
                {modeBtn('source', '원문', <Code2 size={14} />)}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".md,.markdown,.mdown,.mkd,.txt,text/markdown,text/plain"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void readMarkdownFile(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              >
                <Upload size={14} />
                .md 파일 열기
              </button>
              <span className="ml-auto text-xs text-slate-400">.md 파일을 끌어다 놓거나, 보기 화면을 클릭하고 Ctrl+V 로 붙여넣으세요</span>
            </div>
            <div
              data-body-scroll
              className="min-h-0 flex-1 flex flex-col px-4 sm:px-8 py-4"
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
              }}
              onDrop={(e) => void handleDrop(e)}
            >
              {mode === 'preview' ? (
                <div
                  tabIndex={0}
                  aria-label="MD 문서 보기 (붙여넣기 가능)"
                  onPaste={handlePreviewPaste}
                  className={`relative flex-1 min-h-[360px] overflow-y-auto rounded-xl border-2 outline-none focus:ring-2 ring-indigo-500 transition-colors ${
                    isDragging ? 'border-dashed border-primary bg-indigo-50' : hasContent ? 'border-slate-200 bg-white' : 'border-dashed border-slate-300 bg-slate-50'
                  }`}
                >
                  {hasContent ? (
                    <div className="p-4 sm:p-6">
                      <MarkdownPreview mode="planning" content={content} />
                    </div>
                  ) : (
                    <div className="h-full min-h-[360px] flex flex-col items-center justify-center gap-3 text-slate-400 text-sm text-center px-4">
                      <FileCode size={36} className="text-slate-300" />
                      <p>.md 파일을 여기에 끌어다 놓거나</p>
                      <p>이 영역을 클릭한 뒤 마크다운을 붙여넣으세요 (Ctrl+V)</p>
                    </div>
                  )}
                  {isDragging && hasContent && (
                    <div className="absolute inset-0 flex items-center justify-center bg-indigo-50/80 text-primary text-sm font-medium pointer-events-none">
                      놓으면 본문을 이 파일로 바꿉니다
                    </div>
                  )}
                </div>
              ) : (
                <textarea
                  aria-label="MD 문서 원문"
                  value={content}
                  onChange={(e) => setEditForm(prev => ({ ...prev, content: e.target.value }))}
                  placeholder="마크다운 원문을 입력하거나 붙여넣으세요..."
                  spellCheck={false}
                  className={`flex-1 min-h-[360px] w-full p-4 resize-none rounded-xl border font-mono text-sm outline-none focus:ring-2 ring-indigo-500 ${
                    isDragging ? 'border-dashed border-primary bg-indigo-50' : 'border-slate-200 bg-slate-50'
                  }`}
                />
              )}
            </div>
          </div>
        </div>
      </>
    );
  }

  // 목록 페이지
  const allChecked = ordered.length > 0 && selectedIds.size === ordered.length;
  return (
    <div className="h-full flex flex-col">
      <div className="flex flex-row justify-between items-center gap-2 mb-2">
        <h3 className="font-bold text-base lg:text-lg text-slate-800">MD 문서</h3>
        <div className="flex flex-wrap gap-2">
          <button onClick={openInlineCreate} className="bg-primary hover:bg-indigo-700 text-white px-2.5 py-1.5 rounded-lg text-[13px] flex items-center gap-1 shadow-sm">
            <Plus size={16} /> 작성하기
          </button>
          <button
            onClick={() => void handleDeleteSelected()}
            disabled={selectedIds.size === 0}
            className={`px-2.5 py-1.5 rounded-lg text-[13px] flex items-center gap-1 shadow-sm ${
              selectedIds.size > 0 ? 'bg-red-500 hover:bg-red-600 text-white' : 'bg-slate-300 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Trash2 size={16} /> 삭제 {selectedIds.size > 0 && `(${selectedIds.size})`}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex-1 flex flex-col">
        <div className="overflow-auto flex-1">
          {loading ? (
            <div className="p-4 sm:p-8 text-center text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="animate-spin" size={20} /> 불러오는 중...
            </div>
          ) : (
            <table className="min-w-full divide-y divide-slate-200" style={{ tableLayout: 'fixed', width: '100%' }}>
              <colgroup>
                <col style={{ width: 44 }} />
                <col style={{ width: 56 }} />
                <col style={{ width: '30%' }} />
                <col />
                <col style={{ width: 110 }} />
              </colgroup>
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-3 text-center">
                    <input type="checkbox" checked={allChecked} onChange={handleSelectAll} aria-label="전체 선택" className="rounded border-slate-300 text-primary focus:ring-primary" />
                  </th>
                  <th className="px-2 py-3 text-center text-xs font-semibold text-slate-700 uppercase tracking-wider">No</th>
                  <th className="px-3 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Title</th>
                  <th className="px-3 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Content</th>
                  <th className="px-3 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Date</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {ordered.map((d, index) => (
                  <tr
                    key={d.id}
                    draggable={!reorderBusy}
                    onDragStart={(e) => onDragStart(e, d.id)}
                    onDragEnd={onDragEnd}
                    onDragOver={(e) => onDragOver(e, d.id)}
                    onDrop={(e) => void onDrop(e, d.id)}
                    className={`hover:bg-slate-50 ${dragRowClassName(d.id)} ${!reorderBusy ? 'cursor-grab active:cursor-grabbing' : ''}`}
                  >
                    <td className="px-3 py-3 text-center">
                      <input type="checkbox" checked={selectedIds.has(d.id)} onChange={() => handleToggleSelect(d.id)} aria-label={`${d.title} 선택`} className="rounded border-slate-300 text-primary focus:ring-primary" />
                    </td>
                    <td className="px-2 py-3 text-center text-sm text-slate-500 cursor-pointer" onClick={() => handleSelect(d)}>{index + 1}</td>
                    <td className="px-3 py-3 text-sm font-medium text-slate-900 cursor-pointer" onClick={() => handleSelect(d)}>
                      <div className="truncate" title={d.title}>{d.title}</div>
                    </td>
                    <td className="px-3 py-3 text-sm text-slate-500 cursor-pointer" onClick={() => handleSelect(d)}>
                      <div className="truncate">{markdownListPreview(d.content)}</div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-slate-400 cursor-pointer" onClick={() => handleSelect(d)}>
                      {new Date(d.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
                {ordered.length === 0 && (
                  <tr><td colSpan={5} className="text-center py-12 text-slate-400">등록된 MD 문서가 없습니다. 작성하기를 눌러 시작하세요.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
