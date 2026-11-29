import React from 'react';
import { textSegments } from '../tour/text.js';

const tags = { bold: 'strong', italic: 'em', underline: 'u', strikethrough: 's' };
export default function FormattedText({ text, marks }) {
  return textSegments(text, marks).map((segment, i) => <React.Fragment key={i}>{segment.styles.reduceRight((content, type) => React.createElement(tags[type], null, content), segment.text)}</React.Fragment>);
}
