import type { KeyboardEvent } from 'react';

export function handleLineComment(
  event: KeyboardEvent<HTMLTextAreaElement>,
  marker: '#' | '--',
  onChange: (value: string) => void
) {
  if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey ||
      (event.key !== '/' && event.code !== 'Slash')) return false;
  event.preventDefault();
  event.stopPropagation();
  const editor = event.currentTarget;
  const { value, selectionStart: start, selectionEnd: end, selectionDirection } = editor;
  const from = value.slice(0, start).lastIndexOf('\n') + 1;
  // A selection ending at column zero excludes that last line.
  const newline = value.indexOf('\n', end > start ? end - 1 : end);
  const to = newline < 0 ? value.length : newline;
  const lines = value.slice(from, to).split('\n');
  const uncomment = lines.some(line => line.trim()) &&
    lines.every(line => !line.trim() || line.trimStart().startsWith(marker));
  let offset = from;
  let nextStart = start;
  let nextEnd = end;
  const replacement = lines.map(line => {
    const indent = line.length - line.trimStart().length;
    const pos = offset + indent;
    offset += line.length + 1;
    if (!line.trim() && lines.length > 1) return line;
    const remove = uncomment ? marker.length + Number(line[indent + marker.length] === ' ') : 0;
    const insert = uncomment ? '' : marker + ' ';
    const delta = (point: number) => point < pos ? 0 : insert.length - Math.min(remove, point - pos);
    nextStart += delta(start);
    nextEnd += delta(end);
    return line.slice(0, indent) + insert + line.slice(indent + remove);
  }).join('\n');
  onChange(value.slice(0, from) + replacement + value.slice(to));
  requestAnimationFrame(() => editor.setSelectionRange(nextStart, nextEnd, selectionDirection));
  return true;
}
