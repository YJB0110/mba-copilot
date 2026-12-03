import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Message } from '../app/types.ts';
import { BASELINE_LABEL, RAG_LABEL, conversationToMarkdown, questionFor } from './compare.ts';

const source = { text: 'passage', score: 0.826, filename: 'GenAI/Syllabus.pdf', document_id: 'd1' };

const chat: Message[] = [
  { role: 'user', content: 'When is the final due?' },
  { role: 'assistant', content: 'December 10 (Source: Syllabus.pdf).', sources: [source] },
  { role: 'user', content: 'And the format?' },
  { role: 'assistant', content: 'Sorry, I encountered an error. Please try again.' },
  { role: 'assistant', content: 'A five-minute pitch.', sources: [] },
];

test('an answer is compared on the question right before it', () => {
  assert.equal(questionFor(chat, 1), 'When is the final due?');
});

test('an answer after a failed one still finds its question', () => {
  assert.equal(questionFor(chat, 4), 'And the format?');
});

test('a user message, or an index outside the chat, has no question to compare', () => {
  assert.equal(questionFor(chat, 0), null);
  assert.equal(questionFor(chat, 99), null);
  assert.equal(questionFor([{ role: 'assistant', content: 'hi' }], 0), null);
});

test('the transcript lists each question, answer and source with its relevance', () => {
  const md = conversationToMarkdown(chat.slice(0, 2), new Date('2026-12-03T15:00:00Z'));
  assert.equal(
    md,
    [
      '# MBA Copilot conversation',
      '',
      '_Exported 2026-12-03_',
      '',
      '## Question',
      '',
      'When is the final due?',
      '',
      '### Answer',
      '',
      'December 10 (Source: Syllabus.pdf).',
      '',
      '**Sources used**',
      '',
      '- GenAI/Syllabus.pdf (83% relevance)',
      '',
    ].join('\n'),
  );
});

test('a compared answer is exported as both sides, each under its label', () => {
  const compared: Message[] = [
    chat[0],
    { ...chat[1], baseline: { status: 'done', content: 'I do not know your course dates.' } },
  ];
  const md = conversationToMarkdown(compared);
  assert.ok(md.includes(`### ${RAG_LABEL}\n\nDecember 10`));
  assert.ok(md.includes(`### ${BASELINE_LABEL}\n\nI do not know your course dates.`));
  assert.ok(md.indexOf(RAG_LABEL) < md.indexOf('**Sources used**'));
  assert.ok(md.indexOf('**Sources used**') < md.indexOf(BASELINE_LABEL));
});

test('a comparison still loading or failed is left out of the transcript', () => {
  for (const status of ['loading', 'error'] as const) {
    const md = conversationToMarkdown([chat[0], { ...chat[1], baseline: { status } }]);
    assert.ok(!md.includes(BASELINE_LABEL));
    assert.ok(md.includes('### Answer'));
  }
});
