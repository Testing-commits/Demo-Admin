import React, { useEffect, useRef, useState } from 'react';
import { Bold, Italic, Underline, Strikethrough, RemoveFormatting } from 'lucide-react';
import { clearTextStyles, rangeHasStyle, toggleTextStyle, updateTextMarks } from '../tour/text.js';
import FormattedText from './FormattedText.jsx';

const tools = [['bold', 'Bold', Bold], ['italic', 'Italic', Italic], ['underline', 'Underline', Underline], ['strikethrough', 'Strikethrough', Strikethrough]];
export default function TextField({ label, value, marks = [], multiline = false, onChange }) {
  const input = useRef(null);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  function remember() { const e = input.current; setSelection({ start: e.selectionStart, end: e.selectionEnd }); }
  useEffect(() => {
    const e = input.current;
    e.addEventListener('select', remember);
    return () => e.removeEventListener('select', remember);
  }, []);
  function format(type) {
    const e = input.current, start = e.selectionStart, end = e.selectionEnd;
    if (start === end) return;
    const next = type === 'clear' ? clearTextStyles(value, marks, start, end) : toggleTextStyle(value, marks, type, start, end);
    onChange(value, next);
    e.focus({ preventScroll: true }); e.setSelectionRange(start, end); setSelection({ start, end });
  }
  function keydown(event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const type = { b: 'bold', i: 'italic', u: 'underline' }[event.key.toLowerCase()];
    if (type) { event.preventDefault(); format(type); }
  }
  const props = { ref: input, 'aria-label': label, value, onSelect: remember, onKeyUp: remember, onPointerUp: remember, onKeyDown: keydown,
    onChange: event => { const next = event.target.value; onChange(next, updateTextMarks(value, next, marks)); remember(); } };
  return <div className="formatted-field">
    <label>{label}{multiline ? <textarea {...props} rows={4}/> : <input {...props}/>}</label>
    <div className="format-toolbar" role="group" aria-label={`${label} formatting`}>
      {tools.map(([type, name, Icon]) => <button type="button" key={type} aria-label={name} title={`${name}${['bold', 'italic', 'underline'].includes(type) ? ` (Ctrl+${type[0].toUpperCase()})` : ''}`} aria-pressed={rangeHasStyle(value, marks, type, selection.start, selection.end)} disabled={selection.start === selection.end} onMouseDown={e => e.preventDefault()} onClick={() => format(type)}><Icon size={15}/></button>)}
      <button type="button" aria-label="Clear formatting" title="Clear formatting" disabled={selection.start === selection.end} onMouseDown={e => e.preventDefault()} onClick={() => format('clear')}><RemoveFormatting size={15}/></button>
    </div>
    <p className="format-help">Select text to format. Ctrl+B / I / U also work.</p>
    {marks.length > 0 && <div className="formatted-preview" aria-label={`${label} formatted preview`}><FormattedText text={value} marks={marks}/></div>}
  </div>;
}
