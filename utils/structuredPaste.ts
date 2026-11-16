import { readClipboardHtml, tryBuildClipboardHtmlBlock } from './clipboardHtml';
import {
  parseChatPaste,
  shouldNormalizeChatPaste,
  shouldPreferChatPasteOverClipboardHtml,
} from './chatPasteParser';
import { blocksToMarkdown } from './blocksToMarkdown';

/** Cursor 채팅 평문을 보통 마크다운(표는 GFM)으로. 앞뒤 빈 줄로 주변 글과 구분한다. */
export function chatPasteToMarkdown(plain: string): string {
  const md = blocksToMarkdown(parseChatPaste(plain));
  return md ? `

${md}

` : plain;
}

/**
 * 기획서·보고서 원문(마크다운) 편집기의 붙여넣기 규칙.
 * Cursor 채팅 평문 → 보통 마크다운(표는 GFM), Notion 등 진짜 HTML → :::docapp-html.
 * 구조화할 필요가 없으면 null(기본 붙여넣기 사용).
 */
export function structuredPasteInsert(data: DataTransfer | null | undefined): string | null {
  if (!data) return null;
  const plain = data.getData('text/plain') ?? '';
  const htmlRaw = readClipboardHtml(data);

  if (plain.trim() && shouldPreferChatPasteOverClipboardHtml(plain, htmlRaw)) {
    return chatPasteToMarkdown(plain);
  }

  const htmlBlock = tryBuildClipboardHtmlBlock(data);
  if (htmlBlock) return htmlBlock;

  const lines = plain.split('\n').filter((l) => l.trim()).length;
  if (plain.trim() && lines >= 2 && shouldNormalizeChatPaste(plain)) {
    return chatPasteToMarkdown(plain);
  }
  return null;
}
