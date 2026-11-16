import type { DocumentBlock } from '../types/documentBlocks';

const cell = (s: string) => (s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>').trim();

function tableToMarkdown(headers: string[], rows: string[][]): string {
  let head = headers;
  let body = rows;
  if (!head.length && body.length) {
    head = body[0];
    body = body.slice(1);
  }
  const width = Math.max(head.length, ...body.map((r) => r.length), 1);
  const pad = (r: string[]) => Array.from({ length: width }, (_, i) => cell(r[i] ?? ''));
  const line = (r: string[]) => `| ${pad(r).join(' | ')} |`;
  return [line(head), `| ${Array.from({ length: width }, () => '---').join(' | ')} |`, ...body.map(line)].join('\n');
}

/** 채팅 붙여넣기 파서 결과를 보통 마크다운으로 (표는 GFM 표) */
export function blocksToMarkdown(blocks: DocumentBlock[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case 'heading':
          return `${'#'.repeat(Math.min(Math.max(b.level || 2, 1), 6))} ${b.text.trim()}`;
        case 'paragraph':
          return b.text.trim();
        case 'code': {
          const fence = b.code.includes('```') ? '~~~' : '```';
          return `${fence}${b.lang || ''}\n${b.code.replace(/\n+$/, '')}\n${fence}`;
        }
        case 'list':
          return b.items.map((it, i) => `${b.ordered ? `${i + 1}.` : '-'} ${it.trim()}`).join('\n');
        case 'table':
          return tableToMarkdown(b.headers, b.rows);
        default:
          return '';
      }
    })
    .filter((s) => s)
    .join('\n\n');
}
