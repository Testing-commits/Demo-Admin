export function downloadFile(blob, title, suffix) {
  const name = title.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '').slice(0, 90) || 'tour';
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name) ? 'tour-' : '') + name + suffix;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
