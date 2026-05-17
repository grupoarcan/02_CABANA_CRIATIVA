import { APP_CONFIG } from './config/app-config.js';
import { Store } from './store.js';
import { formatCurrency } from './ui/formatters.js';
import { showToast } from './ui/toast.js';
import { calculateHourlyRate } from './services/pricingservice.js?v=G_STATUS_FINANCE_20260512_011';
import { canAccessView, getUpgradeCallout } from './services/accessservice.js?v=G_STATUS_FINANCE_20260512_011';
import {
  watchAuth,
  bootstrapUserWorkspace,
  loadWorkspace,
  saveWorkspace,
  loadGlobalGestaoQuoteSettings,
} from './services/firebaseservice.js?v=G_STATUS_FINANCE_20260512_011';
import { logout } from './services/authservice.js?v=G_STATUS_FINANCE_20260512_011';
import { setQuoteStatusSettings } from './services/quoteservice.js?v=G_STATUS_FINANCE_20260512_011';

import { renderDashboard } from './modules/dashboard.js?v=G_STATUS_FINANCE_20260512_011';
import { renderStock } from './modules/stock.js?v=G_STATUS_FINANCE_20260512_011';
import { renderCompany } from './modules/company.js?v=G_STATUS_FINANCE_20260512_011';
import { renderCalc } from './modules/calc.js?v=G_STATUS_FINANCE_20260512_011';
import { renderQuotes } from './modules/quotes.js?v=G_STATUS_FINANCE_20260512_011';
import { renderPremium } from './modules/premium.js?v=G_STATUS_FINANCE_20260512_011';

const LOGIN_PATH = '/gestao/login/';

const App = {
  async init() {
    this.cacheDom();
    this.injectLogoutButton();
    this.injectMobileMenuButton();
    this.injectImportBackupButton();
    this.injectInstallAppButton();
    this.setupPwaInstallFlow();
    this.registerServiceWorker();
    this.injectSidebarAccountArea();
    this.bindStaticEvents();
    this.renderLoadingState('Conectando com sua gestão...');

    watchAuth(async (user) => {
      if (!user) {
        window.location.href = LOGIN_PATH;
        return;
      }

      try {
        await this.bootstrap(user);
      } catch (error) {
        console.error('Erro ao inicializar Gestão:', error);
        this.renderFatalState(
          'Não foi possível carregar seus dados. Verifique imports, autenticação e conexão com o Firebase.'
        );
      }
    });
  },

  cacheDom() {
    this.viewContainer = document.getElementById('view-container');
    this.viewTitle = document.getElementById('view-title');
    this.viewSubtitle = document.getElementById('view-subtitle');
    this.globalHourlyRate = document.getElementById('global-hourly-rate');
    this.sidebarButtons = Array.from(document.querySelectorAll('.sidebar-btn'));
    this.mobileButtons = Array.from(document.querySelectorAll('.mobile-nav-btn'));
    this.quickNavButtons = Array.from(document.querySelectorAll('[data-nav]'));
    this.exportButton = document.querySelector('[data-action="export-backup"]');
    this.pageHeaderRight = document.querySelector('.page-header__right');
    this.pageHeader = document.querySelector('.page-header');
    this.sidebar = document.querySelector('.sidebar');
    this.mobileBackdrop = null;
  },

  injectLogoutButton() {
    if (!this.pageHeaderRight) return;
    if (this.pageHeaderRight.querySelector('[data-action="logout"]')) return;

    const button = document.createElement('button');
    button.className = 'icon-btn';
    button.type = 'button';
    button.setAttribute('data-action', 'logout');
    button.setAttribute('aria-label', 'Sair da conta');
    button.innerHTML = '<i class="fas fa-sign-out-alt"></i>';

    this.pageHeaderRight.appendChild(button);
  },

  injectMobileMenuButton() {
    if (!this.pageHeaderRight || !this.sidebar) return;
    if (this.pageHeaderRight.querySelector('[data-action="mobile-menu"]')) return;

    const button = document.createElement('button');
    button.className = 'icon-btn mobile-menu-toggle';
    button.type = 'button';
    button.setAttribute('data-action', 'mobile-menu');
    button.setAttribute('aria-label', 'Abrir menu da gestão');
    button.setAttribute('aria-expanded', 'false');
    button.innerHTML = '<i class="fas fa-bars"></i>';

    this.pageHeaderRight.insertBefore(button, this.pageHeaderRight.firstChild);

    if (!document.querySelector('.sidebar-backdrop')) {
      const backdrop = document.createElement('button');
      backdrop.type = 'button';
      backdrop.className = 'sidebar-backdrop';
      backdrop.setAttribute('aria-label', 'Fechar menu da gestão');
      document.body.appendChild(backdrop);
    }

    this.mobileBackdrop = document.querySelector('.sidebar-backdrop');
  },


  injectImportBackupButton() {
    if (!this.pageHeaderRight) return;
    if (this.pageHeaderRight.querySelector('[data-action="import-backup"]')) return;

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.style.display = 'none';
    input.setAttribute('aria-hidden', 'true');

    input.addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      event.target.value = '';

      if (!file) return;
      await this.importBackup(file);
    });

    const button = document.createElement('button');
    button.className = 'icon-btn';
    button.type = 'button';
    button.setAttribute('data-action', 'import-backup');
    button.setAttribute('aria-label', 'Importar backup JSON');
    button.setAttribute('title', 'Importar backup JSON');
    button.innerHTML = '<i class="fas fa-upload"></i>';
    button.addEventListener('click', () => input.click());

    const exportButton = this.pageHeaderRight.querySelector('[data-action="export-backup"]');
    if (exportButton) {
      this.pageHeaderRight.insertBefore(button, exportButton);
    } else {
      this.pageHeaderRight.appendChild(button);
    }

    document.body.appendChild(input);
    this.importBackupInput = input;
  },


  injectInstallAppButton() {
    if (!this.pageHeaderRight) return;
    if (this.pageHeaderRight.querySelector('[data-action="install-app"]')) return;

    const button = document.createElement('button');
    button.className = 'icon-btn install-app-btn';
    button.type = 'button';
    button.hidden = true;
    button.setAttribute('data-action', 'install-app');
    button.setAttribute('aria-label', 'Instalar Cabana Gestão no celular');
    button.setAttribute('title', 'Instalar como app');
    button.innerHTML = '<i class="fas fa-mobile-screen-button"></i>';
    button.addEventListener('click', () => this.openInstallPrompt());

    const exportButton = this.pageHeaderRight.querySelector('[data-action="export-backup"]');
    if (exportButton) {
      this.pageHeaderRight.insertBefore(button, exportButton);
    } else {
      this.pageHeaderRight.appendChild(button);
    }

    this.installAppButton = button;
  },

  setupPwaInstallFlow() {
    this.deferredInstallPrompt = null;

    const isStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone;
    if (isStandalone && this.installAppButton) {
      this.installAppButton.hidden = true;
      return;
    }

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.deferredInstallPrompt = event;
      if (this.installAppButton) this.installAppButton.hidden = false;
    });

    window.addEventListener('appinstalled', () => {
      this.deferredInstallPrompt = null;
      if (this.installAppButton) this.installAppButton.hidden = true;
      showToast('Cabana Gestão instalada no celular!');
    });
  },

  async openInstallPrompt() {
    if (!this.deferredInstallPrompt) {
      showToast('No Android: abra o menu do navegador e toque em “Adicionar à tela inicial”.', false);
      return;
    }

    this.deferredInstallPrompt.prompt();
    try {
      const choice = await this.deferredInstallPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        showToast('Instalação iniciada.');
      }
    } catch (error) {
      console.warn('Falha ao abrir instalação PWA:', error);
    } finally {
      this.deferredInstallPrompt = null;
      if (this.installAppButton) this.installAppButton.hidden = true;
    }
  },

  registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./service-worker.js?v=G_STATUS_FINANCE_20260512_011')
        .catch((error) => console.warn('Service Worker não registrado:', error));
    });
  },

  injectSidebarAccountArea() {
    if (!this.sidebar) return;

    const sidebarBottom = this.sidebar.querySelector('.sidebar__bottom');
    if (!sidebarBottom) return;

    let accountCard = sidebarBottom.querySelector('[data-sidebar-account]');
    if (!accountCard) {
      accountCard = document.createElement('div');
      accountCard.setAttribute('data-sidebar-account', 'true');
      accountCard.style.marginBottom = '1rem';
      accountCard.innerHTML = `
        <div style="background:linear-gradient(180deg,#ffffff 0%,rgba(253,248,243,.72) 100%);border:1px solid rgba(205,104,57,.12);border-radius:1.65rem;padding:1rem;box-shadow:0 16px 36px rgba(205,104,57,.08);">
          <div style="display:flex;align-items:center;gap:.75rem;margin-bottom:.85rem;">
            <div data-sidebar-user-avatar style="width:2.65rem;height:2.65rem;border-radius:1rem;background:rgba(205,104,57,.12);color:var(--brand-primary);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:.82rem;letter-spacing:.04em;flex-shrink:0;">CC</div>
            <div style="min-width:0;flex:1;">
              <p style="margin:0 0 .18rem;font-size:.55rem;font-weight:900;text-transform:uppercase;letter-spacing:.18em;color:var(--brand-green);">Conta logada</p>
              <p data-sidebar-user-name style="margin:0;font-size:.8rem;font-weight:850;color:var(--brand-dark);line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Carregando...</p>
            </div>
          </div>
          <p data-sidebar-user-email style="margin:0;font-size:.68rem;font-weight:650;color:rgba(51,51,51,.58);line-height:1.35;word-break:break-all;">Aguardando login</p>
          <button type="button" data-action="sidebar-edit-name" style="margin-top:.75rem;width:100%;border-radius:1.05rem;border:1px solid rgba(140,159,128,.24);background:rgba(140,159,128,.08);padding:.68rem .85rem;font-weight:850;color:var(--brand-dark);cursor:pointer;display:flex;align-items:center;justify-content:center;gap:.5rem;">
            <i class="fas fa-pen" style="color:var(--brand-green);"></i>
            <span>Editar nome</span>
          </button>
          <button type="button" data-action="sidebar-logout" style="margin-top:.9rem;width:100%;border-radius:1.05rem;border:1px solid rgba(205,104,57,.18);background:#fff;padding:.78rem .85rem;font-weight:850;color:var(--brand-dark);cursor:pointer;display:flex;align-items:center;justify-content:center;gap:.5rem;box-shadow:0 8px 18px rgba(0,0,0,.035);">
            <i class="fas fa-sign-out-alt" style="color:var(--brand-primary);"></i>
            <span>Sair da conta</span>
          </button>
        </div>
      `;
      sidebarBottom.insertBefore(accountCard, sidebarBottom.firstChild);
    }

    const logoutButton = accountCard.querySelector('[data-action="sidebar-logout"]');
    if (logoutButton && !logoutButton.dataset.bound) {
      logoutButton.dataset.bound = 'true';
      logoutButton.addEventListener('click', logout);
    }

    const editNameButton = accountCard.querySelector('[data-action="sidebar-edit-name"]');
    if (editNameButton && !editNameButton.dataset.bound) {
      editNameButton.dataset.bound = 'true';
      editNameButton.addEventListener('click', () => this.openUserNameEditor());
    }

    this.updateSidebarAccountArea();
  },

  normalizeStoredUserName(value = '', email = '') {
    const name = String(value || '').trim();
    const lower = name.toLowerCase();
    const emailValue = String(email || '').trim().toLowerCase();

    if (!name) return '';
    if (emailValue && lower === emailValue) return '';
    if (lower === 'arcanjo solar') return '';
    if (lower === 'usuário cabana' || lower === 'usuario cabana') return '';
    if (lower === 'usuário da gestão' || lower === 'usuario da gestao') return '';

    return name;
  },

  getUserInitials(name = '', email = '') {
    const source = String(name || email || 'CC').trim();
    if (!source) return 'CC';

    if (source.includes('@')) {
      return source.slice(0, 2).toUpperCase();
    }

    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
    }

    return source.slice(0, 2).toUpperCase();
  },

  updateSidebarAccountArea() {
    const accountCard = this.sidebar?.querySelector('[data-sidebar-account]');
    if (!accountCard) return;

    const state = Store.getState();
    const user = state.user || {};
    const email = user.email || 'E-mail não informado';
    const cleanName = this.normalizeStoredUserName(user.name || '', email);
    const displayName = cleanName || 'Usuário conectado';

    const nameEl = accountCard.querySelector('[data-sidebar-user-name]');
    const emailEl = accountCard.querySelector('[data-sidebar-user-email]');
    const avatarEl = accountCard.querySelector('[data-sidebar-user-avatar]');

    if (nameEl) nameEl.textContent = displayName;
    if (emailEl) emailEl.textContent = email;
    if (avatarEl) avatarEl.textContent = this.getUserInitials(cleanName, email);
  },

  async openUserNameEditor() {
    const state = Store.getState();
    const currentUser = state.user || {};
    const email = currentUser.email || '';
    const currentName = this.normalizeStoredUserName(currentUser.name || '', email);
    const nextName = window.prompt('Como deseja exibir o nome desta conta na Gestão?', currentName);

    if (nextName === null) return;

    const cleanName = String(nextName || '').trim();
    const nextState = Store.getState();

    Store.hydrate({
      ...nextState,
      user: {
        ...(nextState.user || {}),
        name: cleanName,
        email: nextState.user?.email || email || null,
      },
    });

    this.updateSidebarAccountArea();
    await this.saveWorkspaceState(true, { immediate: true });
    showToast(cleanName ? 'Nome da conta salvo!' : 'Nome removido. O app exibirá Usuário conectado.');
  },

  setMobileMenu(open) {
    document.body.classList.toggle('mobile-drawer-open', Boolean(open));

    const button = document.querySelector('[data-action="mobile-menu"]');
    if (button) {
      button.setAttribute('aria-expanded', open ? 'true' : 'false');
      button.innerHTML = open ? '<i class="fas fa-times"></i>' : '<i class="fas fa-bars"></i>';
    }
  },

  closeMobileMenu() {
    this.setMobileMenu(false);
  },

  toggleMobileMenu() {
    this.setMobileMenu(!document.body.classList.contains('mobile-drawer-open'));
  },

  bindStaticEvents() {
    this.sidebarButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const view = button.dataset.nav;
        if (view) { this.navigate(view); this.closeMobileMenu(); }
      });
    });

    this.mobileButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const view = button.dataset.nav;
        if (view) { this.navigate(view); this.closeMobileMenu(); }
      });
    });

    if (this.exportButton) {
      this.exportButton.addEventListener('click', () => {
        this.exportBackup();
      });
    }

    const logoutButton = document.querySelector('[data-action="logout"]');
    if (logoutButton) {
      logoutButton.addEventListener('click', logout);
    }

    const menuButton = document.querySelector('[data-action="mobile-menu"]');
    if (menuButton) {
      menuButton.addEventListener('click', () => this.toggleMobileMenu());
    }

    if (this.mobileBackdrop) {
      this.mobileBackdrop.addEventListener('click', () => this.closeMobileMenu());
    }

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.closeMobileMenu();
    });
  },

  async bootstrap(user) {
    Store.setLoading(true);

    await bootstrapUserWorkspace(user.uid);
    const workspace = await loadWorkspace(user.uid);
    await this.refreshGlobalQuoteSettings();

    const currentState = Store.getState();

    Store.hydrate({
      ...currentState,
      user: {
        ...currentState.user,
        ...(workspace.snapshot?.user || {}),
        id: user.uid,
        name: this.normalizeStoredUserName(
          workspace.snapshot?.user?.name || user.displayName || '',
          user.email || workspace.snapshot?.user?.email || ''
        ),
        email: user.email || workspace.snapshot?.user?.email || null,
      },
      config: workspace.config
        ? {
            ...currentState.config,
            ...this.stripMetaFields(workspace.config),
          }
        : currentState.config,
      stock: workspace.stock || [],
      fixedCosts: workspace.fixedCosts || [],
      equipment: workspace.equipment || [],
      team: workspace.team || [],
      customers: workspace.customers || [],
      quotes: workspace.quotes || [],
      orders: workspace.orders || [],
      productPresets:
        Array.isArray(workspace.productPresets) && workspace.productPresets.length
          ? workspace.productPresets
          : currentState.productPresets,
      lastCalc: workspace.snapshot?.lastCalc || null,
      draftQuoteItems: Array.isArray(workspace.snapshot?.draftQuoteItems) ? workspace.snapshot.draftQuoteItems : currentState.draftQuoteItems,
      ui: {
        ...currentState.ui,
        currentView: APP_CONFIG.defaultView,
        loading: false,
      },
    });

    this.updateSidebarAccountArea();
    this.renderCurrentView();
    showToast('Gestão conectada com sucesso!');
  },

  async refreshGlobalQuoteSettings() {
    try {
      const globalQuoteSettings = await loadGlobalGestaoQuoteSettings();
      if (globalQuoteSettings?.statuses?.length || globalQuoteSettings?.templates) {
        setQuoteStatusSettings(globalQuoteSettings);
      }
    } catch (error) {
      console.warn('Falha ao atualizar mensagens globais de orçamento:', error);
    }
  },

  stripMetaFields(record = {}) {
    const clean = { ...record };
    delete clean.createdAt;
    delete clean.updatedAt;
    delete clean.savedAt;
    return clean;
  },

  async navigate(viewKey) {
    this.closeMobileMenu?.();
    const view = APP_CONFIG.views[viewKey];
    if (!view) return;

    if (view.featureKey && !canAccessView(view.featureKey)) {
      Store.setCurrentView('premium');
      this.renderCurrentView();

      const upgrade = getUpgradeCallout(view.featureKey);
      if (upgrade?.description) {
        showToast(upgrade.description, false);
      }
      return;
    }

    Store.setCurrentView(viewKey);
    Store.clearEditing();
    this.renderCurrentView();

    if (viewKey === 'quotes') {
      this.refreshGlobalQuoteSettings()
        .then(() => {
          if ((Store.getState().ui.currentView || APP_CONFIG.defaultView) === 'quotes') {
            this.renderCurrentView();
          }
        })
        .catch((error) => console.warn('Falha ao atualizar status globais em segundo plano:', error));
    }
  },

  renderCurrentView() {
    const currentView = Store.getState().ui.currentView || APP_CONFIG.defaultView;
    const view = APP_CONFIG.views[currentView] || APP_CONFIG.views[APP_CONFIG.defaultView];

    this.updateHeader(view);
    this.updateNavigationState(view.key);
    this.updateGlobalHourlyRate();

    if (!this.viewContainer) return;

    switch (view.key) {
      case 'dash':
        renderDashboard(this.viewContainer, {
          navigate: (next) => this.navigate(next),
        });
        break;

      case 'stock':
        renderStock(this.viewContainer, {
          navigate: (next) => this.navigate(next),
          saveState: () => this.saveWorkspaceState(),
        });
        break;

      case 'company':
        renderCompany(this.viewContainer, {
          navigate: (next) => this.navigate(next),
          saveState: () => this.saveWorkspaceState(),
        });
        break;

      case 'calc':
        renderCalc(this.viewContainer, {
          navigate: (next) => this.navigate(next),
          saveState: () => this.saveWorkspaceState(),
        });
        break;

      case 'quotes':
        renderQuotes(this.viewContainer, {
          navigate: (next) => this.navigate(next),
          saveState: () => this.saveWorkspaceState(),
        });
        break;

      case 'premium':
        renderPremium(this.viewContainer, {
          navigate: (next) => this.navigate(next),
        });
        break;

      default:
        renderDashboard(this.viewContainer, {
          navigate: (next) => this.navigate(next),
        });
        break;
    }
  },

  updateHeader(view) {
    if (this.viewTitle) {
      this.viewTitle.textContent = view.title || APP_CONFIG.appName;
    }

    if (this.viewSubtitle) {
      this.viewSubtitle.textContent = view.subtitle || '';
    }
  },

  updateNavigationState(activeKey) {
    this.sidebarButtons.forEach((button) => {
      button.classList.toggle('active', button.dataset.nav === activeKey);
    });

    this.mobileButtons.forEach((button) => {
      button.classList.toggle('active', button.dataset.nav === activeKey);
    });
  },

  updateGlobalHourlyRate() {
    const state = Store.getState();

    const hourly = calculateHourlyRate({
      fixedCosts: state.fixedCosts,
      equipment: state.equipment,
      team: state.team,
      config: state.config,
    });

    if (this.globalHourlyRate) {
      this.globalHourlyRate.textContent = formatCurrency(
        hourly.rate,
        state.config.locale,
        state.config.currency
      );
    }
  },

  scheduleWorkspaceSave(snapshot, silent = true) {
    this.pendingWorkspaceSnapshot = snapshot || Store.getState();
    this.pendingWorkspaceSilent = this.pendingWorkspaceSilent && silent;

    clearTimeout(this.workspaceSaveTimer);
    this.workspaceSaveTimer = setTimeout(() => this.flushWorkspaceSaveQueue(), 450);
  },

  async flushWorkspaceSaveQueue() {
    if (this.workspaceSaveInFlight) {
      this.workspaceSaveNeedsRetry = true;
      return;
    }

    const snapshot = this.pendingWorkspaceSnapshot || Store.getState();
    const silent = this.pendingWorkspaceSilent !== false;
    this.pendingWorkspaceSnapshot = null;
    this.pendingWorkspaceSilent = true;
    this.workspaceSaveInFlight = true;

    try {
      await saveWorkspace(snapshot);
      if (!silent) showToast('Dados salvos com sucesso!');
    } catch (error) {
      console.error('Erro ao salvar workspace:', error);
      showToast('Não foi possível salvar seus dados.', false);
    } finally {
      this.workspaceSaveInFlight = false;
      if (this.workspaceSaveNeedsRetry || this.pendingWorkspaceSnapshot) {
        this.workspaceSaveNeedsRetry = false;
        this.scheduleWorkspaceSave(this.pendingWorkspaceSnapshot || Store.getState(), this.pendingWorkspaceSilent);
      }
    }
  },

  async saveWorkspaceState(silent = true, options = {}) {
    const snapshot = Store.getState();

    if (options.immediate) {
      clearTimeout(this.workspaceSaveTimer);
      this.pendingWorkspaceSnapshot = null;
      this.workspaceSaveInFlight = true;
      try {
        await saveWorkspace(snapshot);
        if (!silent) showToast('Dados salvos com sucesso!');
      } catch (error) {
        console.error('Erro ao salvar workspace:', error);
        showToast('Não foi possível salvar seus dados.', false);
      } finally {
        this.workspaceSaveInFlight = false;
      }
      return;
    }

    this.scheduleWorkspaceSave(snapshot, silent);
    return Promise.resolve();
  },


  async importBackup(file) {
    try {
      const text = await file.text();
      const importedState = JSON.parse(text);

      if (!importedState || typeof importedState !== 'object' || Array.isArray(importedState)) {
        showToast('Arquivo de backup inválido.', false);
        return;
      }

      const confirmed = window.confirm(
        'Importar este backup vai substituir os dados atuais deste usuário no app Gestão. Deseja continuar?'
      );

      if (!confirmed) return;

      const currentState = Store.getState();
      const safeState = {
        ...currentState,
        ...importedState,
        user: {
          ...currentState.user,
        },
        ui: {
          ...currentState.ui,
          currentView: currentState.ui.currentView || APP_CONFIG.defaultView,
          loading: false,
        },
      };

      Store.hydrate(safeState);
      await this.saveWorkspaceState(true, { immediate: true });
      this.updateGlobalHourlyRate();
      this.renderCurrentView();
      showToast('Backup importado e salvo com sucesso!');
    } catch (error) {
      console.error('Erro ao importar backup:', error);
      showToast('Não foi possível importar o backup. Verifique se o JSON é válido.', false);
    }
  },

  exportBackup() {
    try {
      const payload = JSON.stringify(Store.getState(), null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = APP_CONFIG.export.backupFileName;
      anchor.click();

      URL.revokeObjectURL(url);
      showToast('Backup exportado com sucesso!');
    } catch (error) {
      console.error(error);
      showToast('Não foi possível exportar o backup.', false);
    }
  },

  renderLoadingState(message = 'Carregando...') {
    if (!this.viewContainer) return;
    if (this.viewTitle) this.viewTitle.textContent = 'Carregando';
    if (this.viewSubtitle) this.viewSubtitle.textContent = 'Aguarde um instante';

    this.viewContainer.innerHTML = `
      <div class="card">
        <div class="card__body empty-state">
          <p style="margin:0;font-weight:700;">${message}</p>
        </div>
      </div>
    `;
  },

  renderFatalState(message) {
    if (this.viewTitle) this.viewTitle.textContent = 'Erro ao carregar';
    if (this.viewSubtitle) this.viewSubtitle.textContent = 'Verifique a configuração';

    if (this.viewContainer) {
      this.viewContainer.innerHTML = `
        <div class="card">
          <div class="card__body empty-state">
            <p style="margin:0 0 .75rem;font-weight:700;">A Gestão não conseguiu iniciar.</p>
            <p style="margin:0;color:rgba(51,51,51,.68);">${message}</p>
          </div>
        </div>
      `;
    }
  },
};

window.GestaoApp = App;
window.addEventListener('DOMContentLoaded', () => App.init());