# 상세페이지 「제목」 1행 인라인화 + 본문 타이틀 제거 작업 계획서

- 문서명: 상세페이지 제목 라벨 인라인화 및 본문 영역 높이 보정
- 작성일: 2026-11-24
- 상태: **코드 반영** — 아래 실제 반영 내용에 구현 결과를 기록
- 대상 앱: `docapp` (React + Vite + Tailwind)

## 실제 반영 내용

- BARN·참고·TASK·메모 상세 화면의 제목 라벨과 입력란을 한 줄로 배치했습니다.
- 참고·TASK의 본문 라벨을 제거했습니다. 메모의 `내용` 라벨과 BARN의 프롬프트·응답 라벨은 유지했습니다.
- 본문 최소 높이는 참고·TASK 476px, 메모 448px로 적용했습니다. BARN의 프롬프트와 응답은 각각 350px로 적용했습니다.

---

## 1. 요구사항 정리 (원문 → 해석)

| # | 요구사항 | 해석 |
|---|---|---|
| R1 | `BARN`, `참고`, `TASK`, `메모` 탭의 상세페이지에서 「제목」 타이틀행과 제목 입력 텍스트박스가 2행으로 분리되어 있다. 이를 1행으로 합치고 「제목」 우측에 입력 텍스트박스를 배치한다. | 4개 탭 상세(편집) 화면의 제목 영역을 `라벨(좌) + 입력(우)` 가로 1행으로 변경 |
| R2 | 상세페이지에 본문이 들어가는 박스 위에 본문 타이틀(예: `본문 (WYSIWYG)`)이 있으면 그 타이틀을 제거한다. | 본문 에디터 박스 바로 위의 라벨(`본문 (WYSIWYG)`, `내용`) 삭제 |
| R3 | 줄어든 행의 높이만큼 본문의 행을 늘린다. | 삭제된 라벨 행의 높이를 본문 에디터 최소 높이에 환산 반영 (전체 카드 높이 유지) |

---

## 2. 현재 상태 분석

### 2.1 탭 ↔ 컴포넌트 매핑 (`components/AppDetail.tsx:47-56`)

| 탭 라벨 | 탭 id | 컴포넌트 | 위치 |
|---|---|---|---|
| BARN | `prompts` | `PromptView` | `components/TabViews.tsx:1621` |
| 참고 | `memos` | `MemoView` | `components/TabViews.tsx:2439` |
| TASK | `free` | `FreeDocView` | `components/FreeDocView.tsx` |
| 메모 | `notes` | `NoteView` | `components/TabViews.tsx:2959` |

> 참고: `기획서(planning)` / `보고서(reports)` 는 **이미** 1행 인라인 패턴이 적용되어 있어 이번 작업 대상이 아닙니다 (R1의 4개 탭만 해당).

### 2.2 현재 제목 마크업 (4곳 모두 동일 패턴)

`TabViews.tsx:1990-1997` (BARN), `TabViews.tsx:2726-2733` (참고), `TabViews.tsx:3139-3146` (메모), `FreeDocView.tsx:653-660` (TASK)

```jsx
<div data-fixed-title className="shrink-0 px-4 sm:px-8 pt-4 sm:pt-5 pb-4 border-b border-slate-200">
  <div>
    <label className="block text-sm font-medium text-slate-700 mb-2">제목</label>   {/* ← 1행 (별도 라인) */}
    <input
      ref={titleSuggest.inputRef}
      className="w-full border rounded-lg p-3 text-lg font-semibold focus:ring-2 ring-indigo-500 outline-none"
      placeholder="제목을 입력하세요"
      value={editForm.title || ''}
      onChange={e => setEditForm({ ...editForm, title: e.target.value })}
    />
  </div>
</div>
```

- 라벨은 `block` + `mb-2` → 라벨 줄(20px) + 여백(8px) = **28px** 가 한 줄을 더 차지
- 입력은 `w-full` → 항상 다음 줄에 전체 폭으로 배치

### 2.3 참고: 이미 완료된 선례 (기획서 `TabViews.tsx:813-825`)

```jsx
<div data-fixed-title className="shrink-0 px-4 sm:px-8 pt-4 sm:pt-5 pb-4 border-b border-slate-200">
  <div>
    <div className="flex items-center gap-3">
      <label htmlFor={`planning-title-${editForm.id}`} className="shrink-0 text-sm font-medium text-slate-700">제목</label>
      <input
        id={`planning-title-${editForm.id}`}
        ref={titleSuggest.inputRef}
        className="min-w-0 flex-1 border rounded-lg px-3 py-2 text-lg font-semibold focus:ring-2 ring-indigo-500 outline-none"
        placeholder="제목을 입력하세요"
        value={editForm.title || ''}
        onChange={e => setEditForm({ ...editForm, title: e.target.value })}
      />
    </div>
    <TitleSuggestionBar ... />
  </div>
</div>
```

→ **본 작업은 이 선례를 BARN / 참고 / TASK / 메모에 동일 적용**한다. (보고서 `TabViews.tsx:1361-1373` 도 같은 패턴 + `유형` 셀렉트 병렬 배치)

### 2.4 현재 본문 타이틀 라벨 위치

| 탭 | 파일:라인 | 라벨 문자열 | 본문 박스 |
|---|---|---|---|
| BARN | `TabViews.tsx:2012` / `TabViews.tsx:2025` | `User Prompt` / `AI Response` | RichHtmlEditor × 2 |
| 참고 | `TabViews.tsx:2748` | `본문 (WYSIWYG)` | RichHtmlEditor × 1 |
| TASK | `FreeDocView.tsx:675` | `본문 (WYSIWYG)` | RichFreeEditor × 1 |
| 메모 | `TabViews.tsx:3161` | `내용` | RichHtmlEditor × 1 |

### 2.5 현재 본문 에디터 최소 높이

| 탭 | 컴포넌트 | 최소 높이 | 위치 |
|---|---|---|---|
| BARN | RichHtmlEditor | `minHeightPx={336}` (2개 모두) | `TabViews.tsx:2021`, `TabViews.tsx:2034` |
| 참고 | RichHtmlEditor | 기본값 `420` (미지정) | `TabViews.tsx:113` 기본값 |
| 메모 | RichHtmlEditor | 기본값 `420` (미지정) | `TabViews.tsx:113` 기본값 |
| TASK | RichFreeEditor | `min-h-[420px]` 하드코딩 | `FreeDocView.tsx:146` / 로딩 Placeholder `FreeDocView.tsx:215` |

### 2.6 왜 "본문 높이 보정"이 필요한가 (R3 근거)

상세 카드는 `flex flex-col` 이고, `data-fixed-title`(shrink-0) + `data-body-scroll`(flex-1 overflow-y-auto) 로 2단 분리되어 있다. 제목 영역이 28px 줄어들면 **본문 스크롤 컨테이너는 자동으로 28px 커지지만**, 본문 에디터는 고정 `min-height` 를 가지므로 빈 여백으로만 남고 **에디터 박스 자체는 커지지 않는다.**

→ 삭제된 라벨 행 높이를 본문 에디터 최소 높이에 그대로 더해, 사용자가 체감하는 "본문 행"이 실제로 그만큼 커지도록 한다.

---

## 3. 목표 화면 (Before / After)

### Before (현재, 참고 탭 예시)

```
┌────────────────────────────────────────────────────────────┐
│  제목                                                       │  ← 라벨 행 (20px + mb 8px)
│ ┌────────────────────────────────────────────────────────┐ │
│ │ 옹시디언 볼트 위치                                       │ │  ← 입력 행 (54px)
│ └────────────────────────────────────────────────────────┘ │
├────────────────────────────────────────────────────────────┤
│  본문 (WYSIWYG)                                             │  ← 본문 타이틀 (28px)
│ ┌────────────────────────────────────────────────────────┐ │
│ │  (본문 에디터, min-height 420px)                         │ │
│ │                                                        │ │
│ └────────────────────────────────────────────────────────┘ │
│  첨부파일                                                   │
└────────────────────────────────────────────────────────────┘
```

### After (목표)

```
┌────────────────────────────────────────────────────────────┐
│ 제목  ┌──────────────────────────────────────────────────┐  │  ← 1행 (라벨 좌, 입력 우)
│       │ 옹시디언 볼트 위치                               │  │
│       └──────────────────────────────────────────────────┘  │
├────────────────────────────────────────────────────────────┤
│ ┌────────────────────────────────────────────────────────┐ │
│ │  (본문 에디터, min-height 476px  ← 420 + 28 + 28)      │ │
│ │                                                        │ │
│ └────────────────────────────────────────────────────────┘ │
│  첨부파일                                                   │
└────────────────────────────────────────────────────────────┘
```

---

## 4. 상세 변경 계획

### W1. 제목 영역 1행 인라인화 (R1)

**변경 위치 (4곳)**

| # | 파일 | 앵커 (변경 전 라인) | 컴포넌트 |
|---|---|---|---|
| 1 | `components/TabViews.tsx` | `data-fixed-title` 블록 ≈ 1990 | BARN `PromptView` |
| 2 | `components/TabViews.tsx` | `data-fixed-title` 블록 ≈ 2726 | 참고 `MemoView` |
| 3 | `components/TabViews.tsx` | `data-fixed-title` 블록 ≈ 3139 | 메모 `NoteView` |
| 4 | `components/FreeDocView.tsx` | `data-fixed-title` 블록 ≈ 653 | TASK `FreeDocView` |

**적용 패턴 (기획서 선례 동일)**

```jsx
<div data-fixed-title className="shrink-0 px-4 sm:px-8 pt-4 sm:pt-5 pb-4 border-b border-slate-200">
  <div>
    <div className="flex items-center gap-3">
      <label htmlFor={`<prefix>-title-${editForm.id}`} className="shrink-0 text-sm font-medium text-slate-700">제목</label>
      <input
        id={`<prefix>-title-${editForm.id}`}
        ref={titleSuggest.inputRef}
        className="min-w-0 flex-1 border rounded-lg p-3 text-lg font-semibold focus:ring-2 ring-indigo-500 outline-none"
        placeholder="제목을 입력하세요"
        value={editForm.title || ''}
        onChange={e => setEditForm({ ...editForm, title: e.target.value })}
      />
    </div>
    <TitleSuggestionBar ... />   {/* 기존 위치 유지 (입력 아래) */}
  </div>
</div>
```

**규칙**
- `id` 프리픽스: `barn` / `memo` / `note` / `task` (모두 unique) — `<label htmlFor>` ↔ `<input id>` 연결 (기획서 선례와 동일, 접근성 확보)
- 입력 `id` 추가로 E2E 셀렉터 `[data-fixed-title] input:not([type="file"])` 는 **그대로 유효** (input 은 여전히 `data-fixed-title` 내부)
- 입력 스타일 `p-3 text-lg font-semibold` **유지** → 입력 자체의 높이(54px)는 변하지 않고, 줄어드는 것은 라벨 행(28px) 뿐 (높이 계산의 전제)
- 라벨은 `shrink-0` + 컨테이너 `items-center` → 세로 가운데 정렬
- 입력은 `min-w-0 flex-1` → 라벨과 함께 남은 폭을 사용, 좁은 화면에서 입력 폭이 0으로 붕괴하지 않음
- `TitleSuggestionBar` 는 입력 아래에 그대로 유지 (제목 자동 제안 흐름 유지)

### W2. 본문 타이틀 라벨 제거 (R2)

| # | 파일:라인 | 삭제 대상 | 처리 |
|---|---|---|---|
| 1 | `components/TabViews.tsx:2748` | `본문 (WYSIWYG)` (참고) | 라벨 요소만 삭제, 본문 에디터는 유지 |
| 2 | `components/FreeDocView.tsx:675` | `본문 (WYSIWYG)` (TASK) | 동일 |
| 3 | `components/TabViews.tsx:3161` | `내용` (메모) | 동일 (본문 박스 위 타이틀) |

**삭제 시 함께 정리**: 라벨을 감싸는 `<div className="space-y-6">` 하위의 불필요한 중첩 `<div>` 래퍼는 간결하게 정리하되, **본문 에디터와 이후 `첨부파일` 블록의 DOM 순서/구조는 변경하지 않는다.**

**제외 (사유 명시)**
- BARN의 `User Prompt` / `AI Response` 라벨 → **유지**. 본문 박스 1개가 아니라 서로 구분되는 2개 필드의 라벨이라 "본문 타이틀"이 아니며, 제거 시 필드 식별이 불가능해진다.
- `태그`, `첨부파일` 라벨 → **유지**. 본문 타이틀 아님.
- 기획서 / 보고서 / 트러블슈팅 / 스크린샷 탭 → **대상 아님** (R1이 지정한 4개 탭).

### W3. 본문 에디터 높이 보정 (R3)

**높이 산출 근거**

| 항목 | 계산 | 값 |
|---|---|---|
| 라벨 행 (text-sm 20px line-height + mb-2 8px) | 20 + 8 | **28px** |
| 제목 영역 감소량 (W1) | 28 | **28px** |
| 본문 타이틀 감소량 (W2) | 28 | **28px** |

**적용**

| 탭 | 에디터 | 변경 전 | 변경 후 | 근거 |
|---|---|---|---|---|
| 참고 | RichHtmlEditor | `420` (기본값) | `minHeightPx={476}` | 420 + 28 + 28 |
| 메모 | RichHtmlEditor | `420` (기본값) | `minHeightPx={476}` | 420 + 28 + 28 |
| TASK | RichFreeEditor | `min-h-[420px]` | `min-h-[476px]` | 420 + 28 + 28 |
| BARN | RichHtmlEditor ×2 | `336` | User Prompt `364`, AI Response `336` | 336 + 28(제목 라벨 감소분), 총량 보존 |

- 참고/메모: `TabViews.tsx` 의 `RichHtmlEditor` 에 `minHeightPx={476}` 명시 (기본값 420 유지, 다른 사용처 영향 없음)
- TASK: `FreeDocView.tsx:146` 의 `min-h-[420px]` → `min-h-[476px]`, **로딩 Placeholder**(`FreeDocView.tsx:215`)도 `min-h-[420px]` → `min-h-[476px]` 로 동기화 (로딩/완성 시 높이 점프 방지)
- BARN: 전체 28px 를 첫 본문 에디터(User Prompt)에 집중 → `minHeightPx={364}`. 두 에디터가 동일 높이로 보이려면 14px씩 분배(350/350)도 가능하며, **기본안은 364/336**(총량 보존 우선)

### W4. 반응형 / 좁은 화면 처리

- 제목 영역: `flex items-center gap-3` + `label shrink-0` + `input min-w-0 flex-1` → 390px 모바일에서도 제목 라벨은 고정폭, 입력은 잔여폭 유지
- `sm:` 프리픽스 없이 즉시 1행 적용 (기획서 선례와 동일) — 모바일에서 라벨이 왼쪽에 붙고 입력이 오른쪽에 붙는 1행 유지
- BARN `유형` 셀렉트가 있는 보고서와 달리 BARN/참고/메모/TASK에는 우측 메타 필드가 없으므로 `flex-col md:flex-row` 래핑은 불필요

### W5. 검증

1. `npm.cmd run typecheck` (`tsc --noEmit`) — 신규 오류 0건 확인 (기존 오류는 baseline 유지)
2. `npm.cmd run build` — 빌드 성공 확인
3. `node --check scripts/new-document-flow.browser.js` 및 `.playwright-mcp/*.browser.js` — 문법 유지 (수정 대상 아님)
4. E2E 호환성: `[data-fixed-title] input:not([type="file"])` 셀렉터가 4개 탭 모두에서 계속 hit 하는지 확인
5. 수동 확인 (데스크톱 1280 / 모바일 390):
   - 4개 탭 상세에서 제목 라벨과 입력박스가 같은 줄에 있는지
   - 제목 라벨 클릭 시 입력에 포커스 이동하는지 (`htmlFor`/`id` 연결)
   - 본문 타이틀 라벨이 사라졌는지
   - 본문 에디터 높이가 기존 대비 56px(참고/메모/TASK) / 28px(BARN) 증가했는지
   - 제목 자동 제안 바(`TitleSuggestionBar`)가 입력 아래 정상 표시되는지
   - 저장/불저장 가드, 이미지 붙여넣기, 첨부파일 업로드가 기존대로 동작하는지

---

## 5. 변경 파일 요약 (예상)

| 파일 | 변경 내용 |
|---|---|
| `components/TabViews.tsx` | BARN·참고·메모 제목 1행 인라인화 / 참고·메모 본문 타이틀 제거 / 참고·메모 본문 높이 476 / BARN User Prompt 364 |
| `components/FreeDocView.tsx` | TASK 제목 1행 인라인화 / `본문 (WYSIWYG)` 제거 / 에디터·로딩 Placeholder 높이 476 |
| `docs/20261124-DETAIL_TITLE_LABEL_INLINE_PLAN.md` | 본 계획서 (구현 후 완료 보고서로 갱신 예정) |

**변경 없음**: `components/AppDetail.tsx`, `components/TitleSuggestionBar.tsx`, `components/markdownEditor/*`, `services/*`, `utils/*`, `types/*`, 스키마·라우트·의존성·인증.

---

## 6. 리스크 및 대응

| 리스크 | 영향 | 대응 |
|---|---|---|
| 본문 타이틀 제거 후 필드 의미 전달 저하 | 참고/메모/TASK의 "이 박스가 본문임" 안내가 사라짐 | Placeholder(에디터 기본 문구)로 흡수. BARN은 라벨 유지로 구분 가능 |
| 제목 라벨 폭 축소로 제목 글자가 잘려 보임 | 제목 1줄 표시 | 입력 `flex-1` + `min-w-0` 로 폭 확보 (기존 기획서 선례와 동일 동작) |
| 고정 높이 하드코딩 증가 | 콘텐츠가 많은 경우 스크롤 발생(기존과 동일) | 스크롤 컨테이너 `data-body-scroll` 유지 |
| `min-h-[420px]` 하드코딩 위치 누락 | 로딩↔완성 시 높이 점프 | W3에서 로딩 Placeholder 동시 수정 명시 |
| 메모의 `내용` 라벨 제거 범위 판단 | 사용자가 원치 않을 가능성 | **확인 필요 사항 #1** (아래) |

---

## 7. 확인 필요 사항 (승인 시 함께 결정)

1. **메모 탭의 `내용` 라벨** — R2의 "본문 타이틀"에 해당하는 것으로 보고 제거 대상으로 포함했습니다. `본문 (WYSIWYG)` 문자열만 지시하셨으므로, `내용`은 **유지**를 원하시면 1줄로 되돌립니다.
2. **BARN 본문 높이 배분** — 28px를 `User Prompt` 에만 +28(364/336) 하는 기본안과, 두 에디터에 +14씩(350/350) 하는 균등안 중 선택.
3. **BARN `새 BARN` 추가 모달**(`TabViews.tsx:2315` 의 제목 라벨) — 상세페이지가 아닌 모달이므로 이번 범위에서 제외했습니다. 함께 1행화하려면 옵션으로 추가 가능합니다.

---

## 8. 작업 순서 (승인 후)

1. W1 — 4개 탭 제목 영역 1행 인라인화
2. W2 — 본문 타이틀 라벨 3곳 제거
3. W3 — 본문 에디터 높이 보정 (참고/메모/TASK 476, BARN 364)
4. W4 — 반응형 확인
5. W5 — typecheck / build / E2E 셀렉터 확인 / 수동 확인
6. 완료 보고서 작성 (`docs/20261124-DETAIL_TITLE_LABEL_INLINE_REPORT.md`)

---

## 9. 완료 기준 (Definition of Done)

- [ ] BARN / 참고 / TASK / 메모 상세페이지의 제목 라벨과 입력박스가 1행에 위치
- [ ] 4개 탭 모두 제목 라벨 클릭 → 입력 포커스 이동 동작
- [ ] 참고 / TASK / 메모 본문 박스 위 타이틀 제거 완료
- [ ] 삭제된 행 높이만큼 본문 에디터 최소 높이 증가 (참고/메모/TASK +56, BARN +28)
- [ ] `tsc --noEmit` 신규 오류 0건 / `npm run build` 성공
- [ ] 기존 E2E 스크립트 셀렉터(`[data-fixed-title] input`) 동작 유지
- [ ] 제목 자동 제안·저장 가드·이미지/첨부 업로드 회귀 없음
