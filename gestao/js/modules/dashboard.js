
function getCurrentPlanKey() {
  try {
    return (Store.getUser?.()?.plan || 'free').toLowerCase();
  } catch {
    return 'free';
  }
}

function canAccessFeature(feature) {
  const plan = getCurrentPlanKey();

  const rules = {
    conversion: ['essential','professional','premium','admin'],
    insights: ['professional','premium','admin'],
    alerts: ['premium','admin'],
  };

  return (rules[feature] || []).includes(plan);
}

function getUpgradePitch(feature = 'insights') {
  const stats = calculateDashboardStats();
  const openQuotes = safeNumber(stats.statusCounts.created) + safeNumber(stats.statusCounts.sent);
  const activeMoney = Math.max(stats.quoteTotalValue - stats.completedValue, 0);
  const conversion = safeNumber(stats.conversionRate);

  const base = {
    title: 'Desbloqueie decisões melhores',
    text: 'Veja alertas, oportunidades e recomendações para vender com mais controle.',
    targetPlan: 'Profissional',
  };

  if (feature === 'alerts') {
    return {
      title: openQuotes
        ? `${openQuotes} oportunidade(s) podem virar venda`
        : 'Receba alertas comerciais automáticos',
      text: activeMoney
        ? `Há ${formatCurrency(activeMoney)} em valor ainda em jogo. O painel Premium mostra onde agir primeiro.`
        : 'O painel Premium mostra alertas de follow-up, gargalos e oportunidades comerciais antes que elas se percam.',
      targetPlan: 'Premium',
    };
  }

  if (feature === 'insights') {
    return {
      title: stats.quotes.length
        ? `Sua conversão está em ${conversion.toFixed(1)}%`
        : 'Transforme dados em decisão',
      text: stats.quotes.length
        ? 'Desbloqueie o diagnóstico automático para entender o que está funcionando e onde ajustar sua rotina comercial.'
        : 'Assim que seus orçamentos começarem a entrar, o painel interpreta os números e indica próximos passos.',
      targetPlan: 'Profissional',
    };
  }

  return base;
}

function trackUpgradeIntent(feature = 'dashboard') {
  try {
    const key = 'cabana_upgrade_intents';
    const current = JSON.parse(localStorage.getItem(key) || '[]');
    current.push({
      feature,
      plan: getCurrentPlanKey(),
      at: new Date().toISOString(),
    });
    localStorage.setItem(key, JSON.stringify(current.slice(-40)));
  } catch (_) {}
}


function blurBlock(html, feature) {
  if (canAccessFeature(feature)) return html;

  const pitch = getUpgradePitch(feature);

  return `
    <div class="blur-lock blur-lock--premium" data-locked-feature="${feature}">
      <div class="blur-overlay">
        <span class="blur-overlay__tag">Recurso ${pitch.targetPlan}</span>
        <strong>${pitch.title}</strong>
        <span>${pitch.text}</span>
        <button class="upgrade-btn" type="button" data-upgrade-smart="${feature}">
          Desbloquear ${pitch.targetPlan}
        </button>
      </div>
      <div class="blur-content">${html}</div>
    </div>
  `;
}

function calculateDashboardMetrics(quotes = []) {
  const total = quotes.length;
  const approved = quotes.filter(q => getQuoteStatusAnalytics(q.status || 'created').group === 'approved').length;
  const paid = quotes.filter(q => getQuoteStatusAnalytics(q.status || 'created').group === 'paid').length;
  const completed = quotes.filter(q => getQuoteStatusAnalytics(q.status || 'created').countsAsCompleted).length;

  const revenue = quotes
    .reduce((sum, q) => sum + (Number(q.finalPrice || 0) * (Number(getQuoteStatusAnalytics(q.status || 'created').paymentPercent || 0) / 100)), 0);

  const conversion = total > 0 ? (((approved + paid + completed) / total) * 100).toFixed(1) : 0;

  return { total, approved, paid, completed, revenue, conversion };
}

import { Store } from '../store.js';
import { formatCurrency, formatDateTime } from '../ui/formatters.js';
import { createTooltip } from '../ui/tooltip.js';
import { createInfoCard } from '../ui/infocard.js';
import { getHelp } from '../config/help-content.js';
import { calculateHourlyRate } from '../services/pricingservice.js';
import { isFeatureEnabled, openFeatureUpgradeModal, getCurrentPlanDetails, getResourceQuota } from '../services/accessservice.js';
import { getQuoteStatusAnalytics, getQuoteStatusMeta, getQuoteStatusMetaMap } from '../services/quoteservice.js';

const DEFAULT_STATUS_META = {
  created: { label: 'Criados', color: 'var(--brand-primary)', text: 'Orçamentos preparados ou em fase inicial.' },
  sent: { label: 'Enviados', color: '#3182ce', text: 'Propostas já encaminhadas para cliente.' },
  approved: { label: 'Autorizados', color: '#805ad5', text: 'Cliente aprovou e aguarda entrada/produção.' },
  not_approved: { label: 'Não autorizados', color: '#c05621', text: 'Propostas recusadas ou não aprovadas pelo cliente.' },
  cancelled: { label: 'Cancelados', color: '#718096', text: 'Orçamentos encerrados ou cancelados.' },
  paid_50: { label: 'Pago 50%', color: '#d69e2e', text: 'Entrada recebida e produção iniciada.' },
  paid_100: { label: 'Pago 100%', color: '#d69e2e', text: 'Pagamento integral recebido.' },
  produced_unpaid: { label: 'Produzido Não Pago', color: '#c05621', text: 'Pronto, mas ainda não pago integralmente.' },
  produced_paid: { label: 'Produzido Pago', color: '#38a169', text: 'Pronto, pago e aguardando entrega/retirada.' },
  completed: { label: 'Concluídos', color: 'var(--brand-green)', text: 'Pedidos finalizados.' },
};

const STATUS_META = new Proxy(DEFAULT_STATUS_META, {
  get(target, prop) {
    if (typeof prop !== 'string') return target[prop];
    return getQuoteStatusMetaMap()[prop] || target[prop];
  },
  ownKeys() {
    return Reflect.ownKeys({ ...DEFAULT_STATUS_META, ...getQuoteStatusMetaMap() });
  },
  getOwnPropertyDescriptor(target, prop) {
    const map = { ...DEFAULT_STATUS_META, ...getQuoteStatusMetaMap() };
    if (Object.prototype.hasOwnProperty.call(map, prop)) return { enumerable: true, configurable: true };
    return Object.getOwnPropertyDescriptor(target, prop);
  },
});

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function safeNumber(value = 0) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function getQuoteValue(quote = {}) {
  return safeNumber(quote.finalPrice || quote.totalPrice || quote.total || quote.value || 0);
}

function getQuoteFinancialFactor(quote = {}) {
  const analytics = getQuoteStatusAnalytics(getQuoteStatus(quote));
  const percent = Number(analytics.paymentPercent || 0);
  return Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0)) / 100;
}

function getQuoteQuantity(quote = {}) {
  return safeNumber(quote.batch || quote.quantity || quote.totalQuantity || 0);
}

function getQuoteStatus(quote = {}) {
  return quote.status || 'created';
}

function getQuoteDate(quote = {}) {
  return quote.updatedAt || quote.createdAt || quote.date || quote.created || null;
}

function getProductPresetCategory(preset = {}) {
  return String(preset.categoria || preset.category || preset.tipo || 'Sem categoria').trim() || 'Sem categoria';
}

function getStockCategory(item = {}) {
  return String(item.categoria || item.category || item.tipo || 'Sem categoria').trim() || 'Sem categoria';
}


function getQuoteCampaign(quote = {}) {
  return String(
    quote.campaign ||
    quote.campaignName ||
    quote.categoriaCampanha ||
    quote.categoryCampaign ||
    quote.category ||
    quote.categoria ||
    'Sem campanha'
  ).trim() || 'Sem campanha';
}

function getQuoteFinancialValue(quote = {}) {
  return getQuoteValue(quote) * getQuoteFinancialFactor(quote);
}

function isCurrentMonthQuote(quote = {}) {
  const dateValue = getQuoteDate(quote);
  if (!dateValue) return false;
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}

function calculateSmartCommercialStats(quotes = []) {
  const campaigns = new Map();
  let monthReceived = 0;
  let monthFullPotential = 0;
  let partialReceived = 0;
  let partialPending = 0;
  let pendingPaymentValue = 0;
  let productionOpenCount = 0;
  let unpaidReadyCount = 0;
  let paidReadyCount = 0;
  let completedCount = 0;
  let alertCount = 0;
  let receivedCount = 0;

  quotes.forEach((quote) => {
    const analytics = getQuoteStatusAnalytics(getQuoteStatus(quote));
    const fullValue = getQuoteValue(quote);
    const factor = getQuoteFinancialFactor(quote);
    const receivedValue = fullValue * factor;
    const pendingValue = Math.max(fullValue - receivedValue, 0);
    const group = analytics.group || 'open';

    if (isCurrentMonthQuote(quote)) {
      monthReceived += receivedValue;
      monthFullPotential += fullValue;
    }

    if (factor > 0) {
      receivedCount += 1;
      const campaign = getQuoteCampaign(quote);
      const current = campaigns.get(campaign) || { name: campaign, total: 0, count: 0 };
      current.total += receivedValue;
      current.count += 1;
      campaigns.set(campaign, current);
    }

    if (factor > 0 && factor < 1) {
      partialReceived += receivedValue;
      partialPending += pendingValue;
    }

    if (analytics.internalAlert) alertCount += 1;
    if (group === 'produced_unpaid') {
      unpaidReadyCount += 1;
      pendingPaymentValue += fullValue;
    }
    if (group === 'produced_paid') paidReadyCount += 1;
    if (analytics.countsAsCompleted) completedCount += 1;
    if (['approved', 'partial_paid', 'paid', 'produced_unpaid'].includes(group)) productionOpenCount += 1;
  });

  const topCampaigns = [...campaigns.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, 4);

  return {
    monthReceived,
    monthFullPotential,
    partialReceived,
    partialPending,
    pendingPaymentValue,
    productionOpenCount,
    unpaidReadyCount,
    paidReadyCount,
    completedCount,
    alertCount,
    receivedCount,
    topCampaigns,
  };
}

function calculateDashboardStats() {
  const state = Store.getState();
  const stock = safeArray(state.stock);
  const quotes = safeArray(state.quotes);
  const presets = safeArray(state.productPresets);
  const fixedCosts = safeArray(state.fixedCosts);
  const equipment = safeArray(state.equipment);
  const team = safeArray(state.team);
  const draftItems = safeArray(state.draftQuoteItems);

  const totalStock = stock.reduce((sum, item) => {
    return sum + safeNumber(item.custoTotal || item.totalCost || item.valorTotal || item.total || item.unit || item.custoUnitario || 0);
  }, 0);

  const hourly = calculateHourlyRate({
    fixedCosts,
    equipment,
    team,
    config: state.config,
  });

  const quoteTotalValue = quotes.reduce((sum, quote) => sum + getQuoteValue(quote), 0);
  const approvedValue = quotes
    .reduce((sum, quote) => sum + (getQuoteValue(quote) * getQuoteFinancialFactor(quote)), 0);
  const completedValue = quotes
    .filter((quote) => getQuoteStatusAnalytics(getQuoteStatus(quote)).countsAsCompleted)
    .reduce((sum, quote) => sum + (getQuoteValue(quote) * getQuoteFinancialFactor(quote)), 0);

  const statusCounts = Object.keys(STATUS_META).reduce((acc, key) => ({ ...acc, [key]: 0 }), {});
  const statusGroupCounts = { open: 0, sent: 0, approved: 0, paid: 0, completed: 0, lost: 0, received: 0, revenue: 0 };
  quotes.forEach((quote) => {
    const status = getQuoteStatus(quote);
    const analytics = getQuoteStatusAnalytics(status);
    statusCounts[status] = safeNumber(statusCounts[status]) + 1;
    statusGroupCounts[analytics.group] = safeNumber(statusGroupCounts[analytics.group]) + 1;
    if (analytics.countsAsReceived) statusGroupCounts.received += 1;
    if (Number(analytics.paymentPercent || 0) > 0) statusGroupCounts.revenue += 1;
  });

  // Aliases para manter os blocos visuais existentes alimentados pelos status globais do /admin.
  statusCounts.created = statusGroupCounts.open;
  statusCounts.sent = statusGroupCounts.sent;
  statusCounts.approved = statusGroupCounts.approved;
  statusCounts.paid_50 = statusGroupCounts.paid;
  statusCounts.paid_100 = statusGroupCounts.received;
  statusCounts.completed = statusGroupCounts.completed;
  statusCounts.not_approved = statusGroupCounts.lost;
  statusCounts.cancelled = statusGroupCounts.lost;

  const totalQuantityQuoted = quotes.reduce((sum, quote) => sum + getQuoteQuantity(quote), 0);
  const ticketAverage = quotes.length ? quoteTotalValue / quotes.length : 0;
  const conversionRate = quotes.length ? (statusGroupCounts.revenue / quotes.length) * 100 : 0;
  const completionRate = quotes.length ? (statusGroupCounts.completed / quotes.length) * 100 : 0;

  const stockCategories = new Set(stock.map(getStockCategory));
  const presetCategories = new Set(presets.map(getProductPresetCategory));

  const lastQuotes = [...quotes]
    .sort((a, b) => new Date(getQuoteDate(b) || 0).getTime() - new Date(getQuoteDate(a) || 0).getTime())
    .slice(0, 5);

  const commercialSmart = calculateSmartCommercialStats(quotes);

  return {
    state,
    stock,
    quotes,
    presets,
    fixedCosts,
    equipment,
    team,
    draftItems,
    totalStock,
    hourly,
    quoteTotalValue,
    approvedValue,
    completedValue,
    statusCounts,
    totalQuantityQuoted,
    ticketAverage,
    conversionRate,
    completionRate,
    stockCategories: [...stockCategories].filter(Boolean),
    presetCategories: [...presetCategories].filter(Boolean),
    lastQuotes,
    commercialSmart,
  };
}

function renderMetricCard({ eyebrow, title, value, hint, icon = 'fas fa-chart-line', dark = false, help = null, accent = null }) {
  return `
    <div class="card ${dark ? 'card--dark' : ''}">
      <div class="card__body metric-card" style="position:relative;overflow:hidden;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;">
          <div>
            <p class="metric-card__eyebrow" style="${dark ? 'color:rgba(255,255,255,.45);' : ''}">
              ${eyebrow}
              ${help ? createTooltip({ title: help?.title, text: help?.text }) : ''}
            </p>
            <p class="metric-card__value" style="${accent ? `color:${accent};` : ''}">${value}</p>
            <p class="metric-card__hint" style="${dark ? 'color:rgba(255,255,255,.45);' : ''}">${hint}</p>
          </div>
          <div style="width:2.8rem;height:2.8rem;border-radius:1.05rem;display:flex;align-items:center;justify-content:center;background:${dark ? 'rgba(255,255,255,.08)' : 'rgba(205,104,57,.08)'};color:${dark ? 'rgba(255,255,255,.78)' : 'var(--brand-primary)'};flex-shrink:0;">
            <i class="${icon}"></i>
          </div>
        </div>
      </div>
    </div>
  `;
}


function renderG1LaunchPanel(stats) {
  const stockOk = stats.stock.length > 0;
  const companyOk = stats.hourly.totalExpenses > 0 || stats.hourly.rate > 0;
  const quoteOk = stats.quotes.length > 0;
  const approvedOk = stats.approvedValue > 0;
  const progress = [companyOk, stockOk, quoteOk, approvedOk].filter(Boolean).length;

  const steps = [
    { label: 'Configurar operação', done: companyOk, nav: 'company', icon: 'fas fa-building-columns' },
    { label: 'Cadastrar materiais', done: stockOk, nav: 'stock', icon: 'fas fa-boxes-stacked' },
    { label: 'Gerar precificação', done: stats.lastCalc, nav: 'calc', icon: 'fas fa-calculator' },
    { label: 'Enviar orçamento', done: quoteOk, nav: 'quotes', icon: 'fas fa-file-invoice' },
  ];

  return `
    <section class="g1-hero-panel">
      <div class="g1-hero-panel__content">
        <span class="g1-pill"><i class="fas fa-sparkles"></i> Cockpit Comercial G1</span>
        <h2>Seu centro de comando para vender personalizados com lucro.</h2>
        <p>Comece pelo fluxo recomendado: configurar operação, cadastrar materiais, precificar e transformar em orçamento profissional.</p>

        <div class="g1-progress">
          <span>Progresso inicial</span>
          <strong>${progress}/4</strong>
          <div class="g1-progress__bar"><i style="width:${(progress / 4) * 100}%"></i></div>
        </div>
      </div>

      <div class="g1-hero-panel__actions">
        <button type="button" class="btn-primary" data-dashboard-nav="calc"><i class="fas fa-calculator"></i> Precificar agora</button>
        <button type="button" class="btn-secondary" data-dashboard-nav="quotes"><i class="fas fa-file-invoice"></i> Abrir orçamentos</button>
      </div>
    </section>

    <section class="g1-workflow-grid">
      ${steps.map((step, index) => `
        <button class="g1-workflow-card ${step.done ? 'is-done' : ''}" type="button" data-dashboard-nav="${step.nav}">
          <span class="g1-workflow-card__number">${step.done ? '<i class="fas fa-check"></i>' : index + 1}</span>
          <i class="${step.icon}"></i>
          <strong>${step.label}</strong>
          <small>${step.done ? 'Concluído ou iniciado' : 'Próximo passo recomendado'}</small>
        </button>
      `).join('')}
    </section>
  `;
}


function renderMetricCards(stats) {
  const monthlyHelp = getHelp('dashboard', 'monthlyExpense');
  const hourlyHelp = getHelp('dashboard', 'hourlyRate');
  const stockHelp = getHelp('dashboard', 'stockValue');

  return `
    <div class="grid grid-3">
      ${renderMetricCard({
        eyebrow: 'Despesa mensal',
        value: formatCurrency(stats.hourly.totalExpenses),
        hint: 'Fixo + equipe + depreciação',
        icon: 'fas fa-wallet',
        help: monthlyHelp,
      })}

      ${renderMetricCard({
        eyebrow: 'Valor da hora',
        value: formatCurrency(stats.hourly.rate),
        hint: `Base em ${stats.hourly.totalHours}h/mês`,
        icon: 'fas fa-clock',
        accent: 'var(--brand-green)',
        help: hourlyHelp,
      })}

      ${renderMetricCard({
        eyebrow: 'Estoque ativo',
        value: formatCurrency(stats.totalStock),
        hint: `${stats.stock.length} item(ns) • ${stats.stockCategories.length || 0} categoria(s)`,
        icon: 'fas fa-boxes-stacked',
        dark: true,
        help: stockHelp,
      })}
    </div>
  `;
}

function renderCommercialMetrics(stats) {
  return `
    <div class="grid grid-3">
      ${renderMetricCard({
        eyebrow: 'Orçamentos',
        value: String(stats.quotes.length),
        hint: `${stats.totalQuantityQuoted || 0} unidade(s) orçadas`,
        icon: 'fas fa-file-invoice-dollar',
      })}

      ${renderMetricCard({
        eyebrow: 'Valor em propostas',
        value: formatCurrency(stats.quoteTotalValue),
        hint: `Ticket médio: ${formatCurrency(stats.ticketAverage)}`,
        icon: 'fas fa-chart-simple',
        accent: 'var(--brand-primary)',
      })}

      ${renderMetricCard({
        eyebrow: 'Valor aprovado',
        value: formatCurrency(stats.approvedValue),
        hint: `${stats.conversionRate.toFixed(0)}% dos orçamentos avançaram`,
        icon: 'fas fa-circle-check',
        accent: 'var(--brand-green)',
      })}
    </div>
  `;
}


function renderSmartCommercialCommand(stats) {
  const smart = stats.commercialSmart || {};
  const campaignRows = Array.isArray(smart.topCampaigns) && smart.topCampaigns.length
    ? smart.topCampaigns.map((campaign) => `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.8rem .95rem;border-radius:1rem;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1);">
          <span style="font-size:.82rem;color:rgba(255,255,255,.72);font-weight:800;">${campaign.name}</span>
          <strong style="color:#fff;white-space:nowrap;">${formatCurrency(campaign.total)}</strong>
        </div>
      `).join('')
    : '<div style="padding:1rem;border-radius:1rem;background:rgba(255,255,255,.08);color:rgba(255,255,255,.62);font-size:.86rem;line-height:1.55;">Campanhas aparecem aqui quando houver orçamentos pagos ou concluídos.</div>';

  return `
    <section class="card card--dark">
      <div class="card__body" style="display:grid;gap:1.25rem;">
        <div style="display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;">
          <div>
            <p class="metric-card__eyebrow" style="color:rgba(255,255,255,.45);">M3 · Dashboard comercial inteligente</p>
            <h3 class="section-title" style="font-size:1.45rem;color:#fff;margin-bottom:.35rem;">Leitura rápida do dinheiro real</h3>
            <p style="margin:0;color:rgba(255,255,255,.68);line-height:1.65;max-width:760px;">Aqui entram pagamentos parciais e integrais conforme os status financeiros. Orçamentos autorizados ou produzidos sem pagamento viram alerta, mas não inflam o faturamento.</p>
          </div>
          <button class="btn-secondary" type="button" data-dashboard-nav="quotes" style="background:#fff;color:var(--brand-dark);border-color:transparent;white-space:nowrap;">Abrir vendas</button>
        </div>

        <div class="grid grid-3">
          ${renderMetricCard({ eyebrow: 'Recebido no mês', value: formatCurrency(smart.monthReceived || 0), hint: 'Somente status com pagamento reconhecido', icon: 'fas fa-calendar-check', dark: true, accent: 'var(--brand-green)' })}
          ${renderMetricCard({ eyebrow: 'Pagamentos parciais', value: formatCurrency(smart.partialReceived || 0), hint: `Pendente: ${formatCurrency(smart.partialPending || 0)}`, icon: 'fas fa-hand-holding-dollar', dark: true, accent: '#f6ad55' })}
          ${renderMetricCard({ eyebrow: 'Produzido não pago', value: String(smart.unpaidReadyCount || 0), hint: `${formatCurrency(smart.pendingPaymentValue || 0)} aguardando baixa`, icon: 'fas fa-bell', dark: true, accent: '#fc8181' })}
        </div>

        <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(280px,.78fr);gap:1rem;align-items:start;">
          <div class="card" style="background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.1);box-shadow:none;">
            <div class="card__body" style="padding:1rem;display:grid;gap:.8rem;">
              <p class="metric-card__eyebrow" style="color:rgba(255,255,255,.45);">Alertas operacionais</p>
              <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.7rem;">
                <div style="padding:.85rem;border-radius:1rem;background:rgba(255,255,255,.08);"><small style="color:rgba(255,255,255,.5);font-weight:800;">Em produção</small><strong style="display:block;color:#fff;font-size:1.2rem;">${smart.productionOpenCount || 0}</strong></div>
                <div style="padding:.85rem;border-radius:1rem;background:rgba(255,255,255,.08);"><small style="color:rgba(255,255,255,.5);font-weight:800;">Pronto pago</small><strong style="display:block;color:#fff;font-size:1.2rem;">${smart.paidReadyCount || 0}</strong></div>
                <div style="padding:.85rem;border-radius:1rem;background:rgba(255,255,255,.08);"><small style="color:rgba(255,255,255,.5);font-weight:800;">Alertas</small><strong style="display:block;color:#fff;font-size:1.2rem;">${smart.alertCount || 0}</strong></div>
              </div>
            </div>
          </div>

          <div class="card" style="background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.1);box-shadow:none;">
            <div class="card__body" style="padding:1rem;display:grid;gap:.75rem;">
              <p class="metric-card__eyebrow" style="color:rgba(255,255,255,.45);">Campanhas com dinheiro reconhecido</p>
              ${campaignRows}
            </div>
          </div>
        </div>
      </div>
    </section>
  `;
}

function getDashboardDiagnosis(stats) {
  if (!stats.quotes.length) {
    return {
      title: 'Comece gerando os primeiros orçamentos',
      text: 'O painel ganha força quando você registra propostas reais. A partir daí, conversão, ticket médio e valor aprovado começam a contar uma história.',
      tone: 'neutral',
    };
  }

  if (stats.conversionRate >= 50) {
    return {
      title: 'Boa taxa de avanço comercial',
      text: 'Uma parte relevante dos orçamentos está avançando para aprovação, entrada ou conclusão. O próximo passo é acompanhar margem, ticket médio e repetição dos produtos mais vendidos.',
      tone: 'positive',
    };
  }

  if (stats.quoteTotalValue > 0 && stats.approvedValue <= 0) {
    return {
      title: 'Existe demanda, mas ainda sem avanço',
      text: 'Você já tem propostas registradas, mas elas ainda não avançaram para aprovação. Revise follow-up, apresentação do PDF, prazo e uso de cupom estratégico.',
      tone: 'warning',
    };
  }

  return {
    title: 'Painel em construção',
    text: 'Continue registrando orçamento, status e valores. Em pouco tempo o dashboard começa a revelar padrões de venda e pontos de melhoria.',
    tone: 'neutral',
  };
}


function escapeReportHtml(value = '') {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function getReportBusinessName(stats = {}) {
  const config = stats.state?.config || {};
  return String(config.companyName || config.businessName || config.nome || 'Relatório Gerencial').trim() || 'Relatório Gerencial';
}

function getReportDiagnosis(stats = {}) {
  const conversion = safeNumber(stats.conversionRate);
  const openQuotes = safeNumber(stats.statusCounts.created) + safeNumber(stats.statusCounts.sent);

  if (!stats.quotes.length) {
    return {
      title: 'Comece registrando seus orçamentos',
      text: 'Ainda não há dados suficientes para leitura comercial. Salve os primeiros orçamentos para acompanhar conversão, receita prevista e andamento dos pedidos.',
      tone: 'neutral',
    };
  }

  if (conversion >= 40) {
    return {
      title: 'Boa conversão comercial',
      text: 'A taxa de conversão está saudável. O próximo passo é manter o follow-up ativo e acompanhar quais produtos estão gerando maior retorno.',
      tone: 'positive',
    };
  }

  if (openQuotes > 0) {
    return {
      title: 'Existe demanda, mas ainda sem avanço',
      text: 'Há propostas registradas, mas parte delas ainda não avançou. Priorize follow-up, apresentação do PDF e ajuste de oferta quando necessário.',
      tone: 'warning',
    };
  }

  return {
    title: 'Dados em formação',
    text: 'O histórico já começou, mas ainda precisa de mais orçamentos para gerar uma leitura comercial forte.',
    tone: 'neutral',
  };
}

function renderReportStatusRows(stats = {}) {
  const total = Math.max(stats.quotes.length, 1);
  return Object.entries(STATUS_META).map(([key, meta]) => {
    const count = safeNumber(stats.statusCounts[key]);
    const percent = Math.round((count / total) * 100);
    return `
      <tr>
        <td>
          <strong>${escapeReportHtml(meta.label)}</strong>
          <span>${escapeReportHtml(meta.text)}</span>
        </td>
        <td>${count}</td>
        <td>
          <div class="report-bar"><i style="width:${percent}%;background:${meta.color};"></i></div>
          <small>${percent}%</small>
        </td>
      </tr>
    `;
  }).join('');
}

function renderReportLastQuotes(stats = {}) {
  if (!stats.lastQuotes.length) {
    return '<p class="report-muted">Nenhum orçamento recente registrado.</p>';
  }

  return stats.lastQuotes.map((quote) => {
    const status = getQuoteStatus(quote);
    const meta = getQuoteStatusMeta(status) || STATUS_META[status] || { label: status, color: '#999' };
    return `
      <tr>
        <td>
          <strong>${escapeReportHtml(quote.customerName || quote.productName || 'Orçamento')}</strong>
          <span>${escapeReportHtml(quote.productName || 'Sem título')}</span>
        </td>
        <td>${formatCurrency(getQuoteValue(quote))}</td>
        <td><b style="color:${meta.color};">${escapeReportHtml(meta.label)}</b></td>
        <td>${escapeReportHtml(formatDateTime(getQuoteDate(quote) || new Date()))}</td>
      </tr>
    `;
  }).join('');
}

function openDashboardPdfReport(stats) {
  const diagnosis = getReportDiagnosis(stats);
  const businessName = getReportBusinessName(stats);
  const generatedAt = new Date();
  const openQuotes = safeNumber(stats.statusCounts.created) + safeNumber(stats.statusCounts.sent);
  const activeMoney = Math.max(stats.quoteTotalValue - stats.completedValue, 0);
  const approvedAndPaid = safeNumber(stats.statusCounts.approved) + safeNumber(stats.statusCounts.paid_50) + safeNumber(stats.statusCounts.completed);

  const html = `
    <!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8">
        <title>Relatório Gerencial</title>
        <style>
          @page { size: A4; margin: 14mm; }
          * { box-sizing: border-box; }
          body {
            margin: 0;
            background: #f6f0ea;
            color: #2f2f2f;
            font-family: Arial, sans-serif;
          }
          .report {
            max-width: 980px;
            margin: 0 auto;
            background: #fff;
            min-height: 100vh;
            padding: 34px;
          }
          .report-header {
            display: flex;
            justify-content: space-between;
            gap: 24px;
            align-items: flex-start;
            border-bottom: 4px solid #CD6839;
            padding-bottom: 22px;
            margin-bottom: 26px;
          }
          .eyebrow {
            margin: 0 0 8px;
            font-size: 10px;
            text-transform: uppercase;
            letter-spacing: .22em;
            color: #8C9F80;
            font-weight: 800;
          }
          h1, h2, h3 { margin: 0; font-family: Georgia, 'Times New Roman', serif; }
          h1 { font-size: 34px; color: #CD6839; line-height: 1; }
          h2 { font-size: 22px; color: #333; margin-bottom: 12px; }
          h3 { font-size: 17px; color: #333; margin-bottom: 8px; }
          .sub { margin: 8px 0 0; color: #766b64; font-size: 12px; line-height: 1.55; }
          .stamp {
            text-align: right;
            color: #766b64;
            font-size: 11px;
            line-height: 1.5;
          }
          .grid { display: grid; gap: 14px; }
          .grid-4 { grid-template-columns: repeat(4, 1fr); }
          .grid-2 { grid-template-columns: 1fr 1fr; }
          .card {
            border: 1px solid #f0e2d8;
            border-radius: 18px;
            padding: 16px;
            background: #fffaf6;
          }
          .card.dark {
            background: #333;
            color: #fff;
            border-color: #333;
          }
          .metric-label {
            display: block;
            margin-bottom: 6px;
            font-size: 9px;
            text-transform: uppercase;
            letter-spacing: .16em;
            color: #9a7b69;
            font-weight: 800;
          }
          .card.dark .metric-label { color: rgba(255,255,255,.6); }
          .metric-value {
            font-size: 23px;
            font-weight: 900;
            line-height: 1;
          }
          .section {
            margin-top: 22px;
            border: 1px solid #f0e2d8;
            border-radius: 20px;
            padding: 18px;
            background: #fff;
          }
          .diagnosis {
            background: linear-gradient(135deg, #fffaf6, #fff);
            border-left: 5px solid #CD6839;
          }
          .diagnosis.positive { border-left-color: #8C9F80; }
          .diagnosis.warning { border-left-color: #d69e2e; }
          .diagnosis p {
            margin: 0;
            color: #625852;
            font-size: 12px;
            line-height: 1.75;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 11px;
          }
          th {
            text-align: left;
            padding: 10px;
            background: #CD6839;
            color: white;
            text-transform: uppercase;
            letter-spacing: .12em;
            font-size: 9px;
          }
          td {
            padding: 11px 10px;
            border-bottom: 1px solid #f0e2d8;
            vertical-align: top;
          }
          td span, .report-muted {
            display: block;
            margin-top: 4px;
            color: #766b64;
            font-size: 10px;
            line-height: 1.45;
          }
          .report-bar {
            height: 8px;
            border-radius: 999px;
            overflow: hidden;
            background: #f1ece8;
            margin-bottom: 4px;
          }
          .report-bar i {
            display: block;
            height: 100%;
            border-radius: 999px;
          }
          .actions {
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            margin-bottom: 16px;
          }
          .print-btn {
            border: 0;
            background: #CD6839;
            color: white;
            border-radius: 999px;
            padding: 10px 16px;
            font-weight: 800;
            cursor: pointer;
          }
          .footer {
            margin-top: 26px;
            padding-top: 14px;
            border-top: 1px solid #f0e2d8;
            color: #9a7b69;
            font-size: 10px;
            text-align: center;
          }
          @media print {
            body { background: #fff; }
            .report { padding: 0; }
            .actions { display: none; }
            .section, .card { break-inside: avoid; }
          }
        </style>
      </head>
      <body>
        <main class="report">
          <div class="actions">
            <button class="print-btn" onclick="window.print()">Salvar / imprimir PDF</button>
          </div>

          <header class="report-header">
            <div>
              <p class="eyebrow">Relatório gerencial</p>
              <h1>${escapeReportHtml(businessName)}</h1>
              <p class="sub">Leitura executiva dos orçamentos, receita prevista, conversão e andamento comercial.</p>
            </div>
            <div class="stamp">
              <strong>Emitido em ${escapeReportHtml(formatDateTime(generatedAt))}</strong><br>
              Baseado nos dados salvos no painel
            </div>
          </header>

          <section class="grid grid-4">
            <div class="card">
              <span class="metric-label">Orçamentos</span>
              <div class="metric-value">${stats.quotes.length}</div>
            </div>
            <div class="card">
              <span class="metric-label">Conversão</span>
              <div class="metric-value">${stats.conversionRate.toFixed(1)}%</div>
            </div>
            <div class="card">
              <span class="metric-label">Ticket médio</span>
              <div class="metric-value">${formatCurrency(stats.ticketAverage)}</div>
            </div>
            <div class="card dark">
              <span class="metric-label">Valor aprovado</span>
              <div class="metric-value">${formatCurrency(stats.approvedValue)}</div>
            </div>
          </section>

          <section class="section diagnosis ${diagnosis.tone}">
            <p class="eyebrow">Diagnóstico</p>
            <h2>${escapeReportHtml(diagnosis.title)}</h2>
            <p>${escapeReportHtml(diagnosis.text)}</p>
          </section>

          <section class="grid grid-2" style="margin-top:22px;">
            <div class="card">
              <span class="metric-label">Orçamentos em aberto</span>
              <div class="metric-value">${openQuotes}</div>
              <p class="sub">Propostas criadas ou enviadas que ainda precisam de acompanhamento.</p>
            </div>
            <div class="card">
              <span class="metric-label">Valor ainda em jogo</span>
              <div class="metric-value">${formatCurrency(activeMoney)}</div>
              <p class="sub">Soma dos valores que ainda podem virar produção ou venda concluída.</p>
            </div>
          </section>

          <section class="section">
            <p class="eyebrow">Funil comercial</p>
            <h2>Status dos orçamentos</h2>
            <table>
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Qtd.</th>
                  <th>Participação</th>
                </tr>
              </thead>
              <tbody>
                ${renderReportStatusRows(stats)}
              </tbody>
            </table>
          </section>

          <section class="section">
            <p class="eyebrow">Propostas recentes</p>
            <h2>Últimos orçamentos</h2>
            <table>
              <thead>
                <tr>
                  <th>Cliente / Proposta</th>
                  <th>Valor</th>
                  <th>Status</th>
                  <th>Data</th>
                </tr>
              </thead>
              <tbody>
                ${renderReportLastQuotes(stats)}
              </tbody>
            </table>
          </section>

          <section class="section">
            <p class="eyebrow">Leitura rápida</p>
            <h2>Resumo para tomada de decisão</h2>
            <div class="grid grid-2">
              <div>
                <h3>O que observar agora</h3>
                <p class="sub">Acompanhe os orçamentos enviados, responda dúvidas com rapidez e use status para manter o histórico comercial limpo.</p>
              </div>
              <div>
                <h3>Resultado comercial</h3>
                <p class="sub">${approvedAndPaid} orçamento(s) avançaram para autorização, entrada ou conclusão. A receita aprovada registrada é de ${formatCurrency(stats.approvedValue)}.</p>
              </div>
            </div>
          </section>

          <div class="footer">
            Relatório gerado pelo painel de gestão. Personalize sua identidade visual conforme seu plano.
          </div>
        </main>
      </body>
    </html>
  `;

  const popup = window.open('', '_blank', 'width=980,height=760');
  if (!popup) {
    alert('Não foi possível abrir o relatório. Verifique se o navegador bloqueou pop-ups.');
    return;
  }

  popup.document.write(html);
  popup.document.close();
}


function renderExecutiveSummary(stats) {
  const diagnosis = getDashboardDiagnosis(stats);
  const pendingQuotes = Math.max(
    safeNumber(stats.statusCounts.created) + safeNumber(stats.statusCounts.sent),
    0
  );
  const activeMoney = stats.quoteTotalValue - stats.completedValue;
  const toneStyle = diagnosis.tone === 'positive'
    ? 'background:rgba(140,159,128,.13);color:var(--brand-green);'
    : diagnosis.tone === 'warning'
      ? 'background:rgba(214,158,46,.14);color:#9a6b10;'
      : 'background:rgba(205,104,57,.10);color:var(--brand-primary);';

  return `
    <section class="card" style="border:1px solid rgba(205,104,57,.12);background:linear-gradient(135deg,#fff 0%,rgba(253,248,243,.82) 100%);">
      <div class="card__body">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:1.25rem;">
          <div>
            <p class="metric-card__eyebrow">Resumo executivo</p>
            <h3 class="section-title" style="font-size:1.45rem;margin-bottom:.35rem;">Leitura rápida para decisão <button class='btn-secondary' style='margin-left:1rem;' data-export-dashboard>Gerar relatório PDF</button></h3>
            <p class="section-subtitle" style="margin-bottom:0;">Uma visão resumida do que está acontecendo no negócio com base nos dados já cadastrados.</p>
          </div>
          <span style="display:inline-flex;align-items:center;gap:.45rem;padding:.55rem .8rem;border-radius:999px;font-size:.68rem;font-weight:900;text-transform:uppercase;letter-spacing:.14em;${toneStyle}">
            <i class="fas ${diagnosis.tone === 'positive' ? 'fa-arrow-trend-up' : diagnosis.tone === 'warning' ? 'fa-triangle-exclamation' : 'fa-compass'}"></i>
            ${diagnosis.tone === 'positive' ? 'Bom sinal' : diagnosis.tone === 'warning' ? 'Atenção' : 'Diagnóstico'}
          </span>
        </div>

        <div class="grid" style="grid-template-columns:minmax(0,1.05fr) minmax(280px,.95fr);gap:1rem;align-items:stretch;">
          <div class="card card--dashed" style="box-shadow:none;background:#fff;">
            <div class="card__body" style="padding:1rem;">
              <h4 style="margin:0 0 .45rem;font-size:1rem;">${diagnosis.title}</h4>
              <p style="margin:0;font-size:.84rem;line-height:1.7;color:rgba(51,51,51,.68);">${diagnosis.text}</p>
            </div>
          </div>

          <div style="display:grid;gap:.65rem;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.85rem 1rem;border-radius:1rem;background:#fff;border:1px solid rgba(0,0,0,.055);">
              <span style="font-size:.78rem;color:rgba(51,51,51,.62);font-weight:700;">Orçamentos em aberto</span>
              <strong>${pendingQuotes}</strong>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.85rem 1rem;border-radius:1rem;background:#fff;border:1px solid rgba(0,0,0,.055);">
              <span style="font-size:.78rem;color:rgba(51,51,51,.62);font-weight:700;">Valor ainda em jogo</span>
              <strong>${formatCurrency(Math.max(activeMoney, 0))}</strong>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.85rem 1rem;border-radius:1rem;background:#fff;border:1px solid rgba(0,0,0,.055);">
              <span style="font-size:.78rem;color:rgba(51,51,51,.62);font-weight:700;">Conclusão</span>
              <strong>${stats.completionRate.toFixed(0)}%</strong>
            </div>
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderDecisionCards(stats) {
  const cards = [
    {
      icon: 'fa-comments-dollar',
      title: 'Follow-up comercial',
      text: stats.statusCounts.sent > 0
        ? `${stats.statusCounts.sent} orçamento(s) enviado(s) podem receber uma mensagem de acompanhamento.`
        : 'Quando houver orçamentos enviados, acompanhe quais ainda precisam de retorno.',
      view: 'quotes',
    },
    {
      icon: 'fa-tags',
      title: 'Campanhas e cupons',
      text: stats.quotes.length
        ? 'Use cupons em campanhas sazonais e acompanhe se os orçamentos avançam melhor.'
        : 'Depois dos primeiros orçamentos, cupons ajudam a transformar interesse em ação.',
      view: 'quotes',
    },
    {
      icon: 'fa-boxes-stacked',
      title: 'Base de materiais',
      text: stats.stock.length
        ? `${stats.stock.length} material(is) cadastrados sustentam sua precificação.`
        : 'Cadastre materiais para o preço refletir melhor o custo real da produção.',
      view: 'stock',
    },
  ];

  return `
    <section class="card">
      <div class="card__body">
        <div style="display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;margin-bottom:1.25rem;">
          <div>
            <p class="metric-card__eyebrow">Próximas ações</p>
            <h3 class="section-title" style="font-size:1.35rem;">O que observar agora</h3>
            <p class="section-subtitle" style="margin-bottom:0;">Ações sugeridas para transformar dados em rotina comercial.</p>
          </div>
        </div>

        <div class="grid grid-3">
          ${cards.map((card) => `
            <div class="card card--dashed" style="box-shadow:none;background:#fff;">
              <div class="card__body" style="padding:1rem;display:grid;gap:.75rem;">
                <div style="width:2.55rem;height:2.55rem;border-radius:1rem;background:rgba(205,104,57,.1);color:var(--brand-primary);display:flex;align-items:center;justify-content:center;">
                  <i class="fas ${card.icon}"></i>
                </div>
                <div>
                  <h4 style="margin:0 0 .35rem;font-size:.95rem;">${card.title}</h4>
                  <p style="margin:0;font-size:.8rem;line-height:1.62;color:rgba(51,51,51,.64);">${card.text}</p>
                </div>
                <button class="btn-secondary" type="button" data-go-view="${card.view}">Abrir área</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
  `;
}

function renderStatusPipeline(stats) {
  const total = stats.quotes.length || 0;

  return `
    <section class="card">
      <div class="card__body">
        <div style="display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;margin-bottom:1.25rem;">
          <div>
            <h3 class="section-title" style="font-size:1.35rem;">Funil dos orçamentos</h3>
            <p class="section-subtitle" style="margin-bottom:0;">Leitura comercial sem alterar nenhum dado</p>
          </div>
          <button class="btn-secondary" type="button" data-go-view="quotes" style="white-space:nowrap;">Ver orçamentos</button>
        </div>

        <div class="grid" style="gap:.85rem;">
          ${Object.entries(STATUS_META).map(([key, meta]) => {
            const count = safeNumber(stats.statusCounts[key]);
            const percent = total ? (count / total) * 100 : 0;
            return `
              <div style="display:grid;gap:.45rem;">
                <div style="display:flex;justify-content:space-between;gap:1rem;align-items:center;">
                  <div>
                    <p style="margin:0;font-weight:800;">${meta.label}</p>
                    <p style="margin:.15rem 0 0;font-size:.72rem;color:rgba(51,51,51,.56);line-height:1.45;">${meta.text}</p>
                  </div>
                  <strong style="color:${meta.color};font-size:1rem;">${count}</strong>
                </div>
                <div style="height:.55rem;border-radius:999px;background:rgba(0,0,0,.055);overflow:hidden;">
                  <div style="height:100%;width:${Math.min(100, Math.max(0, percent))}%;background:${meta.color};border-radius:999px;"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </section>
  `;
}

function renderBusinessHealth(stats) {
  const hasStock = stats.stock.length > 0;
  const hasCosts = stats.fixedCosts.length > 0 || stats.team.length > 0 || stats.equipment.length > 0;
  const hasPresets = stats.presets.length > 0;
  const hasQuotes = stats.quotes.length > 0;
  const hasDraft = stats.draftItems.length > 0;

  const checks = [
    {
      ok: hasStock,
      title: 'Materiais cadastrados',
      text: hasStock ? `${stats.stock.length} material(is) na base.` : 'Cadastre seus papéis, tintas, fitas e acabamentos.',
      view: 'stock',
    },
    {
      ok: hasCosts,
      title: 'Custos da operação',
      text: hasCosts ? 'Sua estrutura já começou a ser considerada no preço.' : 'Configure despesas, equipamentos e salário para chegar no custo real.',
      view: 'company',
    },
    {
      ok: hasPresets,
      title: 'Produtos cadastrados',
      text: hasPresets ? `${stats.presets.length} produto(s) salvo(s) para usar na precificação.` : 'Crie receitas de produtos para agilizar novos pedidos.',
      view: 'calc',
    },
    {
      ok: hasQuotes,
      title: 'Orçamentos salvos',
      text: hasQuotes ? `${stats.quotes.length} orçamento(s) no histórico.` : 'Transforme uma precificação em proposta para cliente.',
      view: 'quotes',
    },
  ];

  const score = checks.filter((item) => item.ok).length;
  const scoreText = `${score}/${checks.length}`;

  return `
    <section class="card">
      <div class="card__body">
        <div style="display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;margin-bottom:1.25rem;">
          <div>
            <h3 class="section-title" style="font-size:1.35rem;">Saúde da gestão</h3>
            <p class="section-subtitle" style="margin-bottom:0;">O que já está pronto para vender com segurança</p>
          </div>
          <div style="min-width:4.2rem;height:4.2rem;border-radius:1.4rem;background:rgba(140,159,128,.12);color:var(--brand-green);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:1.2rem;">${scoreText}</div>
        </div>

        <div class="list-stack">
          ${checks.map((item) => `
            <div class="list-item" style="align-items:flex-start;">
              <div style="display:flex;gap:.75rem;align-items:flex-start;min-width:0;">
                <span style="width:2rem;height:2rem;border-radius:.8rem;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;background:${item.ok ? 'rgba(140,159,128,.14)' : 'rgba(205,104,57,.1)'};color:${item.ok ? 'var(--brand-green)' : 'var(--brand-primary)'};">
                  <i class="fas ${item.ok ? 'fa-check' : 'fa-arrow-right'}"></i>
                </span>
                <div>
                  <p class="list-item__title">${item.title}</p>
                  <p style="margin:.25rem 0 0;font-size:.78rem;line-height:1.55;color:rgba(51,51,51,.62);">${item.text}</p>
                </div>
              </div>
              <button class="btn-secondary" type="button" data-go-view="${item.view}">${item.ok ? 'Abrir' : 'Resolver'}</button>
            </div>
          `).join('')}
        </div>

        ${hasDraft ? `
          <div class="info-box" style="margin-top:1rem;">
            Você tem ${stats.draftItems.length} item(ns) no carrinho da precificação aguardando virar orçamento.
          </div>
        ` : ''}
      </div>
    </section>
  `;
}

function renderLastQuotes(stats) {
  if (!stats.lastQuotes.length) {
    return `
      <section class="card">
        <div class="card__body empty-state" style="text-align:left;">
          <h3 class="section-title" style="font-size:1.35rem;">Últimos orçamentos</h3>
          <p style="margin:.5rem 0 1rem;color:rgba(51,51,51,.58);line-height:1.6;">Ainda não há propostas salvas. Quando você salvar orçamentos, eles aparecerão aqui como uma visão rápida.</p>
          <button class="btn-main" type="button" data-go-view="calc">Criar precificação</button>
        </div>
      </section>
    `;
  }

  return `
    <section class="card">
      <div class="card__body">
        <div style="display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;margin-bottom:1.25rem;">
          <div>
            <h3 class="section-title" style="font-size:1.35rem;">Últimos orçamentos</h3>
            <p class="section-subtitle" style="margin-bottom:0;">Acompanhamento rápido das propostas recentes</p>
          </div>
          <button class="btn-secondary" type="button" data-go-view="quotes" style="white-space:nowrap;">Abrir lista</button>
        </div>

        <div class="list-stack">
          ${stats.lastQuotes.map((quote) => {
            const status = getQuoteStatus(quote);
            const meta = getQuoteStatusMeta(status) || STATUS_META[status] || STATUS_META.created;
            const customer = quote.customerName || 'Cliente não informado';
            const title = quote.productName || 'Orçamento Cabana Criativa';
            return `
              <div class="list-item" style="align-items:flex-start;">
                <div style="min-width:0;">
                  <p class="list-item__title">${customer}</p>
                  <p style="margin:.22rem 0 0;font-size:.78rem;line-height:1.5;color:rgba(51,51,51,.62);">${title}</p>
                  <p class="list-item__meta">${formatDateTime(getQuoteDate(quote)) || 'Sem data'} • ${quote.batch || 1} un.</p>
                </div>
                <div style="text-align:right;display:grid;gap:.4rem;justify-items:end;">
                  <strong>${formatCurrency(getQuoteValue(quote))}</strong>
                  <span style="display:inline-flex;border-radius:999px;padding:.35rem .55rem;background:rgba(140,159,128,.12);color:${meta.color};font-size:.62rem;font-weight:900;text-transform:uppercase;letter-spacing:.12em;">${meta.label}</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </section>
  `;
}

function renderAssetsOverview(stats) {
  const stockTop = [...stats.stock]
    .sort((a, b) => safeNumber(b.custoTotal || b.totalCost || b.valorTotal || b.total || b.unit || 0) - safeNumber(a.custoTotal || a.totalCost || a.valorTotal || a.total || a.unit || 0))
    .slice(0, 4);

  return `
    <section class="card">
      <div class="card__body">
        <div style="display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;margin-bottom:1.25rem;">
          <div>
            <h3 class="section-title" style="font-size:1.35rem;">Base operacional</h3>
            <p class="section-subtitle" style="margin-bottom:0;">Materiais, produtos e estrutura cadastrada</p>
          </div>
          <button class="btn-secondary" type="button" data-go-view="stock" style="white-space:nowrap;">Materiais</button>
        </div>

        <div class="grid grid-3" style="margin-bottom:1rem;">
          <div class="card card--dashed" style="box-shadow:none;">
            <div class="card__body" style="padding:1rem;">
              <p class="metric-card__eyebrow">Produtos</p>
              <p class="table__title" style="font-size:1.15rem;">${stats.presets.length}</p>
              <p class="table__meta">${stats.presetCategories.length} categoria(s)</p>
            </div>
          </div>
          <div class="card card--dashed" style="box-shadow:none;">
            <div class="card__body" style="padding:1rem;">
              <p class="metric-card__eyebrow">Materiais</p>
              <p class="table__title" style="font-size:1.15rem;">${stats.stock.length}</p>
              <p class="table__meta">${stats.stockCategories.length} categoria(s)</p>
            </div>
          </div>
          <div class="card card--dashed" style="box-shadow:none;">
            <div class="card__body" style="padding:1rem;">
              <p class="metric-card__eyebrow">Equipe</p>
              <p class="table__title" style="font-size:1.15rem;">${stats.team.length}</p>
              <p class="table__meta">Cadastro de salários</p>
            </div>
          </div>
        </div>

        ${stockTop.length ? `
          <div class="list-stack">
            ${stockTop.map((item) => `
              <div class="list-item">
                <div>
                  <p class="list-item__title">${item.nome || item.name || 'Material'}</p>
                  <p class="list-item__meta">${getStockCategory(item)}</p>
                </div>
                <strong>${formatCurrency(item.custoTotal || item.totalCost || item.valorTotal || item.total || item.unit || item.custoUnitario || 0)}</strong>
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="empty-state" style="padding:1.5rem;text-align:left;">
            <p style="margin:0;font-weight:800;">Nenhum material cadastrado ainda.</p>
            <p style="margin:.35rem 0 0;color:rgba(51,51,51,.58);">Cadastre os insumos para o painel começar a refletir melhor a operação.</p>
          </div>
        `}
      </div>
    </section>
  `;
}

function renderGuidanceCards() {
  return `
    <div class="grid grid-3">
      ${createInfoCard({
        eyebrow: 'IMPORTANTE',
        title: 'Dashboard é leitura, não cálculo',
        text: 'Esta tela apenas interpreta dados já salvos no app. Nenhuma regra de precificação, orçamento ou PDF foi alterada.',
        variant: 'highlight',
      })}

      ${createInfoCard({
        eyebrow: 'GESTÃO COMERCIAL',
        title: 'Olhe funil e valor aprovado',
        text: 'O total de propostas mostra intenção de venda; o valor aprovado mostra o que realmente avançou para produção.',
        variant: 'default',
      })}

      ${createInfoCard({
        eyebrow: 'PRÓXIMO NÍVEL',
        title: 'Use como painel de decisão',
        text: 'Depois de alguns orçamentos reais, ticket médio e conversão ajudam a decidir margem, kits e metas de produção.',
        variant: 'warning',
      })}
    </div>
  `;
}

function bindDashboardEvents(container, navigate) {
  container.querySelector('[data-export-dashboard]')?.addEventListener('click', () => {
    openDashboardPdfReport(calculateDashboardStats());
  });

  container.querySelectorAll('[data-upgrade-smart]').forEach((button) => {
    button.addEventListener('click', () => {
      openUpgradeModal(button.getAttribute('data-upgrade-smart') || 'insights');
    });
  });

  container.querySelectorAll('[data-go-view], [data-dashboard-nav]').forEach((button) => {
    button.addEventListener('click', () => {
      const nextView = button.getAttribute('data-go-view') || button.getAttribute('data-dashboard-nav');
      if (nextView && typeof navigate === 'function') navigate(nextView);
    });
  });
}

function renderFreeDashboard(stats) {
  const plan = getCurrentPlanDetails();
  const materialQuota = getResourceQuota('materials');
  const presetQuota = getResourceQuota('presets');
  const quoteQuota = getResourceQuota('quotes');

  return `
    <div class="grid" style="gap:2rem;">
      <section class="card card--dark">
        <div class="card__body" style="display:grid;gap:1rem;">
          <div style="display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;">
            <div>
              <p class="metric-card__eyebrow" style="color:rgba(255,255,255,.48);">${plan.label}</p>
              <h3 class="section-title" style="font-size:1.65rem;color:#fff;margin-bottom:.45rem;">Resumo inicial da sua gestão</h3>
              <p style="margin:0;color:rgba(255,255,255,.68);line-height:1.65;max-width:760px;">No plano Free você consegue testar o método, cadastrar os primeiros materiais, montar produtos e salvar alguns orçamentos. O dashboard gerencial completo fica liberado no Profissional.</p>
            </div>
            <button class="btn-main" type="button" data-upgrade-dashboard style="white-space:nowrap;background:#fff;color:var(--brand-dark);box-shadow:none;">Desbloquear painel completo</button>
          </div>
        </div>
      </section>

      ${renderG1LaunchPanel(stats)}
      ${renderMetricCards(stats)}

      <section class="card">
        <div class="card__body">
          <div style="display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;margin-bottom:1.25rem;">
            <div>
              <h3 class="section-title" style="font-size:1.35rem;">Uso do plano Free</h3>
              <p class="section-subtitle" style="margin-bottom:0;">Limites reais aplicados na hora da criação</p>
            </div>
            <button class="btn-secondary" type="button" data-go-view="premium">Ver planos</button>
          </div>
          <div class="grid grid-3">
            ${renderQuotaCard('Materiais', materialQuota)}
            ${renderQuotaCard('Produtos', presetQuota)}
            ${renderQuotaCard('Orçamentos', quoteQuota)}
          </div>
        </div>
      </section>

      <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(320px,.85fr);align-items:start;gap:1.5rem;">
        ${renderBusinessHealth(stats)}
        ${renderLockedDashboardCard()}
      </div>
    </div>
  `;
}

function renderQuotaCard(title, quota) {
  const used = quota.used || 0;
  const limitText = quota.unlimited ? 'Ilimitado' : quota.limit;
  const percent = quota.unlimited || !quota.limit ? 0 : Math.min(100, Math.round((used / quota.limit) * 100));
  return `
    <div class="card card--dashed" style="box-shadow:none;">
      <div class="card__body" style="padding:1rem;">
        <p class="metric-card__eyebrow">${title}</p>
        <p class="table__title" style="font-size:1.15rem;">${used} / ${limitText}</p>
        <div style="height:.55rem;border-radius:999px;background:rgba(0,0,0,.06);overflow:hidden;margin-top:.75rem;">
          <div style="height:100%;width:${percent}%;background:var(--brand-primary);border-radius:999px;"></div>
        </div>
      </div>
    </div>
  `;
}

function renderLockedDashboardCard() {
  return `
    <section class="card">
      <div class="card__body" style="display:grid;gap:1rem;">
        <div style="width:3rem;height:3rem;border-radius:1.15rem;background:rgba(205,104,57,.1);color:var(--brand-primary);display:flex;align-items:center;justify-content:center;font-size:1.15rem;"><i class="fas fa-lock"></i></div>
        <div>
          <h3 class="section-title" style="font-size:1.35rem;">Dashboard gerencial bloqueado</h3>
          <p style="margin:.35rem 0 0;font-size:.86rem;line-height:1.65;color:rgba(51,51,51,.68);">Funil comercial, ticket médio, valor aprovado, histórico ampliado e leitura de decisão ficam disponíveis no plano Profissional.</p>
        </div>
        <button class="btn-main" type="button" data-upgrade-dashboard>Conhecer Profissional</button>
      </div>
    </section>
  `;
}



function getQuoteFinancialSnapshot(quote = {}) {
  const items = safeArray(quote.items || quote.products || quote.quoteItems);
  const factor = getQuoteFinancialFactor(quote);
  const fullTotal = getQuoteValue(quote);
  const recognized = fullTotal * factor;

  const itemSum = (fields = []) => items.reduce((sum, item) => {
    const breakdown = item.breakdown || item.priceBreakdown || item.financial || {};
    const direct = fields.reduce((value, field) => value || safeNumber(item[field]), 0);
    const nested = fields.reduce((value, field) => value || safeNumber(breakdown[field]), 0);
    return sum + (direct || nested || 0);
  }, 0);

  const quoteField = (fields = []) => fields.reduce((value, field) => value || safeNumber(quote[field]), 0);

  const materialsFull = quoteField(['materials', 'materialCost', 'materialsCost', 'insumos', 'stockCost']) || itemSum(['materialCost', 'materialsCost', 'regularMaterialCostWithWaste', 'inkMaterialCost']);
  const operationalFull = quoteField(['operational', 'operationalCost', 'operationCost']) || itemSum(['operationalCost', 'operationCost']);
  const laborFull = quoteField(['labor', 'laborCost', 'salaryCost', 'maoDeObra']) || itemSum(['laborCost', 'salaryCost']);
  const estimatedCostFull = quoteField(['estimatedCost', 'totalCost', 'cost', 'custoTotal']) || (materialsFull + operationalFull + laborFull);
  const manualPositiveFull = quoteField(['manualAdjustmentPositive', 'operationalExtra', 'commercialIncrease']);
  const manualNegativeFull = quoteField(['manualAdjustmentNegative', 'discountValue', 'commercialDiscount']);
  const costFactor = factor || 0;
  const materials = materialsFull * costFactor;
  const operational = operationalFull * costFactor;
  const labor = laborFull * costFactor;
  const estimatedCost = estimatedCostFull * costFactor;
  const profit = recognized - estimatedCost;
  const margin = recognized > 0 ? (profit / recognized) * 100 : 0;

  return {
    factor,
    fullTotal,
    recognized,
    pending: Math.max(fullTotal - recognized, 0),
    materials,
    operational,
    labor,
    estimatedCost,
    profit,
    margin,
    manualPositive: manualPositiveFull * costFactor,
    manualNegative: manualNegativeFull * costFactor,
  };
}

function getMonthKey(date) {
  const d = date instanceof Date ? date : new Date(date || Date.now());
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthLabelFromKey(key) {
  const [year, month] = String(key).split('-').map(Number);
  if (!year || !month) return key;
  return new Date(year, month - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
}

function getLastMonthKeys(count = 6) {
  const now = new Date();
  return Array.from({ length: count }).map((_, index) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (count - index - 1), 1);
    return getMonthKey(d);
  });
}

function calculateCockpitAnalytics(stats = {}) {
  const quotes = safeArray(stats.quotes);
  const months = getLastMonthKeys(6).map((key) => ({ key, label: getMonthLabelFromKey(key), recognized: 0, potential: 0, profit: 0, count: 0 }));
  const monthMap = new Map(months.map((month) => [month.key, month]));
  const statusMap = new Map();
  const campaignMap = new Map();
  const productMap = new Map();
  const alerts = [];
  const totals = {
    recognized: 0,
    potential: 0,
    pending: 0,
    materials: 0,
    operational: 0,
    labor: 0,
    cost: 0,
    profit: 0,
    partialReceived: 0,
    partialPending: 0,
    openAuthorized: 0,
    readyUnpaid: 0,
    paidReady: 0,
    completed: 0,
    recognizedQuotes: 0,
  };

  quotes.forEach((quote) => {
    const status = getQuoteStatus(quote);
    const meta = getQuoteStatusMeta(status) || STATUS_META[status] || { label: status, color: 'var(--brand-primary)', text: '' };
    const analytics = getQuoteStatusAnalytics(status);
    const snap = getQuoteFinancialSnapshot(quote);
    const dateKey = getMonthKey(getQuoteDate(quote));
    const campaign = getQuoteCampaign(quote);
    const title = quote.productName || quote.title || quote.quoteTitle || 'Orçamento';

    totals.recognized += snap.recognized;
    totals.potential += snap.fullTotal;
    totals.pending += snap.pending;
    totals.materials += snap.materials;
    totals.operational += snap.operational;
    totals.labor += snap.labor;
    totals.cost += snap.estimatedCost;
    totals.profit += snap.profit;
    if (snap.factor > 0) totals.recognizedQuotes += 1;
    if (snap.factor > 0 && snap.factor < 1) {
      totals.partialReceived += snap.recognized;
      totals.partialPending += snap.pending;
    }
    if (analytics.group === 'approved') totals.openAuthorized += 1;
    if (analytics.group === 'produced_unpaid') totals.readyUnpaid += 1;
    if (analytics.group === 'produced_paid') totals.paidReady += 1;
    if (analytics.countsAsCompleted) totals.completed += 1;

    if (monthMap.has(dateKey)) {
      const month = monthMap.get(dateKey);
      month.recognized += snap.recognized;
      month.potential += snap.fullTotal;
      month.profit += snap.profit;
      month.count += 1;
    }

    const statusRow = statusMap.get(status) || { key: status, label: meta.label, color: meta.color, count: 0, recognized: 0, potential: 0 };
    statusRow.count += 1;
    statusRow.recognized += snap.recognized;
    statusRow.potential += snap.fullTotal;
    statusMap.set(status, statusRow);

    const camp = campaignMap.get(campaign) || { name: campaign, count: 0, recognized: 0, potential: 0, profit: 0 };
    camp.count += 1;
    camp.recognized += snap.recognized;
    camp.potential += snap.fullTotal;
    camp.profit += snap.profit;
    campaignMap.set(campaign, camp);

    const prod = productMap.get(title) || { name: title, count: 0, recognized: 0, profit: 0 };
    prod.count += 1;
    prod.recognized += snap.recognized;
    prod.profit += snap.profit;
    productMap.set(title, prod);

    if (analytics.group === 'produced_unpaid') {
      alerts.push({ tone: 'danger', title: 'Pedido pronto sem pagamento', text: `${quote.customerName || 'Cliente'} · ${formatCurrency(snap.fullTotal)} aguardando baixa.`, view: 'quotes' });
    } else if (analytics.group === 'approved') {
      alerts.push({ tone: 'warning', title: 'Autorizado sem entrada', text: `${quote.customerName || 'Cliente'} autorizou, mas ainda não gerou receita reconhecida.`, view: 'quotes' });
    } else if (snap.factor > 0 && snap.factor < 1) {
      alerts.push({ tone: 'warning', title: 'Pagamento parcial', text: `${quote.customerName || 'Cliente'} pagou parcialmente. Falta ${formatCurrency(snap.pending)}.`, view: 'quotes' });
    } else if (snap.recognized > 0 && snap.margin < 25) {
      alerts.push({ tone: 'danger', title: 'Margem baixa', text: `${title} ficou com margem estimada de ${snap.margin.toFixed(1)}%.`, view: 'quotes' });
    }
  });

  const currentKey = getMonthKey(new Date());
  const lastMonthDate = new Date();
  lastMonthDate.setMonth(lastMonthDate.getMonth() - 1);
  const previousKey = getMonthKey(lastMonthDate);
  const currentMonth = monthMap.get(currentKey) || { recognized: 0, profit: 0, count: 0 };
  const previousMonth = monthMap.get(previousKey) || { recognized: 0, profit: 0, count: 0 };
  const growth = previousMonth.recognized > 0 ? ((currentMonth.recognized - previousMonth.recognized) / previousMonth.recognized) * 100 : (currentMonth.recognized > 0 ? 100 : 0);
  const margin = totals.recognized > 0 ? (totals.profit / totals.recognized) * 100 : 0;
  const ticket = totals.recognizedQuotes > 0 ? totals.recognized / totals.recognizedQuotes : 0;
  const maxMonth = Math.max(...months.map((m) => Math.max(m.recognized, m.profit, 0)), 1);

  const statusRows = [...statusMap.values()].sort((a, b) => b.count - a.count);
  const campaigns = [...campaignMap.values()].sort((a, b) => b.recognized - a.recognized).slice(0, 5);
  const products = [...productMap.values()].sort((a, b) => b.recognized - a.recognized).slice(0, 5);

  const insight = (() => {
    if (!quotes.length) return { tone: 'neutral', title: 'Comece registrando orçamentos reais', text: 'O cockpit fica mais inteligente quando há dados de status, pagamento e campanha.' };
    if (totals.readyUnpaid > 0) return { tone: 'danger', title: 'Dinheiro parado em pedido pronto', text: `Existem ${totals.readyUnpaid} pedido(s) produzidos sem pagamento integral. Priorize cobrança antes de aceitar novas demandas.` };
    if (totals.partialPending > 0) return { tone: 'warning', title: 'Pagamentos parciais pedem acompanhamento', text: `Há ${formatCurrency(totals.partialPending)} pendente em pedidos com sinal. Use mensagens de status para fechar o valor.` };
    if (margin < 30 && totals.recognized > 0) return { tone: 'warning', title: 'Margem apertada', text: `Sua margem média está em ${margin.toFixed(1)}%. Reveja produtos com muito tempo, material caro ou desconto alto.` };
    return { tone: 'success', title: 'Operação comercial saudável', text: 'Receitas, custos e status estão formando uma leitura gerencial consistente. Continue mantendo os status atualizados.' };
  })();

  return {
    months,
    maxMonth,
    statusRows,
    campaigns,
    products,
    alerts: alerts.slice(0, 6),
    totals,
    growth,
    margin,
    ticket,
    currentMonth,
    previousMonth,
    insight,
  };
}

function renderCockpitKpi({ label, value, hint, icon, tone = 'default' }) {
  return `
    <article class="cockpit-kpi cockpit-kpi--${tone}">
      <span class="cockpit-kpi__icon"><i class="fas ${icon}"></i></span>
      <div>
        <small>${label}</small>
        <strong>${value}</strong>
        <em>${hint}</em>
      </div>
    </article>
  `;
}

function renderMiniBars(rows = [], { valueKey = 'recognized', labelKey = 'label', max = null, money = false } = {}) {
  const safeRows = rows.length ? rows : [];
  const computedMax = max || Math.max(...safeRows.map((row) => Math.abs(safeNumber(row[valueKey]))), 1);
  if (!safeRows.length) {
    return `<div class="cockpit-empty">Ainda não há dados suficientes para este gráfico.</div>`;
  }
  return safeRows.map((row) => {
    const value = safeNumber(row[valueKey]);
    const width = Math.max(4, Math.min(100, (Math.abs(value) / computedMax) * 100));
    return `
      <div class="cockpit-bar-row">
        <div class="cockpit-bar-row__head"><span>${row[labelKey] || row.name || 'Item'}</span><strong>${money ? formatCurrency(value) : value}</strong></div>
        <div class="cockpit-bar"><i style="width:${width}%;${row.color ? `background:${row.color};` : ''}"></i></div>
      </div>
    `;
  }).join('');
}

function renderMonthlyChart(analytics) {
  return `
    <div class="cockpit-chart cockpit-chart--monthly">
      <div class="cockpit-chart__head">
        <div><small>Evolução mensal</small><strong>Receita reconhecida x lucro</strong></div>
        <span>${analytics.growth >= 0 ? '+' : ''}${analytics.growth.toFixed(1)}%</span>
      </div>
      <div class="cockpit-month-bars">
        ${analytics.months.map((month) => {
          const revenueHeight = Math.max(4, (safeNumber(month.recognized) / analytics.maxMonth) * 100);
          const profitHeight = Math.max(4, (Math.max(safeNumber(month.profit), 0) / analytics.maxMonth) * 100);
          return `
            <div class="cockpit-month">
              <div class="cockpit-month__bars">
                <i class="cockpit-month__revenue" style="height:${revenueHeight}%"></i>
                <i class="cockpit-month__profit" style="height:${profitHeight}%"></i>
              </div>
              <span>${month.label}</span>
            </div>
          `;
        }).join('')}
      </div>
      <div class="cockpit-legend"><span><i></i>Receita</span><span><i class="profit"></i>Lucro</span></div>
    </div>
  `;
}

function renderFinanceComposition(analytics) {
  const total = Math.max(analytics.totals.recognized, 1);
  const parts = [
    { label: 'Insumos', value: analytics.totals.materials, icon: 'fa-box', cls: 'materials' },
    { label: 'Operação', value: analytics.totals.operational, icon: 'fa-industry', cls: 'operation' },
    { label: 'Salários', value: analytics.totals.labor, icon: 'fa-user-clock', cls: 'labor' },
    { label: 'Lucro', value: analytics.totals.profit, icon: 'fa-chart-line', cls: 'profit' },
  ];
  return `
    <div class="cockpit-chart cockpit-chart--composition">
      <div class="cockpit-chart__head"><div><small>Composição financeira</small><strong>De onde o dinheiro está saindo</strong></div></div>
      <div class="cockpit-stack">
        ${parts.map((part) => `<i class="${part.cls}" style="width:${Math.max(3, (Math.max(part.value, 0) / total) * 100)}%"></i>`).join('')}
      </div>
      <div class="cockpit-composition-list">
        ${parts.map((part) => `
          <div><span><i class="fas ${part.icon}"></i>${part.label}</span><strong>${formatCurrency(part.value)}</strong></div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderSmartAlertsPanel(analytics) {
  const alerts = analytics.alerts.length ? analytics.alerts : [analytics.insight];
  return `
    <section class="cockpit-panel cockpit-panel--alerts">
      <div class="cockpit-section-head">
        <div><small>Alertas inteligentes</small><h3>O que exige ação agora</h3></div>
        <button class="btn-secondary" type="button" data-go-view="quotes">Abrir orçamentos</button>
      </div>
      <div class="cockpit-alert-list">
        ${alerts.map((alert) => `
          <article class="cockpit-alert cockpit-alert--${alert.tone || 'neutral'}">
            <i class="fas ${(alert.tone === 'danger') ? 'fa-triangle-exclamation' : (alert.tone === 'success') ? 'fa-circle-check' : 'fa-bell'}"></i>
            <div><strong>${alert.title}</strong><span>${alert.text}</span></div>
          </article>
        `).join('')}
      </div>
    </section>
  `;
}

function renderCampaignDecisionPanel(analytics) {
  return `
    <section class="cockpit-panel">
      <div class="cockpit-section-head">
        <div><small>Campanhas</small><h3>O que está rendendo</h3></div>
        <button class="btn-secondary" type="button" data-go-view="quotes">Filtrar vendas</button>
      </div>
      ${analytics.campaigns.length ? `
        <div class="cockpit-table">
          ${analytics.campaigns.map((campaign) => `
            <div class="cockpit-table-row">
              <div><strong>${campaign.name}</strong><span>${campaign.count} orçamento(s) · margem ${campaign.recognized ? ((campaign.profit / campaign.recognized) * 100).toFixed(1) : '0.0'}%</span></div>
              <b>${formatCurrency(campaign.recognized)}</b>
            </div>
          `).join('')}
        </div>
      ` : `<div class="cockpit-empty">Use campanhas nos orçamentos para entender datas sazonais como Dia das Mães, Natal e Páscoa.</div>`}
    </section>
  `;
}

function renderProductsDecisionPanel(analytics) {
  return `
    <section class="cockpit-panel">
      <div class="cockpit-section-head">
        <div><small>Produtos</small><h3>Mais fortes no histórico</h3></div>
        <button class="btn-secondary" type="button" data-go-view="calc">Precificar</button>
      </div>
      ${analytics.products.length ? renderMiniBars(analytics.products, { valueKey: 'recognized', labelKey: 'name', money: true }) : `<div class="cockpit-empty">Quando houver produtos em orçamentos pagos, eles aparecem aqui por resultado.</div>`}
    </section>
  `;
}

function renderCockpitReportCard() {
  return `
    <section class="cockpit-report-card">
      <div>
        <small>Relatório único</small>
        <strong>Imprimir análise comercial</strong>
        <span>Um único PDF com KPIs, funil, campanhas, alertas e leitura executiva.</span>
      </div>
      <button class="btn-main" type="button" data-export-dashboard><i class="fas fa-file-pdf"></i> Gerar PDF</button>
    </section>
  `;
}

function renderCockpitExecutiveDashboard(stats) {
  const analytics = calculateCockpitAnalytics(stats);
  return `
    <div class="cockpit-dashboard">
      <section class="cockpit-hero">
        <div>
          <span class="cockpit-tag">Cockpit comercial inteligente</span>
          <h2>Painel de decisão da Cabana</h2>
          <p>Receita reconhecida, lucro, status financeiros, campanhas e alertas em uma leitura limpa para agir rápido.</p>
        </div>
        <div class="cockpit-hero__insight cockpit-hero__insight--${analytics.insight.tone}">
          <small>Leitura automática</small>
          <strong>${analytics.insight.title}</strong>
          <span>${analytics.insight.text}</span>
        </div>
      </section>

      <section class="cockpit-kpi-grid">
        ${renderCockpitKpi({ label: 'Receita reconhecida', value: formatCurrency(analytics.totals.recognized), hint: 'Somente status com impacto financeiro', icon: 'fa-sack-dollar', tone: 'green' })}
        ${renderCockpitKpi({ label: 'Lucro estimado', value: formatCurrency(analytics.totals.profit), hint: `Margem média ${analytics.margin.toFixed(1)}%`, icon: 'fa-chart-line', tone: analytics.margin >= 35 ? 'green' : 'orange' })}
        ${renderCockpitKpi({ label: 'Ticket médio', value: formatCurrency(analytics.ticket), hint: `${analytics.totals.recognizedQuotes} pedido(s) reconhecidos`, icon: 'fa-receipt', tone: 'default' })}
        ${renderCockpitKpi({ label: 'Pendente financeiro', value: formatCurrency(analytics.totals.pending), hint: `${analytics.totals.readyUnpaid} pronto(s) não pago(s)`, icon: 'fa-bell', tone: analytics.totals.pending > 0 ? 'red' : 'default' })}
      </section>

      <section class="cockpit-grid-main">
        ${renderMonthlyChart(analytics)}
        ${renderFinanceComposition(analytics)}
      </section>

      <section class="cockpit-grid-main cockpit-grid-main--wide-left">
        <div class="cockpit-chart">
          <div class="cockpit-chart__head"><div><small>Funil financeiro</small><strong>Status dos orçamentos</strong></div></div>
          ${renderMiniBars(analytics.statusRows, { valueKey: 'count', labelKey: 'label', money: false })}
        </div>
        ${renderSmartAlertsPanel(analytics)}
      </section>

      <section class="cockpit-grid-main">
        ${renderCampaignDecisionPanel(analytics)}
        ${renderProductsDecisionPanel(analytics)}
      </section>

      ${renderCockpitReportCard()}
    </div>
  `;
}
export function renderDashboard(container, { navigate } = {}) {
  const stats = calculateDashboardStats();
  const hasFullDashboard = isFeatureEnabled('advancedInsights');

  const html = hasFullDashboard ? renderCockpitExecutiveDashboard(stats) : renderFreeDashboard(stats);

  container.innerHTML = html;
  bindDashboardEvents(container, navigate);
  container.querySelectorAll('[data-upgrade-dashboard]').forEach((button) => {
    button.addEventListener('click', () => openFeatureUpgradeModal('advancedInsights'));
  });

  container.querySelectorAll('[data-upgrade-smart]').forEach((button) => {
    button.addEventListener('click', () => {
      openUpgradeModal(button.getAttribute('data-upgrade-smart') || 'insights');
    });
  });
}




function renderDashboardMetrics(container, quotes) {
  const m = calculateDashboardMetrics(quotes);

  container.innerHTML = `
    <div class="grid grid-cols-2 gap-4">
      <div class="card"><strong>Orçamentos</strong><p>${m.total}</p></div>
      <div class="card"><strong>Aprovados</strong><p>${m.approved}</p></div>
      <div class="card"><strong>Conversão</strong><p>${m.conversion}%</p></div>
      <div class="card"><strong>Receita</strong><p>R$ ${m.revenue.toFixed(2)}</p></div>
    </div>
  `;
}

function generateSmartAlerts(stats) {
  const alerts = [];

  const openQuotes = (stats.statusCounts.created || 0) + (stats.statusCounts.sent || 0);

  if (openQuotes > 0) {
    alerts.push({
      type: 'warning',
      text: `Você tem ${openQuotes} orçamento(s) em aberto que podem virar venda.`,
      action: 'Faça follow-up com esses clientes.'
    });
  }

  if (stats.conversionRate < 30 && stats.quotes.length > 5) {
    alerts.push({
      type: 'danger',
      text: `Sua conversão está em ${stats.conversionRate.toFixed(1)}%.`,
      action: 'Revise sua abordagem ou proposta.'
    });
  }

  if (stats.approvedValue > 0) {
    alerts.push({
      type: 'success',
      text: `Você já possui ${stats.approvedValue.toFixed(2)} em valor aprovado.`,
      action: 'Priorize produção e entrega.'
    });
  }

  return alerts;
}

function renderSmartDashboardBlocks(container, stats) {
  const alerts = generateSmartAlerts(stats);

  const alertHtml = alerts.map(a => `
    <div class="alert ${a.type}">
      <strong>${a.text}</strong>
      <span>${a.action}</span>
    </div>
  `).join('');

  const insightHtml = `
    <div class="insight-box">
      <strong>Leitura inteligente</strong>
      <p>Sua conversão atual é ${stats.conversionRate.toFixed(1)}% com ticket médio de ${formatCurrency(stats.ticketAverage)}. Use esse dado para ajustar abordagem, follow-up e proposta.</p>
    </div>
  `;

  const html = `
    <div class="dashboard-smart">
      ${blurBlock(alertHtml, 'alerts')}
      ${blurBlock(insightHtml, 'insights')}
    </div>
  `;

  container.insertAdjacentHTML('beforeend', html);
}

function openUpgradeModal(feature = 'insights') {
  trackUpgradeIntent(feature);
  const pitch = getUpgradePitch(feature);
  const stats = calculateDashboardStats();
  const openQuotes = safeNumber(stats.statusCounts.created) + safeNumber(stats.statusCounts.sent);
  const activeMoney = Math.max(stats.quoteTotalValue - stats.completedValue, 0);

  const modal = document.createElement('div');
  modal.className = 'upgrade-modal';
  modal.innerHTML = `
    <div class="upgrade-box upgrade-box--premium">
      <button class="upgrade-close" type="button" aria-label="Fechar" data-close-upgrade-modal>×</button>
      <p class="upgrade-eyebrow">Próxima evolução do seu painel</p>
      <h2>${pitch.title}</h2>
      <p>${pitch.text}</p>

      <div class="upgrade-preview-grid">
        <div>
          <span>Em aberto</span>
          <strong>${openQuotes}</strong>
        </div>
        <div>
          <span>Em jogo</span>
          <strong>${formatCurrency(activeMoney)}</strong>
        </div>
        <div>
          <span>Conversão</span>
          <strong>${stats.conversionRate.toFixed(1)}%</strong>
        </div>
      </div>

      <ul>
        <li>Diagnóstico automático do funil comercial</li>
        <li>Alertas de follow-up e oportunidade em aberto</li>
        <li>Leitura gerencial para decidir o próximo passo</li>
      </ul>

      <div class="upgrade-actions">
        <button class="upgrade-primary" type="button" data-go-plans>Ver planos</button>
        <button class="upgrade-secondary" type="button" data-close-upgrade-modal>Agora não</button>
      </div>
    </div>
  `;

  modal.querySelectorAll('[data-close-upgrade-modal]').forEach((button) => {
    button.addEventListener('click', () => modal.remove());
  });

  modal.querySelector('[data-go-plans]')?.addEventListener('click', () => {
    trackUpgradeIntent(`${feature}:plans_click`);
    window.location.href = '/planos';
  });

  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.remove();
  });

  document.body.appendChild(modal);
}
