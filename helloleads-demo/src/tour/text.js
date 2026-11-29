export const textStyles = ['bold', 'italic', 'underline', 'strikethrough'];
const tags = { bold: 'strong', italic: 'em', underline: 'u', strikethrough: 's' };
export const escapeText = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function validTextMarks(text, marks) {
  return marks === undefined || Array.isArray(marks) && marks.every(m => m && textStyles.includes(m.type) && Number.isInteger(m.start) && Number.isInteger(m.end) && m.start >= 0 && m.end > m.start && m.end <= text.length);
}

export function normalizeMarks(text, marks = []) {
  const result = [];
  for (const type of textStyles) {
    const ranges = (Array.isArray(marks) ? marks : []).filter(m => m && m.type === type && Number.isInteger(m.start) && Number.isInteger(m.end))
      .map(m => ({ type, start: Math.max(0, m.start), end: Math.min(text.length, m.end) })).filter(m => m.end > m.start).sort((a, b) => a.start - b.start);
    for (const range of ranges) {
      const last = result.at(-1);
      if (last?.type === type && range.start <= last.end) last.end = Math.max(last.end, range.end);
      else result.push(range);
    }
  }
  return result;
}

export function rangeHasStyle(text, marks, type, start, end) {
  return end > start && normalizeMarks(text, marks).some(m => m.type === type && m.start <= start && m.end >= end);
}

export function clearTextStyles(text, marks, start, end, type) {
  const result = [];
  for (const m of normalizeMarks(text, marks)) {
    if (start >= end || type && m.type !== type || m.end <= start || m.start >= end) result.push(m);
    else {
      if (m.start < start) result.push({ ...m, end: start });
      if (m.end > end) result.push({ ...m, start: end });
    }
  }
  return result;
}

export function toggleTextStyle(text, marks, type, start, end) {
  if (!textStyles.includes(type) || start >= end) return normalizeMarks(text, marks);
  return rangeHasStyle(text, marks, type, start, end)
    ? clearTextStyles(text, marks, start, end, type)
    : normalizeMarks(text, [...(marks ?? []), { type, start, end }]);
}

// Offsets use the same UTF-16 positions as input/textarea selections.
export function updateTextMarks(previous, next, marks) {
  let start = 0, suffix = 0;
  while (start < previous.length && start < next.length && previous[start] === next[start]) start++;
  while (suffix < previous.length - start && suffix < next.length - start && previous[previous.length - suffix - 1] === next[next.length - suffix - 1]) suffix++;
  const oldEnd = previous.length - suffix, newEnd = next.length - suffix, delta = next.length - previous.length;
  const result = [];
  for (const m of normalizeMarks(previous, marks)) {
    if (m.start < start) result.push({ ...m, end: Math.min(m.end, start) });
    if (m.end > oldEnd) result.push({ ...m, start: Math.max(m.start, oldEnd) + delta, end: m.end + delta });
    if (newEnd > start && m.start <= start && m.end >= oldEnd && (oldEnd > start || m.start < start && m.end > start)) result.push({ ...m, start, end: newEnd });
  }
  return normalizeMarks(next, result);
}

export function textSegments(text, marks) {
  const ranges = normalizeMarks(text, marks);
  const boundaries = [...new Set([0, text.length, ...ranges.flatMap(m => [m.start, m.end])])].sort((a, b) => a - b);
  return boundaries.slice(0, -1).map((start, i) => {
    const end = boundaries[i + 1];
    return { text: text.slice(start, end), styles: textStyles.filter(type => ranges.some(m => m.type === type && m.start <= start && m.end >= end)) };
  });
}

export function renderFormattedText(text, marks) {
  return textSegments(text, marks).map(segment => segment.styles.reduceRight((content, type) => `<${tags[type]}>${content}</${tags[type]}>`, escapeText(segment.text))).join('');
}
