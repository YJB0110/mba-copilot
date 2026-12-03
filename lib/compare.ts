import type { Message } from '../app/types.ts';

/** Label over the answer that read the student's documents. */
export const RAG_LABEL = 'With your documents (RAG)';
/** Label over the answer the same model gave without them. */
export const BASELINE_LABEL = 'Same model, without your documents (no RAG)';

/**
 * The question an answer replied to: the nearest user message before it. Null when
 * `index` isn't an assistant message or no question comes before it.
 */
export function questionFor(messages: Message[], index: number): string | null {
  if (messages[index]?.role !== 'assistant') return null;
  for (let i = index - 1; i >= 0; i--) {
    if (messages[i].role === 'user') return messages[i].content;
  }
  return null;
}

/**
 * The conversation as a Markdown file: each question, its answer, the passages the answer
 * used with their relevance, and the no-documents answer wherever the student compared.
 */
export function conversationToMarkdown(messages: Message[], exportedAt: Date = new Date()): string {
  const lines: string[] = [
    '# MBA Copilot conversation',
    '',
    `_Exported ${exportedAt.toISOString().slice(0, 10)}_`,
  ];
  for (const msg of messages) {
    lines.push('');
    if (msg.role === 'user') {
      lines.push(`## Question`, '', msg.content);
      continue;
    }
    const compared = msg.baseline?.status === 'done';
    lines.push(`### ${compared ? RAG_LABEL : 'Answer'}`, '', msg.content);
    if (msg.sources && msg.sources.length > 0) {
      lines.push('', '**Sources used**', '');
      for (const source of msg.sources) {
        lines.push(`- ${source.filename} (${Math.round(source.score * 100)}% relevance)`);
      }
    }
    if (compared) {
      lines.push('', `### ${BASELINE_LABEL}`, '', msg.baseline?.content ?? '');
    }
  }
  return lines.join('\n') + '\n';
}
