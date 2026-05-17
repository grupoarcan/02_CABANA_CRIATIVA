function escapeHtml(text = '') {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function createTooltip({
  title = '',
  text = '',
  icon = '?',
  className = '',
} = {}) {
  const safeTitle = escapeHtml(title);
  const safeText = escapeHtml(text);
  const safeIcon = escapeHtml(icon);

  return `
    <span class="tooltip-wrap ${className}".trim() tabindex="0">
      <span class="tooltip-trigger" aria-label="${safeTitle || 'Ajuda'}">
        ${safeIcon}
      </span>
      <span class="tooltip-box" role="tooltip">
        ${safeTitle ? `<strong style="display:block;margin-bottom:6px;">${safeTitle}</strong>` : ''}
        ${safeText}
      </span>
    </span>
  `;
}

export function createInlineHelp({
  label = '',
  help = null,
} = {}) {
  const tooltip = help
    ? createTooltip({
        title: help.title || '',
        text: help.text || '',
      })
    : '';

  return `
    <span style="display:inline-flex;align-items:center;gap:8px;">
      <span>${escapeHtml(label)}</span>
      ${tooltip}
    </span>
  `;
}