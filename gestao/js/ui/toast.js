function getToastElements() {
  const root = document.getElementById('toast');
  if (!root) return null;

  const icon = root.querySelector('#toast-icon');
  const text = root.querySelector('#toast-text');

  if (!icon || !text) return null;

  return { root, icon, text };
}

function applySuccessIcon(iconEl) {
  iconEl.className = 'toast__icon toast__icon--success';
  iconEl.innerHTML = '<i class="fas fa-check"></i>';
}

function applyErrorIcon(iconEl) {
  iconEl.className = 'toast__icon toast__icon--error';
  iconEl.innerHTML = '<i class="fas fa-exclamation"></i>';
}

let hideTimer = null;

export function showToast(message, success = true) {
  const elements = getToastElements();
  if (!elements) return;

  const { root, icon, text } = elements;

  text.textContent = message || 'Ação concluída.';

  if (success) {
    applySuccessIcon(icon);
  } else {
    applyErrorIcon(icon);
  }

  root.classList.add('show');

  if (hideTimer) {
    clearTimeout(hideTimer);
  }

  hideTimer = setTimeout(() => {
    hideToast();
  }, 3000);
}

export function hideToast() {
  const elements = getToastElements();
  if (!elements) return;
  elements.root.classList.remove('show');
}