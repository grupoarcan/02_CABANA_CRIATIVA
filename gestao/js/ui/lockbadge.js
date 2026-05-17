function escapeHtml(text = '') {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function createLockBadge({
  label = 'Premium',
  icon = 'fa-lock',
} = {}) {
  return `
    <span class="lock-badge">
      <i class="fas ${escapeHtml(icon)}"></i>
      <span>${escapeHtml(label)}</span>
    </span>
  `;
}

export function createLockedOverlay({
  title = 'Recurso premium',
  description = 'Libere este recurso para continuar.',
  ctaLabel = 'Liberar versão premium',
} = {}) {
  return `
    <div class="card" style="border:1px dashed rgba(205,104,57,0.25); background:rgba(205,104,57,0.04);">
      <div class="card__body" style="text-align:center;">
        <div style="
          width:56px;
          height:56px;
          border-radius:999px;
          margin:0 auto 16px;
          display:flex;
          align-items:center;
          justify-content:center;
          background:rgba(205,104,57,0.12);
          color:#CD6839;
          font-size:20px;
        ">
          <i class="fas fa-lock"></i>
        </div>

        <h3 style="
          margin:0 0 8px;
          font-family:'Playfair Display', serif;
          font-size:1.6rem;
          color:#333333;
        ">
          ${escapeHtml(title)}
        </h3>

        <p style="
          margin:0 auto 18px;
          max-width:520px;
          font-size:0.9rem;
          line-height:1.65;
          color:rgba(51,51,51,0.72);
        ">
          ${escapeHtml(description)}
        </p>

        <button class="btn-main" type="button">
          <i class="fas fa-crown"></i>
          <span>${escapeHtml(ctaLabel)}</span>
        </button>
      </div>
    </div>
  `;
}