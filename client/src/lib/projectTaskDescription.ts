import DOMPurify from 'dompurify';

// Older project tasks were saved as plain text. Escape them before passing
// them to the editor and keep their line breaks, including blank lines.
export function projectTaskHtml(description: string): string {
  if (!description) return '';
  if (/^\s*<(?:p|h[1-3]|ul|ol|blockquote|pre|hr)\b/i.test(description)) {
    return DOMPurify.sanitize(description);
  }
  const text = document.createElement('span');
  text.textContent = description;
  return '<p>' + text.innerHTML.replace(/\r\n?|\n/g, '<br>') + '</p>';
}

export function projectTaskPreview(description: string): string {
  const preview = document.createElement('div');
  preview.innerHTML = projectTaskHtml(description);
  preview.querySelectorAll('br, p, li, h1, h2, h3').forEach(node => node.after(' '));
  return (preview.textContent ?? '').trim();
}
