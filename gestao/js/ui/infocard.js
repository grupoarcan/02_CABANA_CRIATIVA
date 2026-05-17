function escapeHtml(text = '') {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function createInfoCard({
  eyebrow = '',
  title = '',
  text = '',
  variant = 'default', // default | highlight | warning
} = {}) {
  let background = 'rgba(253, 248, 243, 0.6)';
  let border = '1px solid rgba(0,0,0,0.05)';

  if (variant === 'highlight') {
    background = 'rgba(205, 104, 57, 0.08)';
    border = '1px solid rgba(205, 104, 57, 0.15)';
  }

  if (variant === 'warning') {
    background = 'rgba(255, 193, 7, 0.1)';
    border = '1px solid rgba(255, 193, 7, 0.25)';
  }

  return `
    <div style="
      background:${background};
      border:${border};
      border-radius:1.5rem;
      padding:1.2rem 1.3rem;
    ">
      ${eyebrow ? `
        <p style="
          margin:0 0 6px;
          font-size:0.55rem;
          text-transform:uppercase;
          letter-spacing:0.18em;
          font-weight:700;
          color:rgba(51,51,51,0.5);
        ">
          ${escapeHtml(eyebrow)}
        </p>
      ` : ''}

      ${title ? `
        <p style="
          margin:0 0 6px;
          font-size:0.9rem;
          font-weight:700;
        ">
          ${escapeHtml(title)}
        </p>
      ` : ''}

      ${text ? `
        <p style="
          margin:0;
          font-size:0.78rem;
          line-height:1.6;
          color:rgba(51,51,51,0.75);
        ">
          ${escapeHtml(text)}
        </p>
      ` : ''}
    </div>
  `;
}