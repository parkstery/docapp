import React from 'react';
import { Save, Trash2 } from 'lucide-react';
import { BackToListButton } from './BackToListButton';
import { DocDates } from './DocDates';

export type DocMergeHeaderProps = {
  /** 탭 종류 배지 텍스트 (TASK · 기획서 · 보고서 · BARN · 참고 · 메모 · 트러블슈팅) */
  badge: string;
  /** 제목 입력 id (label htmlFor · E2E 용) */
  titleId: string;
  title: string;
  onTitleChange: (value: string) => void;
  titleRef: React.RefObject<HTMLInputElement>;
  titlePlaceholder?: string;
  /** 제목 입력 포커스 링 색 (TASK=violet, 그 외=indigo) */
  focusRingClass?: string;
  createdAt?: number;
  updatedAt?: number;
  isNew?: boolean;
  /** 목록으로 돌아가기 */
  onBack: () => void;
  onSave: () => void;
  saveDisabled?: boolean;
  /** 저장 버튼 색 (TASK=violet, 그 외=indigo) */
  saveTone?: 'indigo' | 'violet';
  onDelete?: () => void;
  /** 제목 옆 보조 필드 (보고서 유형, 트러블슈팅 심각도·상태) */
  extraFields?: React.ReactNode;
  /** 저장 버튼 왼쪽 보조 액션 (기획서·보고서 ".md 보기") */
  extraActions?: React.ReactNode;
  /** 제목 오른쪽 상태 표시 (업로드 진행 등) */
  status?: React.ReactNode;
  /** 제목 제안 확인 줄 */
  suggestion?: React.ReactNode;
};

/**
 * 편집 화면 헤더 1행 통합.
 * 예전 2행(타입 문구 + 날짜 + 버튼 / 제목 입력) 을 카드 상단 1행으로 접어 본문 높이를 확보한다.
 * - 배지 h3 : 탭 종류만 표시 ('TASK 수정' → 'TASK')
 * - 제목 입력 : 테두리 없이 흐름형으로 표시(포커스 시 테두리)
 * - data-fixed-title : E2E 셀렉터 호환을 위해 유지
 */
export const DocMergeHeader: React.FC<DocMergeHeaderProps> = ({
  badge,
  titleId,
  title,
  onTitleChange,
  titleRef,
  titlePlaceholder = '제목을 입력하세요',
  focusRingClass = 'focus:ring-indigo-500/20 focus:border-indigo-500',
  createdAt,
  updatedAt,
  isNew,
  onBack,
  onSave,
  saveDisabled,
  saveTone = 'indigo',
  onDelete,
  extraFields,
  extraActions,
  status,
  suggestion,
}) => (
  <div data-fixed-title className="shrink-0 border-b border-slate-200 px-3 sm:px-4">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
      <BackToListButton onClick={onBack} />
      <h3 className="shrink-0 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-full px-2 py-0.5 whitespace-nowrap">
        {badge}
      </h3>
      <input
        id={titleId}
        ref={titleRef}
        aria-label="제목"
        className={`min-w-[6rem] flex-1 border border-transparent rounded-lg px-2 py-1.5 text-lg font-semibold text-slate-800 placeholder:text-slate-400 hover:bg-slate-50 focus:outline-none focus:bg-white focus:ring-2 ${focusRingClass}`}
        placeholder={titlePlaceholder}
        value={title || ''}
        onChange={(e) => onTitleChange(e.target.value)}
      />
      {extraFields}
      {status}
      {/* 날짜·버튼은 오른쪽으로 밀어 제목 입력칸이 남은 폭을 모두 쓰게 한다. */}
      <div className="ml-auto flex shrink-0 items-center gap-3 flex-wrap">
        <DocDates createdAt={createdAt} updatedAt={updatedAt} isNew={isNew} />
        <div className="flex items-center gap-2 flex-wrap">
          {extraActions}
          <button
            type="button"
            data-edit-save=""
            onClick={onSave}
            disabled={saveDisabled}
            className={`px-4 py-2 text-white rounded-lg text-sm flex items-center gap-1 font-medium transition-colors disabled:opacity-50 ${
              saveTone === 'violet'
                ? 'bg-violet-600 hover:bg-violet-700'
                : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            <Save size={14} /> 저장
          </button>
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm flex items-center gap-1 font-medium transition-colors"
            >
              <Trash2 size={14} /> 삭제
            </button>
          )}
        </div>
      </div>
    </div>
    {suggestion}
  </div>
);
