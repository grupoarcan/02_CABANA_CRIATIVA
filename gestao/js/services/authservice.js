import { auth, db } from '../../../firebase-config.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js';
import {
  doc,
  serverTimestamp,
  setDoc,
} from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js';

const REDIRECT_PATH = '/gestao/';
let currentMode = 'login';

function getForm() {
  return document.getElementById('gestao-login-form');
}

function getFeedback() {
  return document.getElementById('login-feedback');
}

function getSubmitButton() {
  return document.getElementById('login-submit');
}

function showFeedback(message, success = false) {
  const el = getFeedback();
  if (!el) return;

  el.classList.remove('hidden');
  el.style.background = success ? 'rgba(56,161,105,.15)' : 'rgba(229,62,62,.15)';
  el.style.color = success ? '#2f855a' : '#c53030';
  el.textContent = message;
}

function clearFeedback() {
  const el = getFeedback();
  if (!el) return;
  el.classList.add('hidden');
  el.textContent = '';
}

function togglePassword() {
  const input = document.getElementById('password');
  const button = document.getElementById('toggle-password');
  if (!input || !button) return;

  const isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';
  button.textContent = isPassword ? 'Ocultar senha' : 'Mostrar senha';
}

function setButtonLoading(loading) {
  const submit = getSubmitButton();
  if (!submit) return;

  submit.disabled = Boolean(loading);
  submit.textContent = loading
    ? currentMode === 'register' ? 'Criando conta...' : 'Entrando...'
    : currentMode === 'register' ? 'Criar conta grátis' : 'Entrar na Gestão';
}

function setMode(mode = 'login') {
  currentMode = mode === 'register' ? 'register' : 'login';

  const form = getForm();
  const nameField = document.getElementById('name-field');
  const nameInput = document.getElementById('display-name');
  const passwordInput = document.getElementById('password');
  const passwordHelper = document.getElementById('password-helper');
  const eyebrow = document.getElementById('auth-eyebrow');
  const title = document.getElementById('auth-title');
  const description = document.getElementById('auth-description');
  const infoCard = document.getElementById('auth-info-card');
  const sideBadge = document.getElementById('login-side-badge');
  const sideTitle = document.getElementById('login-side-title');
  const sideDescription = document.getElementById('login-side-description');

  form?.setAttribute('data-auth-mode', currentMode);

  document.querySelectorAll('[data-auth-mode-btn]').forEach((button) => {
    const active = button.dataset.authModeBtn === currentMode;
    button.className = active
      ? 'rounded-xl px-3 py-2.5 text-sm font-bold bg-white text-brandDark shadow-soft'
      : 'rounded-xl px-3 py-2.5 text-sm font-bold text-black/55 hover:text-brandPrimary transition';
  });

  if (currentMode === 'register') {
    nameField?.classList.remove('hidden');
    if (nameInput) nameInput.required = false;
    if (passwordInput) passwordInput.autocomplete = 'new-password';
    passwordHelper?.classList.remove('hidden');
    if (eyebrow) eyebrow.textContent = 'Comece gratuitamente';
    if (title) title.textContent = 'Criar conta grátis';
    if (description) description.textContent = 'Crie sua conta Free para testar a Gestão de Personalizados sem compromisso.';
    if (infoCard) infoCard.textContent = 'Sua conta começa no plano Free. Depois você pode evoluir para Essencial, Profissional ou Premium quando fizer sentido.';
    if (sideBadge) sideBadge.textContent = 'Plano Free disponível';
    if (sideTitle) sideTitle.textContent = 'Comece no gratuito, cadastre seus primeiros dados e descubra seu custo real.';
    if (sideDescription) sideDescription.textContent = 'A conta Free já permite testar o fluxo da Gestão antes de contratar qualquer plano pago.';
  } else {
    nameField?.classList.add('hidden');
    if (nameInput) nameInput.required = false;
    if (passwordInput) passwordInput.autocomplete = 'current-password';
    passwordHelper?.classList.add('hidden');
    if (eyebrow) eyebrow.textContent = 'Bem-vinda de volta';
    if (title) title.textContent = 'Entrar';
    if (description) description.textContent = 'Use seu e-mail e senha para acessar sua conta.';
    if (infoCard) infoCard.textContent = 'Seus materiais, configurações e orçamentos ficam salvos na sua conta para você acessar em qualquer dispositivo.';
    if (sideBadge) sideBadge.textContent = 'Sua área de gestão';
    if (sideTitle) sideTitle.textContent = 'Organize seus materiais, precifique com mais segurança e acompanhe seus orçamentos em um só lugar.';
    if (sideDescription) sideDescription.textContent = 'Entre na sua conta para continuar de onde parou e acessar seus dados em qualquer dispositivo.';
  }

  setButtonLoading(false);
  clearFeedback();
}

function getFriendlyError(error) {
  if (!error?.code) return 'Não foi possível concluir a ação. Tente novamente.';

  const messages = {
    'auth/user-not-found': 'E-mail ou senha inválidos.',
    'auth/invalid-credential': 'E-mail ou senha inválidos.',
    'auth/wrong-password': 'Senha incorreta.',
    'auth/invalid-email': 'Digite um e-mail válido.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde um pouco e tente novamente.',
    'auth/email-already-in-use': 'Este e-mail já possui uma conta. Use a aba Entrar.',
    'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
    'auth/network-request-failed': 'Falha de conexão. Verifique sua internet e tente novamente.',
  };

  return messages[error.code] || 'Não foi possível concluir a ação. Tente novamente.';
}


async function syncUserProfile(user, extra = {}) {
  if (!user?.uid) return;

  await setDoc(doc(db, 'users', user.uid), {
    email: user.email || extra.email || '',
    displayName: user.displayName || extra.displayName || '',
    nome: user.displayName || extra.displayName || '',
    lastLoginAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...extra,
  }, { merge: true });
}


async function handleLogin(email, password) {
  const credential = await signInWithEmailAndPassword(auth, email, password);
  await syncUserProfile(credential.user, { email });
  showFeedback('Login realizado com sucesso!', true);
}

async function handleRegister(email, password) {
  const displayName = document.getElementById('display-name')?.value?.trim() || '';
  const credential = await createUserWithEmailAndPassword(auth, email, password);

  if (displayName) {
    await updateProfile(credential.user, { displayName });
  }

  await syncUserProfile(credential.user, {
    email,
    displayName,
    createdAt: serverTimestamp(),
    source: 'gestao_register',
  });

  await setDoc(doc(db, 'users', credential.user.uid, 'apps', 'gestao'), {
    appId: 'gestao',
    plan: 'free',
    role: 'user',
    subscriptionStatus: 'active',
    initialized: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }, { merge: true });

  showFeedback('Conta Free criada com sucesso! Preparando sua Gestão...', true);
}

async function handleAuthSubmit(event) {
  event.preventDefault();

  const email = document.getElementById('email')?.value?.trim();
  const password = document.getElementById('password')?.value || '';

  if (!email || !password) {
    showFeedback('Preencha e-mail e senha.');
    return;
  }

  if (currentMode === 'register' && password.length < 6) {
    showFeedback('A senha precisa ter pelo menos 6 caracteres.');
    return;
  }

  try {
    setButtonLoading(true);

    if (currentMode === 'register') {
      await handleRegister(email, password);
    } else {
      await handleLogin(email, password);
    }

    setTimeout(() => {
      window.location.href = REDIRECT_PATH;
    }, 650);
  } catch (error) {
    console.error(error);
    showFeedback(getFriendlyError(error), false);
  } finally {
    setButtonLoading(false);
  }
}

export async function logout() {
  try {
    await signOut(auth);
    window.location.href = '/gestao/login/';
  } catch (error) {
    console.error('Erro ao sair:', error);
  }
}

function bindEvents() {
  const form = getForm();
  if (form) {
    form.addEventListener('submit', handleAuthSubmit);
  }

  document.querySelectorAll('[data-auth-mode-btn]').forEach((button) => {
    button.addEventListener('click', () => setMode(button.dataset.authModeBtn));
  });

  const toggleButton = document.getElementById('toggle-password');
  if (toggleButton) {
    toggleButton.addEventListener('click', togglePassword);
  }

  const params = new URLSearchParams(window.location.search);
  setMode(params.get('mode') === 'register' ? 'register' : 'login');
}

bindEvents();
