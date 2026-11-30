import { useEffect } from 'react';

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta']);

/**
 * 편집 범위에서 첫 Tab은 저장 버튼, 저장 버튼에서 다음 Tab은 첫 본문 편집기로 이동한다.
 * 이후에는 기본 순서를 따르고, 입력하거나 마우스로 칸을 고르면 다시 저장 버튼부터 이동한다.
 */
export function EditTabToSave() {
  useEffect(() => {
    let passThrough = false;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) {
        if (event.key !== 'Tab' && !MODIFIER_KEYS.has(event.key)) passThrough = false;
        return;
      }

      const origin = event.target instanceof Element
        ? event.target
        : event.target instanceof Node
          ? event.target.parentElement
          : null;
      if (!origin) return;

      const scope = origin.closest('[data-edit-scope]');
      if (!scope) return;

      const save = scope.querySelector<HTMLButtonElement>('button[data-edit-save]');
      if (!save || save.disabled) return;

      if (save.contains(origin)) {
        passThrough = true;
        // BARN 새 로그 대화상자는 별도의 본문 스크롤 영역 없이 편집기를 배치한다.
        const body = scope.querySelector('[data-body-scroll]') ?? scope;
        const editor = body.querySelector<HTMLElement>(
          '[contenteditable="true"], textarea:not(:disabled):not([readonly])',
        );
        if (editor) {
          editor.focus();
          if (document.activeElement === editor) {
            event.preventDefault();
            event.stopPropagation();
          }
        }
        return;
      }

      if (passThrough) return;

      event.preventDefault();
      event.stopPropagation();
      save.focus();
      passThrough = true;
    };

    const onPointerDown = () => {
      passThrough = false;
    };

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, []);

  return null;
}
