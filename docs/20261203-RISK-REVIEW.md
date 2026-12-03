# docapp(DevManager Pro) 위험 요소 점검 및 개선안

- 문서명: 편집 헤더 1행 통합 배포 후 앱 전체 위험 요소 점검
- 작성일: 2026-12-03
- 대상: `docapp` (React 18.2 + Vite 6 + Tailwind CDN + Firebase Firestore/Storage/Auth SPA)
- 방식: 저장소 정적 감사(보안·데이터 무결성 / 성능·품질·운영 2축) + 전 항목 재검증
- 배포 반영: `686ff83` 헤더 1행 통합, `2698bba` XSS·보안 문구 수정, `1ff3904` .gitignore → `https://docapp-tawny.vercel.app`

---

## 0. 요약

| 등급 | 건수 | 핵심 |
|---|---|---|
| **P0 데이터 유실** | 5 | 저장·정렬·삭제 경로가 문서를 통째로 덮어써 **동시 편집 내용과 필드가 사라짐** |
| **P1 보안·무결성** | 7 | CDN 무SRI·CSP 없음, 규칙 대소문자 불일치로 **저장 성공 후 읽기 거부** 가능 |
| **P2 품질·성능·운영** | 10 | ErrorBoundary 없음, strict 미적용, CI 없음, 읽기 캐시 없음, 목록 이중 렌더 |

가장 먼저 할 것 3가지:

1. **정렬 저장을 merge 로 전환** (P0-1) — 지금은 목록 한 줄 드래그로 목록 전체 문서가 덮어써집니다.
2. **저장 시 필드 보존** (P0-3) — 스키마에 있는 `order` 필드가 매 저장마다 삭제됩니다.
3. **`beforeunload` 보호** (P0-2) — 탭을 닫으면 작성 중인 내용이 조용히 사라집니다.

---

## 1. P0 — 데이터 유실 (가장 위험)

### P0-1 드래그 정렬이 목록 전체를 덮어써 동시 편집 내용이 되돌려짐
- **근거**: `services/storage.ts:93-95` (`setDoc(doc(db, colName, item.id), item)` — merge 없음) · `utils/listRowOrder.ts:88-89` (`withRanks.map((row, idx) => save(row))` — **목록 전체 행**을 저장) · `hooks/useDragListReorder.ts:57`
- **재현**: 브라우저 A에서 문서 본문 수정·저장 → 브라우저 B(목록이 옛 상태)에서 행 1개 드래그 → B의 오래된 본문이 Firestore 를 덮어써 A의 저장 내용이 사라집니다.
- **개선안**: 정렬 저장은 필드 하나만 갱신하도록 변경
  ```ts
  // services/storage.ts
  const updateDocument = async (colName: string, id: string, patch: Record<string, unknown>) =>
    updateDoc(doc(db, colName, id), patch);

  // utils/listRowOrder.ts
  await Promise.all(withRanks.map((row) => save({ id: row.id, listSortRank: row.listSortRank })));
  ```
  목록 재조회 후 `listSortRank` 로 정렬하는 현재 구조(`storage.ts:80-84`)와 그대로 맞습니다.

### P0-2 `beforeunload` 보호가 없어 탭/창 닫기·새로고침 시 미저장 편집이 무음 소실
- **근거**: `hooks/useUnsavedEditGuard.ts:17-134` — `requestExit`/`requestExitThen` 만 있고 `beforeunload` 리스너 없음. 저장소 전체 `beforeunload|pagehide|visibilitychange` 검색 **0건**.
- **영향**: 앱 내부 이동만 막히고, 탭 닫기·새로고침·브라우저 충돌은 복구 불가.
- **개선안**: 가드에 창 닫기 보호 추가
  ```ts
  useEffect(() => {
    if (!active) return;
    const handler = (e: BeforeUnloadEvent) => {
      if (!isDirtyRef.current()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [active]);
  ```
  `isDirty` 는 ref 로 유지해 리스너가 매 렌더마다 바뀌지 않게 합니다.

### P0-3 저장이 문서를 고정 필드 목록으로 재구성해 스키마 필드가 매번 삭제됨
- **근거**: `components/FreeDocView.tsx:427-435` (재구성 대상에 `order` 없음) vs `types.ts:69` (`order?: number`) · 동일 패턴 `components/TabViews.tsx:588-598`(planning `fileName` 누락), `2529-2539`, `3239-3251`, `1770-1782`
- **재현**: `order` 값이 있는 TASK 를 편집·저장하면 `setDoc` 이 문서를 통째로 교체하며 `order` 가 삭제됩니다.
- **개선안**: 기존 문서에 병합
  ```ts
  await storage.freeDocs.save({ ...existingDoc, ...changed }); // setDoc(..., { merge: true })
  ```
  `saveDocument` 를 `{ merge: true }` 로 바꾸고, 저장 핸들러는 "바뀐 필드만" 넘기도록 정리합니다.

### P0-4 프로젝트 삭제가 비원자적 — 하위 문서·파일을 먼저 지우고 `apps` 문서는 마지막
- **근거**: `services/storage.ts:137-149` (하위 문서 삭제 → Storage 파일 삭제 → 마지막에 `deleteDocument('apps', id)`) · `components/Dashboard.tsx:59-64`
- **재현**: 파일 1건 삭제 실패로 throw → `apps` 문서는 남고 하위 문서는 이미 삭제 → "문서 없는 프로젝트"만 남습니다. 복구 수단이 없습니다.
- **개선안**: ① `apps` 문서를 먼저 `deleting` 으로 마킹 ② 각 단계 실패를 모아 마지막에 보고 ③ `storage/object-not-found` 는 성공으로 간주 ④ 실패 시 마킹 해제 후 재시도 가능하게.

### P0-5 문서 삭제 시 첨부 파일을 Firestore 문서보다 먼저 삭제하고 오류를 무시
- **근거**: `components/TabViews.tsx:659-662`(기획서), `1873-1876`(BARN), `components/FreeDocView.tsx:475-482` — `deleteFile` 성공 후 `storage.*.delete(id)` 가 실패하면 **문서는 남고 첨부만 사라집니다.**
- **개선안**: Firestore 문서 삭제 성공을 먼저 처리하고 파일 삭제를 afterwards 로 이동(실패는 재시도 큐 + 사용자에게 알림).

---

## 2. P1 — 보안·무결성

### P1-1 Tailwind CDN + CSP 부재 + SRI 없음
- **근거**: `index.html:8` (`<script src="https://cdn.tailwindcss.com">` — `defer`/`async` 없음 → 파서 차단) · `vercel.json:13-23` (보안 헤더에 CSP 없음)
- **영향**: CDN 경로 오염 시 앱 출처에서 스크립트가 실행되어 Firebase Auth 영속 세션에 접근 가능. CDN 장애·오프라인 시 CSS가 생성되지 않아 레이아웃 붕괴(FOUC).
- **개선안**: Tailwind CLI + PostCSS 로 정적 CSS 번들(`index.html` 의 CDN 스크립트 제거) → `vercel.json` 에 CSP 추가:
  ```
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.googleapis.com https://*.firebasestorage.app; connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com; font-src 'self' data:; frame-src 'self' blob:;"
  ```

### P1-2 규칙의 이메일 비교가 대소문자를 정규화하지 않음 → 저장은 되는데 읽기/쓰기가 거부됨
- **근거**: `constants/access.ts:11` (`user.email.toLowerCase()`) vs `firestore.rules:8` · `storage.rules:8` (`request.auth.token.email in ['googiden@gmail.com']` — 대소문자 구분)
- **재현**: Google 계정 이메일에 대문자가 섞이면(`Googiden@Gmail.com`) 클라이언트만 통과해 UI는 열리지만 규칙은 모든 접근을 거부 → **저장 실패 → 작성 내용 소실**로 이어집니다. (현재 허용 목록 값 자체는 양쪽이 동일)
- **개선안**: 규칙을 `request.auth.token.email.lower() in ['googiden@gmail.com']` 로 변경 후 `firebase deploy --only firestore:rules,storage` 실행.

### P1-3 `firestore.rules` 의 `/users/{userId}/{document=**}` 규칙이 허용 목록 우회
- **근거**: `firestore.rules:11-13` — `isAllowedUser()` 미사용, `request.auth.uid == userId` 만 확인 → **허용 목록에 없는 계정도** 자기 경로에 쓰기 가능.
- **현재 영향**: 클라이언트에 `users` 컬렉션 사용이 없어 실데이터 유출은 없음(규칙 표면 개방 경로).
- **개선안**: `allow read, write: if isAllowedUser() && request.auth.uid == userId;` 또는 해당 블록 삭제.

### P1-4 미리보기 새 탭이 동일 출처(blob:)로 열림
- **근거**: `services/markdownRender.ts:406-407` (`URL.createObjectURL(new Blob([page], { type: 'text/html' }))` → `window.open(url)`)
- **영향**: blob URL은 생성 문서와 같은 출처 → 새 탭이 앱 출처 localStorage/indexedDB 접근 가능. 현재 본문은 전 경로 DOMPurify 정화(`markdownRender.ts:197,262,382`)로 스크립트 삽입 경로는 확인되지 않으나, 방어층이 하나뿐입니다.
- **개선안**: sandboxed iframe(`sandbox=""`) 또는 정적 페이지 + `window.opener = null`. CSP 에서 `blob:` 차단.

### P1-5 업로드 공통 경로에 크기·유형 검증 없음 + html/svg 인라인 렌더 위험
- **근거**: `services/fileService.ts:52-89` (검증 코드 없음) — 크기 10MB 제한은 일부 경로만(`components/TabViews.tsx:1174-1177`) · `utils/attachmentOpen.ts:13-31` (파일이 새 탭에서 직접 렌더)
- **영향**: ① Storage 비용 폭증 ② `.html`/`.svg` 파일이 Storage origin에서 인라인 렌더 → 저장소 도메인에서의 스크립트 실행(피싱·기용)
- **개선안**: `uploadFile` 안에서 공통 검증(크기·확장자 화이트리스트) + 이미지가 아닌 파일은 `Content-Type: application/octet-stream` 과 `Content-Disposition: attachment` 로 강제. `storage.rules` 에 `request.resource.size` 제한 추가.

### P1-6 DOMPurify `target` 허용 + `rel="noopener"` 미부여
- **근거**: `utils/richHtmlSanitize.ts:12-25`, `services/markdownRender.ts:41-52`
- **영향**: 저장 본문의 `<a href="https://evil.example" target="_blank">` 가 정화를 통과 → 새 탭이 `window.opener` 로 앱 탭을 리다이렉트(역방향 탭내비싱).
- **개선안**: `afterSanitizeAttributes` 훅으로 `target` 제거 또는 `rel="noopener noreferrer"` 강제.

### P1-7 `getDownloadURL` 토큰 URL은 규칙과 무관하게·무기한 유효
- **근거**: `storage.rules:11-12` 주석 확인 · `services/fileService.ts:94`
- **영향**: 문서 링크(첨부 URL)가 유출되면 비인증 접근 가능. 만료 정책 없음.
- **개선안**: Storage 규칙으로 짧은 만료 토큰 발급(`generateSignedUrl` + 만료) 또는 Firestore 경유 다운로드 프록시. 콘솔에서 Storage 응답 헤더 `Content-Disposition` 확인.

---

## 3. P2 — 품질·성능·운영

| # | 항목 | 근거 | 영향 / 개선안 |
|---|---|---|---|
| P2-1 | **전역 ErrorBoundary 부재** | `App.tsx`, `index.tsx` 검색 0건 | 렌더 예외 시 앱 전체 백화면 복구 불가 → `components/AppErrorBoundary.tsx` 추가 후 `index.tsx` 루트에 적용, `lazy` 청크 실패는 재시도 버튼 제공 |
| P2-2 | **TS strict 미적용 + `any` 42건** | `tsconfig.json:2-28` (`strict` 없음) · `TabViews.tsx` 18건 등 | 유일한 정적 게이트(`tsc --noEmit`)가 약함 → `"strict": true` 단계 도입, `catch (error: any)` → `unknown` 가드 |
| P2-3 | **CI·린트·테스트 부재** | `.github/workflows` 없음 · `package.json:6-11` 스크립트 4개 | 회귀를 사람이 발견 → ESLint + `react-hooks/exhaustive-deps` + GitHub Actions(`npm ci && lint && build`) + `scripts/new-document-flow.browser.js` CI 통합 |
| P2-4 | **Firestore 읽기 캐시 부재** | `services/storage.ts:66-90` (`getCollection` 무캐시) · `services/projectDocuments.ts:16-25` (검색 시 8컬렉션 동시 조회) | 탭 전환마다 재조회, 검색 1회마다 프로젝트 전체 문서 읽기 → TTL 캐시(`Map<collection+appId, {data, at}>`) 도입, `limit()` + 페이지네이션 |
| P2-5 | **검색 실패가 "결과 없음"으로 표시** | `services/storage.ts:85-89` (catch 후 `return []`) · `ProjectSearchModal.tsx:167-170` | 조회 실패를 오류로 알리지 못함 → 오류 재throw 또는 `{data, error}` 반환으로 "조회 실패"와 "0건" 구분 |
| P2-6 | **목록 이중 렌더 + 가상화 없음** | `components/TabViews.tsx:921`(모바일 카드) 와 `961`(테이블) 동시 렌더 — 6개 탭 반복 | 렌더 비용 약 2배 → `matchMedia` 로 한 레이아웃만 렌더, `react-window` 가상화 |
| P2-7 | **열 리사이즈가 mousemove마다 전체 재렌더** | `hooks/useResizableColumns.tsx:33-46` (rAF 스로틀 없음) · `:20-28` (`widths` 가 deps) | 드래그 중 프레임 드롭 → `widths` 를 ref 로 분리, `setWidths` 를 rAF 스로틀 |
| P2-8 | **dirty 해제가 rAF 의존** | `hooks/useUnsavedEditGuard.tsx:119-123` | 백그라운드 탭에서 rAF 미실행 → 저장 성공 후에도 "미저장" 창이 뜸 → 저장 직후 동기적으로 baseline 갱신 |
| P2-9 | **a11y 결함** | 아이콘 버튼 `aria-label` 누락(`FreeDocView.tsx:323-336` BubbleMenu) · `label`↔`input` 연결 누락(`TabViews.tsx:2261` 등) · 목록 셀이 `<td onClick>`뿐(`:1006-1026`) | 스크린 리더·키보드 사용자가 문서를 못 엶 → `aria-label`/`aria-pressed`, `htmlFor`+`id`, 셀 내 `<button>` 추가, 모달 포커스 트랩 |
| P2-10 | **미사용 의존성 5개 + 번들 크기** | `leaflet`·`react-leaflet`·`@types/leaflet`·`markdown-it`·`codemirror`(통합) 소스 미사용 — `package.json:31,37,42,32,39` (기존 장기계획 `docs/260416-장기계획_문서아키텍처.md:37`에도 동일 지적) | 번들·설치 용량 낭비 → 의존성 제거, `CodeMirrorMarkdown.tsx:112` 의 `language-data` 를 실제 사용 언어로 제한, `TabViews.tsx`(3,875줄) 탭별 파일 분리 |

### 참고 — 의존성 취약점 (`npm audit`)
총 15건(1 low / 3 moderate / 9 high / 2 critical) 중 **대부분은 개발 도구**(vite·rollup·browserslist·nanoid·picomatch·postcss·websocket-driver — Vite 개발 서버 경로)라 **프로덕션 정적 번들에는 영향 없음**. 프로덕션 의존성 중 실질 항목은 `react-router-dom` 6.x 1건(고등 — open redirect·ReDoS·SSR 수화 관련, `npm audit fix --force` 는 7.x 로의 major 변경이라 마이그레이션 필요).

---

## 4. 권장 실행 순서

| 단계 | 대상 | 근거 |
|---|---|---|
| **즉시** | P0-1 정렬 merge · P0-3 저장 필드 보존 · P0-2 beforeunload | 사용자 데이터가 실제로 지워지는 경로. 변경 범위가 좁고 효과 즉각 |
| **이번 주** | P1-2 규칙 대소문자 · P1-3 `/users` 규칙 · P1-5 업로드 검증 · P1-1 CSP | 규칙 변경 후 `firebase deploy --only firestore:rules,storage` 필수 |
| **1개월** | P2-1 ErrorBoundary · P2-2 strict · P2-3 CI/린트 · P2-4 읽기 캐시 · P2-6 목록 렌더 | 성능·안정성 기반 |
| **점진** | P0-4/P0-5 삭제 원자성 · P1-4 blob 미리보기 · P2-7~P2-10 | 기능 영향 검토 필요 |

## 5. 이번 배포에서 이미 반영된 항목
- XSS 백업 경로 제거 (`utils/chatPasteHtml.ts` — 정화가 비면 원본 HTML 로 되돌리지 않음) → `2698bba`
- Storage 공개 규칙 안내 문구 제거 (허용 계정 규칙 유지 문구로 교체) → `2698bba`
- 헤더 1행 통합으로 본문 74px 확보 + E2E 헤더 검증 갱신 → `686ff83`
