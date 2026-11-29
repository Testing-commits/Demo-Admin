import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearTextStyles, normalizeMarks, renderFormattedText, toggleTextStyle, updateTextMarks, validTextMarks } from '../src/tour/text.js';

test('formatting combines selected styles without interpreting authored HTML', () => {
  const text = 'Hello <world> </script>';
  let marks = toggleTextStyle(text, [], 'bold', 0, 5);
  marks = toggleTextStyle(text, marks, 'italic', 0, 5);
  marks = toggleTextStyle(text, marks, 'underline', 6, 13);
  assert.equal(renderFormattedText(text, marks), '<strong><em>Hello</em></strong> <u>&lt;world&gt;</u> &lt;/script&gt;');
  assert.ok(validTextMarks(text, marks));
  assert.equal(renderFormattedText('<script>x()</script>', []), '&lt;script&gt;x()&lt;/script&gt;');
});

test('toggle and clear apply only to the selection and merge adjacent ranges', () => {
  const text = 'abcdefghij';
  let marks = toggleTextStyle(text, [], 'bold', 0, 5);
  marks = toggleTextStyle(text, marks, 'bold', 5, 10);
  assert.deepEqual(marks, [{ type: 'bold', start: 0, end: 10 }]);
  marks = toggleTextStyle(text, marks, 'bold', 3, 7);
  assert.deepEqual(marks, [{ type: 'bold', start: 0, end: 3 }, { type: 'bold', start: 7, end: 10 }]);
  marks = toggleTextStyle(text, marks, 'strikethrough', 0, 10);
  assert.equal(renderFormattedText(text, clearTextStyles(text, marks, 0, 10)), text);
  assert.equal(renderFormattedText(text, toggleTextStyle(text, [], 'bold', 2, 2)), text);
});

test('typing, pasting, replacements and deletion preserve the surrounding formatting', () => {
  const marks = [{ type: 'bold', start: 6, end: 11 }];
  assert.deepEqual(updateTextMarks('Hello world', 'Hi Hello world', marks), [{ type: 'bold', start: 9, end: 14 }]);
  assert.deepEqual(updateTextMarks('Hello world', 'Hello woRrld', marks), [{ type: 'bold', start: 6, end: 12 }]);
  assert.deepEqual(updateTextMarks('Hello world', 'Hello there', marks), [{ type: 'bold', start: 6, end: 11 }]);
  assert.deepEqual(updateTextMarks('Hello world', 'Hello ', marks), []);
  assert.deepEqual(updateTextMarks('Hello world', 'Hello world!', marks), marks);
  assert.deepEqual(updateTextMarks('Hello world', 'Hello world', marks), marks);
});

test('malformed or unsupported marks cannot become executable markup', () => {
  const invalid = [{ type: 'script', start: 0, end: 4 }, { type: 'bold', start: -1, end: 99 }];
  assert.equal(validTextMarks('safe', invalid), false);
  assert.equal(validTextMarks('safe', null), false);
  assert.equal(validTextMarks('safe', undefined), true);
  assert.deepEqual(normalizeMarks('safe', invalid), [{ type: 'bold', start: 0, end: 4 }]);
  assert.equal(renderFormattedText('safe', invalid), '<strong>safe</strong>');
});
