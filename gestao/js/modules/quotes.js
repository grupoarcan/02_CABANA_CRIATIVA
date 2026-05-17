import { Store } from '../store.js';
import { formatCurrency, formatDateTime, toNumber } from '../ui/formatters.js';
import { showToast } from '../ui/toast.js';
import { canCreateResource, isFeatureEnabled, openFeatureUpgradeModal, openResourceLimitModal } from '../services/accessservice.js';
import {
  buildPdfHtml,
  buildQuoteText,
  buildStatusMessage,
  calculateQuoteItemsTotals,
  getQuoteStatusAnalytics,
  getQuoteStatusLabel,
  getQuoteStatusOptions,
  normalizeQuoteFormData,
  setQuoteStatusSettings,
} from '../services/quoteservice.js';
import { buildPricingBreakdown } from '../services/pricingservice.js';
import { saveGlobalGestaoQuoteSettings } from '../services/firebaseservice.js';

const QUOTE_STATUS_OPTIONS = [
  { value: 'created', label: 'Criado' },
  { value: 'sent', label: 'Enviado' },
  { value: 'approved', label: 'Autorizado' },
  { value: 'not_approved', label: 'Não autorizado' },
  { value: 'cancelled', label: 'Cancelado' },
  { value: 'paid_50', label: 'Pago 50%' },
  { value: 'paid_100', label: 'Pago 100%' },
  { value: 'produced_unpaid', label: 'Produzido Não Pago' },
  { value: 'produced_paid', label: 'Produzido Pago' },
  { value: 'completed', label: 'Concluído' },
];

function getEffectiveQuoteStatusOptions() {
  const options = getQuoteStatusOptions();
  return Array.isArray(options) && options.length ? options : QUOTE_STATUS_OPTIONS;
}

function renderGuidedStatusButtons(current = 'created') {
  return getEffectiveQuoteStatusOptions().map((status) => `
    <button class="guided-status-btn ${status.value === current ? 'guided-status-btn--active' : ''}" type="button" data-guided-status="${status.value}">
      <span>${status.label || status.title || status.value}</span>
    </button>
  `).join('');
}


function slugStatusValue(value = '') {
  const clean = String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || `status_${Date.now()}`;
}

function renderStatusAnalyticsOptions(current = 'open') {
  const options = [
    ['open', 'Aberto / novo'],
    ['sent', 'Enviado ao cliente'],
    ['approved', 'Autorizado, aguardando pagamento'],
    ['partial_paid', 'Pago parcial / sinal'],
    ['paid', 'Pago integral'],
    ['produced_unpaid', 'Produzido, não pago'],
    ['produced_paid', 'Produzido e pago'],
    ['completed', 'Concluído / entregue'],
    ['lost', 'Perdido / cancelado'],
  ];
  return options.map(([value, label]) => `<option value="${value}" ${current === value ? 'selected' : ''}>${label}</option>`).join('');
}

function renderStatusVariablesHelp() {
  const variables = [
    ['{{saudacao}}', 'Olá, Cliente!'],
    ['{{cliente}}', 'nome do cliente'],
    ['{{titulo}}', 'título/orçamento'],
    ['{{produto}}', 'produto principal'],
    ['{{status}}', 'status atual'],
    ['{{total}}', 'valor total'],
    ['{{itens}}', 'lista de itens'],
    ['{{prazo}}', 'prazo combinado'],
    ['{{campanha}}', 'campanha/categoria'],
    ['{{whatsapp}}', 'WhatsApp do cliente'],
    ['{{email}}', 'e-mail do cliente'],
    ['{{linkCatalogo}}', 'link do catálogo/site'],
  ];

  return `
    <div class="status-config-help">
      <p class="metric-card__eyebrow">Variáveis automáticas</p>
      <p class="section-subtitle" style="margin:.15rem 0 .75rem;">Clique para inserir na mensagem padrão. Pode usar negrito do WhatsApp com *texto*.</p>
      <div class="status-variable-grid">
        ${variables.map(([token, label]) => `
          <button type="button" class="status-variable-chip" data-insert-status-variable="${token}">
            <strong>${token}</strong>
            <span>${label}</span>
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

function renderStatusSettingsAccordion() {
  const statuses = getEffectiveQuoteStatusOptions();

  return `
    <details class="status-config-accordion">
      <summary>
        <span><i class="fas fa-cog"></i> Configurar status e mensagens</span>
        <small>Editar fluxo comercial</small>
      </summary>
      <div class="status-config-panel">
        <div class="status-config-headline">
          <div>
            <p class="metric-card__eyebrow">Status globais</p>
            <h4>Controle os botões, a análise e a mensagem padrão</h4>
          </div>
          <button class="btn-secondary" type="button" data-add-status-config>
            <i class="fas fa-plus"></i>
            <span>Novo status</span>
          </button>
        </div>

        ${renderStatusVariablesHelp()}

        <div class="status-config-list" data-status-config-list>
          ${statuses.map((status) => `
            <div class="status-config-row" data-status-config-row>
              <div class="status-config-row__top">
                <div class="field-group">
                  <label class="field-label">Nome do status</label>
                  <input class="input-field" data-status-label value="${status.label || status.title || status.value}" placeholder="Ex: Em produção">
                </div>
                <div class="field-group">
                  <label class="field-label">Código</label>
                  <input class="input-field" data-status-value value="${status.value}" placeholder="em_producao">
                </div>
              </div>
              <div class="status-config-row__top">
                <div class="field-group">
                  <label class="field-label">Grupo analítico</label>
                  <select class="select-field" data-status-group>${renderStatusAnalyticsOptions(status.analyticsGroup || status.group || 'open')}</select>
                </div>
                <div class="field-group">
                  <label class="field-label">Texto do botão</label>
                  <input class="input-field" data-status-button value="${status.button || 'Enviar mensagem'}" placeholder="Ex: Avisar cliente">
                </div>
              </div>
              <div class="field-group">
                <label class="field-label">Resumo interno</label>
                <input class="input-field" data-status-text value="${status.text || ''}" placeholder="Ex: Pedido autorizado e aguardando entrada">
              </div>
              <div class="field-group">
                <label class="field-label">Mensagem padrão WhatsApp</label>
                <textarea class="textarea-field" data-status-message rows="4" placeholder="Ex: {{saudacao}} Seu pedido mudou para *{{status}}*. Total: {{total}}.">${status.message || ''}</textarea>
              </div>
              <div class="status-config-row__actions">
                <button class="btn-secondary" type="button" data-remove-status-config>
                  <i class="fas fa-trash"></i>
                  <span>Remover</span>
                </button>
              </div>
            </div>
          `).join('')}
        </div>

        <div class="status-config-footer">
          <button class="btn-secondary" type="button" data-reset-status-config>
            <i class="fas fa-rotate-left"></i>
            <span>Restaurar padrão</span>
          </button>
          <button class="btn-main" type="button" data-save-status-config>
            <i class="fas fa-save"></i>
            <span>Salvar status globais</span>
          </button>
        </div>
      </div>
    </details>
  `;
}

function buildStatusConfigRow() {
  return `
    <div class="status-config-row" data-status-config-row>
      <div class="status-config-row__top">
        <div class="field-group">
          <label class="field-label">Nome do status</label>
          <input class="input-field" data-status-label value="Novo status" placeholder="Ex: Em produção">
        </div>
        <div class="field-group">
          <label class="field-label">Código</label>
          <input class="input-field" data-status-value value="novo_status" placeholder="em_producao">
        </div>
      </div>
      <div class="status-config-row__top">
        <div class="field-group">
          <label class="field-label">Grupo analítico</label>
          <select class="select-field" data-status-group>${renderStatusAnalyticsOptions('open')}</select>
        </div>
        <div class="field-group">
          <label class="field-label">Texto do botão</label>
          <input class="input-field" data-status-button value="Enviar mensagem" placeholder="Ex: Avisar cliente">
        </div>
      </div>
      <div class="field-group">
        <label class="field-label">Resumo interno</label>
        <input class="input-field" data-status-text value="" placeholder="Ex: Pedido autorizado e aguardando entrada">
      </div>
      <div class="field-group">
        <label class="field-label">Mensagem padrão WhatsApp</label>
        <textarea class="textarea-field" data-status-message rows="4" placeholder="{{saudacao}} Seu pedido mudou para *{{status}}*. Total: {{total}}."></textarea>
      </div>
      <div class="status-config-row__actions">
        <button class="btn-secondary" type="button" data-remove-status-config>
          <i class="fas fa-trash"></i>
          <span>Remover</span>
        </button>
      </div>
    </div>
  `;
}


let quoteHistoryFilters = {
  search: '',
  status: 'all',
  campaign: 'all',
  dateStart: '',
  dateEnd: '',
  order: 'recent',
};

function ensureDraftCart() {
  const state = Store.getState();

  if (!Array.isArray(state.draftQuoteItems)) {
    state.draftQuoteItems = [];
  }

  return state.draftQuoteItems;
}

function getEditingQuote() {
  const state = Store.getState();
  if (state.ui.editingScope !== 'quotes' || !state.ui.editingId) return null;
  return state.quotes.find((quote) => quote.id === state.ui.editingId) || null;
}

function getLastCalcSeed() {
  const state = Store.getState();
  if (!state.lastCalc) return null;

  return {
    productName: state.lastCalc.productName || 'Personalizado Premium',
    batch: state.lastCalc.quantity || state.lastCalc.batchSize || 1,
    finalPrice: state.lastCalc.finalPrice || 0,
    unit: state.lastCalc.unitPrice || 0,
    recipeItems: state.lastCalc.recipeItems || [],
    laborCost: state.lastCalc.laborCost || 0,
    operationalCost: state.lastCalc.operationalCost || 0,
    totalMatCost: state.lastCalc.materialCost || 0,
    includeList: [],
    deadlineText: 'A combinar conforme agenda.',
    notes: '',
    status: 'created',
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    campaignName: 'Sem campanha',
    items: [],
  };
}

function getDraftCartSeed() {
  const draftItems = ensureDraftCart();

  if (!draftItems.length) return null;

  const totals = calculateQuoteItemsTotals(draftItems);

  return {
    productName: `Orçamento com ${draftItems.length} item(ns)`,
    batch: totals.totalQuantity || 1,
    finalPrice: totals.finalPrice || 0,
    unit: totals.unitPrice || 0,
    recipeItems: [],
    laborCost: 0,
    operationalCost: 0,
    totalMatCost: totals.totalCost || 0,
    includeList: [],
    deadlineText: 'A combinar conforme agenda.',
    notes: '',
    status: 'created',
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    items: draftItems,
  };
}

function getFormValuesBase() {
  const editingQuote = getEditingQuote();

  return editingQuote || getDraftCartSeed() || getLastCalcSeed() || {
    productName: '',
    batch: 1,
    finalPrice: 0,
    unit: 0,
    recipeItems: [],
    laborCost: 0,
    operationalCost: 0,
    totalMatCost: 0,
    includeList: [],
    deadlineText: 'A combinar conforme agenda.',
    notes: '',
    status: 'created',
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    campaignName: 'Sem campanha',
    items: [],
  };
}


function normalizeFinancialNumber(value = 0) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function getItemBreakdownValue(item = {}, keys = []) {
  for (const key of keys) {
    const direct = normalizeFinancialNumber(item[key]);
    if (direct) return direct;
    const fromBreakdown = normalizeFinancialNumber(item.breakdown?.[key]);
    if (fromBreakdown) return fromBreakdown;
  }
  return 0;
}

function createQuoteFinancialSnapshot(quote = {}) {
  const items = Array.isArray(quote.items) ? quote.items : [];
  const itemTotals = items.length ? calculateQuoteItemsTotals(items) : {
    finalPrice: normalizeFinancialNumber(quote.finalPrice),
    totalCost: normalizeFinancialNumber(quote.totalMatCost),
    totalQuantity: normalizeFinancialNumber(quote.batch) || 1,
    unitPrice: normalizeFinancialNumber(quote.unit),
  };

  const itemMaterials = items.reduce((sum, item) => sum + getItemBreakdownValue(item, ['materialCost', 'totalMatCost', 'materialsCost']), 0);
  const itemOperational = items.reduce((sum, item) => sum + getItemBreakdownValue(item, ['operationalCost']), 0);
  const itemLabor = items.reduce((sum, item) => sum + getItemBreakdownValue(item, ['laborCost']), 0);
  const itemProfit = items.reduce((sum, item) => sum + getItemBreakdownValue(item, ['profitValue', 'profit']), 0);

  const total = normalizeFinancialNumber(quote.finalPrice || itemTotals.finalPrice);
  const materials = normalizeFinancialNumber(quote.totalMatCost) || itemMaterials || normalizeFinancialNumber(itemTotals.totalCost);
  const operational = normalizeFinancialNumber(quote.operationalCost) || itemOperational;
  const labor = normalizeFinancialNumber(quote.laborCost) || itemLabor;
  const manualAdjustment = normalizeFinancialNumber(quote.manualAdjustment);
  const estimatedCost = (materials + operational + labor) || normalizeFinancialNumber(itemTotals.totalCost);
  const profit = itemProfit || Math.max(total - estimatedCost, 0);
  const marginPercent = total > 0 ? (profit / total) * 100 : 0;

  return {
    total, materials, operational, labor, manualAdjustment, estimatedCost, profit, marginPercent,
    unitPrice: normalizeFinancialNumber(quote.unit || itemTotals.unitPrice),
    totalQuantity: normalizeFinancialNumber(quote.batch || itemTotals.totalQuantity) || 1,
    itemsCount: items.length || 1,
    items: items.map((item) => ({
      productName: item.productName || item.name || item.title || 'Produto',
      quantity: normalizeFinancialNumber(item.quantity || item.qty || 1),
      unitPrice: normalizeFinancialNumber(item.unitPrice || item.unit || 0),
      totalPrice: normalizeFinancialNumber(item.totalPrice || item.total || item.subtotal || 0),
      totalCost: normalizeFinancialNumber(item.totalCost || item.cost || 0),
      materialCost: getItemBreakdownValue(item, ['materialCost', 'totalMatCost', 'materialsCost']),
      operationalCost: getItemBreakdownValue(item, ['operationalCost']),
      laborCost: getItemBreakdownValue(item, ['laborCost']),
      profitValue: getItemBreakdownValue(item, ['profitValue', 'profit']),
    })),
    createdAt: new Date().toISOString(),
  };
}

function getQuoteFinancialSnapshot(quote = {}) {
  return quote.financialSnapshot || createQuoteFinancialSnapshot(quote);
}

function renderFinancialSnapshotRows(snapshot = {}) {
  const rows = [
    ['Materiais', snapshot.materials || 0],
    ['Operação', snapshot.operational || 0],
    ['Mão de obra', snapshot.labor || 0],
    ['Custos estimados', snapshot.estimatedCost || 0],
    ['Lucro estimado', snapshot.profit || 0],
  ];

  return rows.map(([label, value]) => `
    <div class="quote-finance-modal__row">
      <span>${label}</span>
      <strong>${formatCurrency(value)}</strong>
    </div>
  `).join('');
}


function renderQuoteFinanceDetail(label = '', value = 0, note = '', options = {}) {
  const displayValue = options.format === 'percent'
    ? `${toNumber(value).toFixed(1)}%`
    : formatCurrency(value || 0);
  return `
    <div>
      <span>
        ${label}
        ${note ? `<small>${note}</small>` : ''}
      </span>
      <strong>${displayValue}</strong>
    </div>
  `;
}

function renderQuoteFinancePillar({ icon = '📌', title = '', subtitle = '', value = 0, children = '' } = {}) {
  return `
    <div class="pricing-pillar">
      <div class="pricing-pillar__head">
        <div class="pricing-pillar__icon">${icon}</div>
        <div>
          <p class="pricing-pillar__title">${title}</p>
          <p class="pricing-pillar__subtitle">${subtitle}</p>
        </div>
      </div>
      <strong class="pricing-pillar__value">${formatCurrency(value || 0)}</strong>
      ${children ? `<div class="pricing-pillar__details">${children}</div>` : ''}
    </div>
  `;
}

function renderQuoteFinanceItems(items = []) {
  if (!items.length) return '';

  return `
    <div class="pricing-pillar quote-finance-items-panel">
      <div class="pricing-pillar__head">
        <div class="pricing-pillar__icon">🧾</div>
        <div>
          <p class="pricing-pillar__title">Itens do orçamento</p>
          <p class="pricing-pillar__subtitle">Composição vendida ao cliente.</p>
        </div>
      </div>

      <div class="pricing-pillar__details">
        ${items.map((item) => renderQuoteFinanceDetail(
          `${item.quantity || 1}x ${item.productName || 'Produto'}`,
          item.totalPrice || 0,
          item.unitPrice ? `${formatCurrency(item.unitPrice)} por unidade` : ''
        )).join('')}
      </div>
    </div>
  `;
}


function openQuoteFinanceModal(quote = {}) {
  if (!quote) return;

  document.querySelector('.quote-finance-modal')?.remove();

  const snapshot = getQuoteFinancialSnapshot(quote);
  const items = Array.isArray(snapshot.items) ? snapshot.items : [];
  const quantity = items.reduce((sum, item) => sum + Number(item.quantity || 1), 0) || Number(quote.batch || 1) || 1;
  const total = Number(snapshot.total || quote.finalPrice || 0);
  const estimatedCost = Number(snapshot.estimatedCost || 0);
  const unitPrice = quantity > 0 ? total / quantity : total;
  const unitCost = quantity > 0 ? estimatedCost / quantity : estimatedCost;
  const margin = Number(snapshot.marginPercent || quote.marginPercent || 0);
  const profit = Number(snapshot.profit || Math.max(total - estimatedCost, 0));

  const overlay = document.createElement('div');
  overlay.className = 'quote-finance-modal quote-finance-modal--calc-panel';
  overlay.innerHTML = `
    <div class="quote-finance-modal__backdrop" data-close-finance-modal></div>
    <div class="quote-finance-modal__dialog quote-finance-modal__dialog--calc" role="dialog" aria-modal="true" aria-label="Financeiro do orçamento">
      <button class="quote-finance-modal__close" type="button" data-close-finance-modal aria-label="Fechar">
        <i class="fas fa-times"></i>
      </button>

      <div class="result-box quote-finance-calc-box">
        <div class="result-box__content">
          <div class="result-hero">
            <p class="result-hero__eyebrow">Resumo consolidado</p>
            <h3 class="section-title" style="color:#fff;font-size:1.9rem;">Orçamento atual</h3>
            <p class="result-hero__text">
              Aqui está a mesma leitura financeira da Precificação: insumos, operação, salários e lucro do orçamento inteiro.
            </p>
            <p class="quote-finance-client">${quote.customerName || 'Cliente não informado'} · ${quote.productName || 'Orçamento'}</p>
          </div>

          <div class="result-line">
            <span class="result-line__label">Modo</span>
            <span class="result-line__value">${quote.planLabel || 'Profissional'}</span>
          </div>
          <div class="result-line">
            <span class="result-line__label">Preço médio por unidade</span>
            <span class="result-line__value" style="color:var(--brand-green);">${formatCurrency(unitPrice)}</span>
          </div>
          <div class="result-line">
            <span class="result-line__label">Quantidade total</span>
            <span class="result-line__value">${quantity} un.</span>
          </div>
          <div class="result-line">
            <span class="result-line__label">Custo médio por unidade</span>
            <span class="result-line__value">${formatCurrency(unitCost)}</span>
          </div>

          <div class="result-divider"></div>

          <div class="pricing-pillars">
            ${renderQuoteFinancePillar({
              icon: '📦',
              title: 'Insumos',
              subtitle: 'O que entra fisicamente no produto.',
              value: snapshot.materials || 0,
              children: [
                renderQuoteFinanceDetail('Materiais do orçamento', snapshot.materials || 0),
                renderQuoteFinanceDetail('Custo médio por unidade', unitCost),
              ].join('')
            })}

            ${renderQuoteFinancePillar({
              icon: '🏭',
              title: 'Operação',
              subtitle: 'Custo para o negócio existir.',
              value: snapshot.operational || 0,
              children: [
                renderQuoteFinanceDetail('Estrutura usada neste pedido', snapshot.operational || 0),
                renderQuoteFinanceDetail('Rateio operacional', snapshot.operational || 0),
              ].join('')
            })}

            ${renderQuoteFinancePillar({
              icon: '👤',
              title: 'Salários',
              subtitle: 'O valor do trabalho envolvido.',
              value: snapshot.labor || 0,
              children: [
                renderQuoteFinanceDetail('Mão de obra neste pedido', snapshot.labor || 0),
                renderQuoteFinanceDetail('Lucro não é salário', snapshot.labor || 0),
              ].join('')
            })}

            ${renderQuoteFinancePillar({
              icon: '📈',
              title: 'Lucro',
              subtitle: 'Dinheiro livre para decisão do negócio.',
              value: profit,
              children: [
                renderQuoteFinanceDetail('Margem definida', margin, 'Percentual estimado', { format: 'percent' }),
                renderQuoteFinanceDetail('Ganho por hora', profit),
              ].join('')
            })}

            ${renderQuoteFinanceItems(items)}
          </div>

          <div class="result-highlight">
            <p class="result-highlight__label">Total do orçamento</p>
            <p class="result-highlight__value">${formatCurrency(total)}</p>
            <small>${quantity} unidade(s) • ${formatCurrency(unitPrice)} por unidade</small>
          </div>

          <div class="result-line" style="margin-top:1rem;">
            <span class="result-line__label" style="color:#CD6839;">Custo total do orçamento</span>
            <span class="result-line__value">${formatCurrency(estimatedCost)}</span>
          </div>

          <div class="quote-finance-modal__hint">
            <strong>Caixinhas Nubank</strong>
            <span>Use estes valores para separar materiais, operação, mão de obra e lucro quando o pagamento cair.</span>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelectorAll('[data-close-finance-modal]').forEach((el) => el.addEventListener('click', close));
}

function renderStatusOptions(current = 'created') {
  return getQuoteStatusOptions().map((status) => `
    <option value="${status.value}" ${current === status.value ? 'selected' : ''}>${status.label}</option>
  `).join('');
}

function renderQuoteItemsEditor(items = []) {
  if (!Array.isArray(items) || !items.length) {
    return `
      <div class="empty-state" style="padding:1rem;">
        Nenhum item no carrinho deste orçamento.
      </div>
    `;
  }

  return `
    <div class="list-stack">
      ${items.map((item) => `
        <div class="list-item" style="align-items:flex-start;">
          <div style="flex:1;">
            <p class="list-item__title">${item.productName || 'Produto'}</p>
            <p class="list-item__meta">
              ${item.quantity || 1} unidade(s) • ${formatCurrency(item.unitPrice || 0)} unitário
            </p>
            <p style="margin:.45rem 0 0;font-size:.82rem;line-height:1.6;color:rgba(51,51,51,.72);">
              Total: <strong>${formatCurrency(item.totalPrice || 0)}</strong>
            </p>
          </div>

          <div style="display:flex;gap:.5rem;flex-wrap:wrap;justify-content:flex-end;">
            <button class="btn-secondary" type="button" data-load-cart-item="${item.id}">
              <i class="fas fa-edit"></i>
              <span>Editar na precificação</span>
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}


function canUseCommercialAdjustments() {
  return isFeatureEnabled('quoteDiscount') && isFeatureEnabled('quoteMargin');
}

function renderCommercialLockedCallout() {
  return `
    <div class="info-box quote-commercial-lock">
      <strong>Negociação profissional disponível no plano Profissional</strong>
      <span>Cupom, margem interna e ajuste comercial aparecem aqui para você entender o recurso antes de liberar. Eles ajudam a negociar sem perder a leitura de lucro.</span>
      <button class="btn-secondary" type="button" data-upgrade-commercial>
        Ver o que o Profissional desbloqueia
      </button>
    </div>
  `;
}

function bindCommercialUpgradeButtons(container) {
  container.querySelectorAll('[data-upgrade-commercial]').forEach((button) => {
    button.addEventListener('click', () => openFeatureUpgradeModal('quoteDiscount'));
  });
}


function renderQuoteForm() {
  const quote = getFormValuesBase();
  const includeListText = Array.isArray(quote.includeList) ? quote.includeList.join('\n') : '';
  const hasItems = Array.isArray(quote.items) && quote.items.length;

  return `
    <div class="card">
      <div class="card__body">
        <h3 class="section-title">${getEditingQuote() ? 'Editar orçamento' : 'Ir para Precificação'}</h3>
        <p class="section-subtitle">
          ${hasItems ? 'Orçamento com múltiplos itens adicionados pela precificação' : 'Crie, edite, duplique e ajuste livremente conforme cada cliente'}
        </p>

        <form id="quote-form" class="field-group">
          <div class="field-row">
            <div>
              <label class="field-label">Cliente</label>
              <input id="quote-customer-name" class="input-field" type="text" placeholder="Nome do cliente" value="${quote.customerName || ''}" />
            </div>
            <div>
              <label class="field-label">Título do orçamento</label>
              <input id="quote-product-name" class="input-field" type="text" placeholder="Ex: Kit Festa Personalizado" value="${quote.productName || ''}" />
            </div>
          </div>

          <div class="field-row field-row--3">
            <div>
              <label class="field-label">Telefone</label>
              <input id="quote-customer-phone" class="input-field" type="text" placeholder="Ex: 81999999999" value="${quote.customerPhone || ''}" />
            </div>
            <div>
              <label class="field-label">E-mail</label>
              <input id="quote-customer-email" class="input-field" type="email" placeholder="cliente@email.com" value="${quote.customerEmail || ''}" />
            </div>
            <div>
              <label class="field-label">Status</label>
              <select id="quote-status" class="select-field">
                ${renderStatusOptions(quote.status || 'created')}
              </select>
            </div>
          </div>

          <div>
            <label class="field-label">Categoria / Campanha</label>
            <input id="quote-campaign-name" class="input-field" type="text" list="quote-campaign-options" placeholder="Ex: Dia das Mães" value="${getQuoteCampaignName(quote)}" />
            <p class="calc-helper-text">Use para separar campanhas, datas comemorativas, linhas de produto ou vendas avulsas.</p>
          </div>
          ${renderCampaignDatalist()}

          <div class="field-row field-row--3">
            <div>
              <label class="field-label">Quantidade total</label>
              <input id="quote-batch" class="input-field" type="number" min="1" value="${quote.batch || 1}" />
            </div>
            <div>
              <label class="field-label">Preço total</label>
              <input id="quote-final-price" class="input-field" type="number" step="0.01" value="${quote.finalPrice || 0}" />
            </div>
            <div>
              <label class="field-label">Unitário médio</label>
              <input id="quote-unit-price" class="input-field" type="number" step="0.01" value="${quote.unit || 0}" />
            </div>
          </div>

          ${canUseCommercialAdjustments() ? `
            <div class="field-row field-row--3">
              <div>
                <label class="field-label">Cupom de desconto</label>
                <input id="quote-discount-code" class="input-field" type="text" placeholder="Ex: MAE10" value="${quote.discountCode || ''}" />
              </div>
              <div>
                <label class="field-label">Desconto (%)</label>
                <input id="quote-discount-percent" class="input-field" type="number" min="0" step="0.01" placeholder="0" value="${quote.discountPercent || 0}" />
                <p class="calc-helper-text">Aparece no PDF e na mensagem.</p>
              </div>
              <div>
                <label class="field-label">Margem interna (%)</label>
                <input id="quote-margin-percent" class="input-field" type="number" min="0" step="0.01" placeholder="0" value="${quote.marginPercent || 0}" />
                <p class="calc-helper-text">Uso interno. Não aparece para o cliente.</p>
              </div>
            </div>

            <div class="card card--dashed" style="margin:0;">
              <div class="card__body" style="padding:1rem;">
                <p class="metric-card__eyebrow">Ajuste manual do orçamento</p>
                <div class="field-row field-row--3">
                  <div>
                    <label class="field-label">Preço desejado</label>
                    <input id="quote-desired-price" class="input-field" type="number" step="0.01" placeholder="Ex: 25" value="${quote.desiredPrice || ''}" />
                    <p class="calc-helper-text">Digite o total que deseja cobrar.</p>
                  </div>
                  <div>
                    <label class="field-label">Aplicar preço</label>
                    <button id="quote-apply-desired-price" type="button" class="btn-secondary" style="width:100%;height:44px;">Aplicar preço desejado</button>
                    <p class="calc-helper-text">Calcula o ajuste automaticamente.</p>
                  </div>
                  <div>
                    <label class="field-label">Ajuste calculado (R$)</label>
                    <input id="quote-manual-adjustment" class="input-field" type="number" step="0.01" placeholder="Ex: 15 ou -20" value="${quote.manualAdjustment || 0}" />
                    <p class="calc-helper-text">Interno: diferença até o preço desejado.</p>
                  </div>
                </div>

                <div class="field-row field-row--3">
                  <div>
                    <label class="field-label">Exibição para cliente</label>
                    <select id="quote-manual-adjustment-visible" class="select-field">
                      <option value="hidden" ${quote.manualAdjustmentVisible ? '' : 'selected'}>Não mostrar</option>
                      <option value="visible" ${quote.manualAdjustmentVisible ? 'selected' : ''}>Mostrar como Custos operacionais</option>
                    </select>
                    <p class="calc-helper-text">Use quando o preço for maior que os itens.</p>
                  </div>
                  <div>
                    <label class="field-label">Motivo interno</label>
                    <input id="quote-manual-adjustment-note" class="input-field" type="text" placeholder="Ex: urgência, operação, frete" value="${quote.manualAdjustmentNote || ''}" />
                  </div>
                  <div>
                    <label class="field-label">Total final atual</label>
                    <input id="quote-adjusted-total-preview" class="input-field" type="text" value="${quote.finalPrice ? formatCurrency(quote.finalPrice) : ''}" readonly />
                  </div>
                </div>
              </div>
            </div>
          ` : renderCommercialLockedCallout()}

          ${hasItems ? `
            <div>
              <label class="field-label">Itens vinculados ao orçamento</label>
              ${renderQuoteItemsEditor(quote.items || [])}
            </div>
          ` : ''}

          <div>
            <label class="field-label">Prazo</label>
            <input id="quote-deadline" class="input-field" type="text" placeholder="Ex: 7 dias úteis após aprovação" value="${quote.deadlineText || 'A combinar conforme agenda.'}" />
          </div>

          <div>
            <label class="field-label">O que está incluso (1 item por linha)</label>
            <textarea id="quote-include-list" class="textarea-field" rows="5" placeholder="Digite um item por linha">${includeListText}</textarea>
          </div>

          <div>
            <label class="field-label">Observações</label>
            <textarea id="quote-notes" class="textarea-field" rows="4" placeholder="Condições, detalhes extras, observações do pedido">${quote.notes || ''}</textarea>
          </div>

          <div class="field-group">
            <button id="quote-save-btn" class="btn-main" type="submit">
              ${getEditingQuote() ? 'Salvar alterações' : 'Salvar orçamento'}
            </button>

            ${getEditingQuote() ? `
              <button id="quote-cancel-btn" class="btn-secondary" type="button">Cancelar edição</button>
            ` : `
              <button id="quote-use-lastcalc-btn" class="btn-secondary" type="button">Usar último cálculo como base</button>
            `}
          </div>
        </form>
      </div>
    </div>
  `;
}

function renderPreviewCard() {
  const quote = getFormValuesBase();

  const text = buildQuoteText({
    productName: quote.productName || 'Personalizado Premium',
    customerName: quote.customerName || '',
    batch: quote.batch || 1,
    finalPrice: quote.finalPrice || 0,
    unitPrice: quote.unit || 0,
    items: quote.items || [],
    includeList: quote.includeList || [],
    deadlineText: quote.deadlineText || 'A combinar conforme agenda.',
    notes: quote.notes || '',
    discountCode: quote.discountCode || '',
    discountPercent: quote.discountPercent || 0,
    discountValue: quote.discountValue || 0,
    priceBeforeDiscount: quote.priceBeforeDiscount || 0,
        manualAdjustment: quote.manualAdjustment || 0,
        manualAdjustmentVisible: Boolean(quote.manualAdjustmentVisible),
      });

  return `
    <div class="card">
      <div class="card__body">
        <h3 class="section-title" style="font-size:1.3rem;">Prévia da mensagem</h3>
        <p class="section-subtitle">Mensagem base que poderá ser copiada ou enviada</p>

        <div class="quote-box" style="font-size:.84rem;">
          ${text}
        </div>
      </div>
    </div>
  `;
}

function renderQuoteActions(quote) {
  const needsCommunication = Boolean(quote.communicationPending);
  return `
    <div class="quote-actions-pro quote-actions-pro--compact">
      <button class="btn-main ${needsCommunication ? 'quote-action-pulse' : ''}" type="button" data-open-quote-actions="${quote.id}">
        <i class="fas fa-sliders"></i>
        <span>Ações do orçamento</span>
      </button>

      <button class="btn-main quote-whatsapp-outside" type="button" data-send-whatsapp="${quote.id}">
        <i class="fab fa-whatsapp"></i>
        <span>Enviar orçamento no WhatsApp</span>
      </button>

      <div class="quote-actions-pro__management quote-actions-pro__management--icons" aria-label="Ações rápidas do orçamento">
        <button class="btn-secondary btn-icon-action" type="button" data-edit-quote="${quote.id}" title="Editar orçamento" aria-label="Editar orçamento">
          <i class="fas fa-pen-to-square"></i>
        </button>
        <button class="btn-secondary btn-icon-action" type="button" data-duplicate-quote="${quote.id}" title="Duplicar orçamento" aria-label="Duplicar orçamento">
          <i class="fas fa-copy"></i>
        </button>
        <button class="btn-secondary btn-icon-action btn-icon-action--danger" type="button" data-delete-quote="${quote.id}" title="Excluir orçamento" aria-label="Excluir orçamento">
          <i class="fas fa-trash"></i>
        </button>
      </div>

      <button class="btn-secondary" type="button" data-finance-quote="${quote.id}">
        <i class="fas fa-chart-pie"></i>
        <span>Financeiro</span>
      </button>
    </div>
  `;
}


function openQuoteActionsModal({ quote, rerender, saveState } = {}) {
  if (!quote) return;

  document.querySelector('.quote-actions-modal')?.remove();

  const guide = getQuoteStatusGuide(quote.status || 'created');
  const overlay = document.createElement('div');
  overlay.className = 'quote-actions-modal';
  overlay.innerHTML = `
    <div class="quote-actions-modal__backdrop" data-close-quote-actions></div>
    <div class="quote-actions-modal__dialog" role="dialog" aria-modal="true" aria-label="Status do orçamento">
      <div class="quote-actions-modal__head">
        <div>
          <p class="metric-card__eyebrow">Uso guiado</p>
          <h3>Status do orçamento</h3>
          <span>${quote.customerName || 'Cliente não informado'} · ${formatCurrency(quote.finalPrice || 0)}</span>
        </div>
        <button class="icon-btn" type="button" data-close-quote-actions aria-label="Fechar"><i class="fas fa-times"></i></button>
      </div>

      <div class="quote-actions-modal__section">
        <label class="field-label">Status do pedido</label>

        <div class="guided-status-grid">
          ${renderGuidedStatusButtons(quote.status || 'created')}
        </div>
      </div>

      <div class="quote-status-guide ${quote.communicationPending ? 'quote-status-guide--pending' : ''}">
        <p class="quote-status-guide__eyebrow">Mensagem sugerida</p>
        <strong>${guide.title}</strong>
        <span>${guide.text}</span>
      </div>


      <div class="quote-actions-modal__grid">
        <button class="btn-secondary ${quote.communicationPending ? 'quote-action-pulse' : ''}" type="button" data-send-status-msg="${quote.id}">
          <i class="fas fa-paper-plane"></i>
          <span>${guide.button}</span>
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const close = () => overlay.remove();

  overlay.querySelectorAll('[data-close-quote-actions]').forEach((el) => el.addEventListener('click', close));

  overlay.querySelectorAll('[data-guided-status]').forEach((button) => {
    button.addEventListener('click', async () => {
      const status = button.getAttribute('data-guided-status');

      await updateQuoteStatus(
        quote.id,
        status,
        rerender,
        saveState
      );

      overlay.querySelectorAll('.guided-status-btn').forEach((btn) => {
        btn.classList.remove('guided-status-btn--active');
      });

      button.classList.add('guided-status-btn--active');

      const updatedGuide = getQuoteStatusGuide(status);

      const guideBox = overlay.querySelector('.quote-status-guide');
      if (guideBox) {
        guideBox.innerHTML = `
          <p class="quote-status-guide__eyebrow">Mensagem sugerida</p>
          <strong>${updatedGuide.title}</strong>
          <span>${updatedGuide.text}</span>
        `;
      }

      const sendBtn = overlay.querySelector('[data-send-status-msg]');
      if (sendBtn) {
        sendBtn.innerHTML = `
          <i class="fas fa-paper-plane"></i>
          <span>${updatedGuide.button}</span>
        `;
      }
    });
  });


  overlay.querySelectorAll('[data-insert-status-variable]').forEach((button) => {
    button.addEventListener('click', () => {
      const token = button.getAttribute('data-insert-status-variable') || '';
      const panel = button.closest('.status-config-panel');
      const openTextarea = panel?.querySelector('textarea[data-status-message]:focus') || panel?.querySelector('textarea[data-status-message]');
      if (!openTextarea || !token) return;
      const start = openTextarea.selectionStart ?? openTextarea.value.length;
      const end = openTextarea.selectionEnd ?? openTextarea.value.length;
      openTextarea.value = `${openTextarea.value.slice(0, start)}${token}${openTextarea.value.slice(end)}`;
      openTextarea.focus();
      openTextarea.selectionStart = openTextarea.selectionEnd = start + token.length;
    });
  });

  overlay.querySelectorAll('[data-add-status-config]').forEach((button) => {
    button.addEventListener('click', () => {
      const list = overlay.querySelector('[data-status-config-list]');
      if (!list) return;
      list.insertAdjacentHTML('beforeend', buildStatusConfigRow());
    });
  });

  overlay.addEventListener('input', (event) => {
    const labelInput = event.target?.closest?.('[data-status-label]');
    if (!labelInput) return;
    const row = labelInput.closest('[data-status-config-row]');
    const valueInput = row?.querySelector('[data-status-value]');
    if (valueInput && (!valueInput.dataset.touched || valueInput.value === 'novo_status')) {
      valueInput.value = slugStatusValue(labelInput.value);
    }
  });

  overlay.addEventListener('input', (event) => {
    const valueInput = event.target?.closest?.('[data-status-value]');
    if (valueInput) valueInput.dataset.touched = 'true';
  });

  overlay.addEventListener('click', async (event) => {
    const removeBtn = event.target?.closest?.('[data-remove-status-config]');
    if (removeBtn) {
      const rows = overlay.querySelectorAll('[data-status-config-row]');
      if (rows.length <= 1) {
        showToast('Mantenha pelo menos um status ativo.', false);
        return;
      }
      removeBtn.closest('[data-status-config-row]')?.remove();
      return;
    }

    if (event.target?.closest?.('[data-reset-status-config]')) {
      const confirmed = window.confirm('Restaurar status padrão da Cabana Criativa? Isso substitui a lista atual de status.');
      if (!confirmed) return;
      const statuses = QUOTE_STATUS_OPTIONS.map((status) => ({
        ...status,
        title: status.label,
        text: '',
        button: 'Enviar mensagem',
        message: '',
        analyticsGroup: status.value === 'sent' ? 'sent' : status.value === 'approved' ? 'approved' : status.value.includes('paid') ? 'paid' : status.value === 'completed' ? 'completed' : ['cancelled', 'not_approved'].includes(status.value) ? 'lost' : 'open',
      }));
      try {
        await saveGlobalGestaoQuoteSettings({ statuses });
        setQuoteStatusSettings({ statuses });
        showToast('Status padrão restaurados.');
        close();
        openQuoteActionsModal({ quote: Store.getState().quotes.find((item) => item.id === quote.id) || quote, rerender, saveState });
      } catch (error) {
        console.error('Erro ao restaurar status:', error);
        showToast('Não foi possível salvar os status no Firebase.', false);
      }
      return;
    }

    if (event.target?.closest?.('[data-save-status-config]')) {
      const rows = Array.from(overlay.querySelectorAll('[data-status-config-row]'));
      const seen = new Set();
      const statuses = rows.map((row) => {
        const label = row.querySelector('[data-status-label]')?.value?.trim() || 'Status';
        let value = slugStatusValue(row.querySelector('[data-status-value]')?.value || label);
        let suffix = 2;
        while (seen.has(value)) {
          value = `${value}_${suffix++}`;
        }
        seen.add(value);
        const group = row.querySelector('[data-status-group]')?.value || 'open';
        return {
          value,
          label,
          title: label,
          text: row.querySelector('[data-status-text]')?.value?.trim() || '',
          button: row.querySelector('[data-status-button]')?.value?.trim() || 'Enviar mensagem',
          message: row.querySelector('[data-status-message]')?.value || '',
          analyticsGroup: group,
          paymentPercent: group === 'partial_paid' ? 50 : (['paid', 'produced_paid', 'completed'].includes(group) ? 100 : 0),
          countsAsRevenue: ['partial_paid', 'paid', 'produced_paid', 'completed'].includes(group),
          countsAsReceived: ['partial_paid', 'paid', 'produced_paid', 'completed'].includes(group),
          countsAsCompleted: group === 'completed',
          countsAsLost: group === 'lost',
          countsAsOpen: ['open', 'sent'].includes(group),
          internalAlert: ['approved', 'partial_paid', 'produced_unpaid'].includes(group),
          alertLevel: group === 'produced_unpaid' ? 'strong' : (group === 'partial_paid' ? 'partial' : (group === 'approved' ? 'attention' : 'none')),
        };
      });

      if (!statuses.length) {
        showToast('Crie pelo menos um status.', false);
        return;
      }

      try {
        await saveGlobalGestaoQuoteSettings({ statuses });
        setQuoteStatusSettings({ statuses });
        showToast('Status globais salvos e aplicados em todo o app.');
        close();
        openQuoteActionsModal({ quote: Store.getState().quotes.find((item) => item.id === quote.id) || quote, rerender, saveState });
        rerender?.();
      } catch (error) {
        console.error('Erro ao salvar status globais:', error);
        showToast('Não foi possível salvar os status no Firebase. Confira permissões/regras.', false);
      }
    }
  });

  overlay.querySelectorAll('[data-send-status-msg]').forEach((button) => {
    button.addEventListener('click', () => {
      const currentQuote = Store.getState().quotes.find((item) => item.id === quote.id) || quote;
      sendQuoteToWhatsapp(currentQuote, { mode: 'status', rerender, saveState });
      close();
    });
  });
}


function renderQuoteItemsPreview(items = []) {
  if (!Array.isArray(items) || !items.length) return '';

  return `
    <div class="list-stack" style="margin-top:.8rem;">
      ${items.map((item) => `
        <div class="list-item" style="padding:.85rem 1rem;">
          <div>
            <p class="list-item__title">${item.productName || 'Produto'}</p>
            <p class="list-item__meta">${item.quantity || 1} un. • ${formatCurrency(item.unitPrice || 0)} unitário</p>
          </div>
          <strong>${formatCurrency(item.totalPrice || 0)}</strong>
        </div>
      `).join('')}
    </div>
  `;
}


function getQuoteItemsSummary(quote = {}) {
  const items = Array.isArray(quote.items) ? quote.items : [];
  if (items.length) {
    return items.map((item) => `${item.quantity || 1}x ${item.productName || 'Produto'}`).join(' • ');
  }
  return `${quote.batch || 1}x ${quote.productName || 'Orçamento'}`;
}

function getQuotePhone(quote = {}) {
  return String(
    quote.customerPhone ||
    quote.phone ||
    quote.whatsapp ||
    quote.customerWhatsapp ||
    quote.customerWhatsApp ||
    ''
  ).replace(/\D+/g, '');
}

function isValidWhatsappPhone(value = '') {
  const phone = String(value || '').replace(/\D+/g, '');
  return phone.length >= 10;
}

function buildWhatsappUrl(phone, text) {
  const cleanPhone = String(phone || '').replace(/\D+/g, '');
  return `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(text || '')}`;
}

function openClientPhoneModal({ quote, mode = 'quote', rerender, saveState }) {
  if (!quote) return;

  document.querySelector('.quote-client-modal')?.remove();

  const overlay = document.createElement('div');
  overlay.className = 'quote-client-modal';
  overlay.innerHTML = `
    <div class="quote-client-modal__backdrop" data-close-client-modal></div>
    <div class="quote-client-modal__dialog" role="dialog" aria-modal="true" aria-label="Dados do cliente">
      <div class="quote-client-modal__head">
        <div>
          <p class="metric-card__eyebrow">WhatsApp do cliente</p>
          <h3 class="section-title" style="font-size:1.35rem;">Complete os dados para enviar</h3>
          <p class="section-subtitle" style="margin-bottom:0;">Informe um número válido para abrir a conversa com a mensagem pronta.</p>
        </div>
        <button class="icon-btn" type="button" data-close-client-modal aria-label="Fechar"><i class="fas fa-times"></i></button>
      </div>

      <div class="field-group">
        <div>
          <label class="field-label">Cliente</label>
          <input id="quote-modal-customer-name" class="input-field" type="text" value="${quote.customerName || ''}" placeholder="Nome do cliente" />
        </div>
        <div>
          <label class="field-label">WhatsApp</label>
          <input id="quote-modal-customer-phone" class="input-field" type="tel" value="${quote.customerPhone || ''}" placeholder="Ex: 81999999999" />
          <p class="calc-helper-text">Digite apenas DDD + número. Exemplo: 81999999999.</p>
        </div>
      </div>

      <div class="quote-client-modal__actions">
        <button class="btn-secondary" type="button" data-close-client-modal>Cancelar</button>
        <button class="btn-main" type="button" data-save-client-phone>
          <i class="fab fa-whatsapp"></i>
          <span>Salvar e abrir WhatsApp</span>
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelectorAll('[data-close-client-modal]').forEach((el) => el.addEventListener('click', close));

  overlay.querySelector('[data-save-client-phone]')?.addEventListener('click', async () => {
    const customerName = overlay.querySelector('#quote-modal-customer-name')?.value?.trim() || quote.customerName || '';
    const customerPhone = overlay.querySelector('#quote-modal-customer-phone')?.value?.trim() || '';

    if (!isValidWhatsappPhone(customerPhone)) {
      showToast('Informe um WhatsApp válido com DDD.', false);
      return;
    }

    payload.financialSnapshot = createQuoteFinancialSnapshot(payload);

    Store.updateQuote(quote.id, {
      customerName,
      customerPhone,
      phone: customerPhone,
      whatsapp: customerPhone,
      customerWhatsapp: customerPhone,
    });
    await saveState?.(true);

    const updatedQuote = Store.getState().quotes.find((item) => item.id === quote.id) || {
      ...quote,
      customerName,
      customerPhone,
      phone: customerPhone,
      whatsapp: customerPhone,
      customerWhatsapp: customerPhone,
    };
    close();
    sendQuoteToWhatsapp(updatedQuote, { mode, rerender, saveState });
  });
}

function sendQuoteToWhatsapp(quote, { mode = 'quote', rerender, saveState } = {}) {
  if (!quote) return;

  if (mode === 'quote' && !isFeatureEnabled('quoteWhatsapp')) {
    openFeatureUpgradeModal('quoteWhatsapp');
    return;
  }

  const phone = getQuotePhone(quote);
  if (!isValidWhatsappPhone(phone)) {
    openClientPhoneModal({ quote, mode, rerender, saveState });
    return;
  }

  const text = mode === 'status'
    ? buildStatusMessage({
        customerName: quote.customerName || '',
        productName: quote.productName || 'seu pedido',
        status: quote.status || 'created',
        siteUrl: getSiteUrl(),
        quote,
      })
    : buildQuoteText({
        productName: quote.productName,
        customerName: quote.customerName,
        batch: quote.batch,
        finalPrice: quote.finalPrice,
        unitPrice: quote.unit,
        items: quote.items || [],
        includeList: quote.includeList || [],
        deadlineText: quote.deadlineText || 'A combinar conforme agenda.',
        notes: quote.notes || '',
        discountCode: quote.discountCode || '',
        discountPercent: quote.discountPercent || 0,
        discountValue: quote.discountValue || 0,
        priceBeforeDiscount: quote.priceBeforeDiscount || 0,
        manualAdjustment: quote.manualAdjustment || 0,
        manualAdjustmentVisible: Boolean(quote.manualAdjustmentVisible),
      });

  window.open(buildWhatsappUrl(phone, text), '_blank');

  if (mode === 'status' && quote.communicationPending) {
    Store.updateQuote(quote.id, { communicationPending: false });
    saveState?.(true);
    rerender?.();
  }
}





function getQuoteCampaignName(quote = {}) {
  return String(quote.campaignName || quote.campaign || quote.category || 'Sem campanha').trim() || 'Sem campanha';
}

function getQuoteCampaignOptions(quotes = Store.getState().quotes || []) {
  const names = new Set(['Sem campanha']);
  (quotes || []).forEach((quote) => {
    const name = getQuoteCampaignName(quote);
    if (name) names.add(name);
  });
  return Array.from(names).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

function renderCampaignDatalist() {
  return `<datalist id="quote-campaign-options">${getQuoteCampaignOptions().map((name) => `<option value="${name}"></option>`).join('')}</datalist>`;
}

function getQuoteDateForFilter(quote = {}) {
  const parsed = new Date(quote.updatedAt || quote.createdAt || quote.date || 0);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

function getQuoteFinancialFactor(quote = {}) {
  const analytics = getQuoteStatusAnalytics(quote.status || 'created');
  const percent = Number(analytics.paymentPercent || 0);
  return Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0)) / 100;
}

function isQuoteEligibleForFlashboard(quote = {}) {
  return getQuoteFinancialFactor(quote) > 0;
}

function isQuotePendingPaymentAttention(quote = {}) {
  const analytics = getQuoteStatusAnalytics(quote.status || 'created');
  return Boolean(analytics.internalAlert || (analytics.paymentPercent < 100 && !analytics.countsAsLost));
}

function quoteMatchesDateRange(quote = {}) {
  const date = getQuoteDateForFilter(quote);
  if (!date) return true;
  const start = quoteHistoryFilters.dateStart ? new Date(`${quoteHistoryFilters.dateStart}T00:00:00`) : null;
  const end = quoteHistoryFilters.dateEnd ? new Date(`${quoteHistoryFilters.dateEnd}T23:59:59`) : null;
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}

function getCampaignFilteredQuotes(quotes = [], { includeSearch = true } = {}) {
  const search = normalizeQuoteSearchText(quoteHistoryFilters.search);
  const status = quoteHistoryFilters.status || 'all';
  const campaign = quoteHistoryFilters.campaign || 'all';
  const shouldSearch = includeSearch && search.length >= 3;

  return (quotes || []).filter((quote) => {
    const matchesSearch = !shouldSearch || getQuoteSearchHaystack(quote).includes(search);
    const matchesStatus = status === 'all' || (quote.status || 'created') === status;
    const matchesCampaign = campaign === 'all' || getQuoteCampaignName(quote) === campaign;
    return matchesSearch && matchesStatus && matchesCampaign && quoteMatchesDateRange(quote);
  });
}

function sumQuoteFinancialSnapshots(quotes = []) {
  const empty = { total: 0, fullTotal: 0, pendingBalance: 0, materials: 0, operational: 0, labor: 0, estimatedCost: 0, profit: 0, manualAdjustmentPositive: 0, manualAdjustmentNegative: 0, quantity: 0, products: 0, count: 0, partialCount: 0, marginPercent: 0, ticketAverage: 0 };
  const total = (quotes || []).reduce((acc, quote) => {
    const factor = getQuoteFinancialFactor(quote);
    if (factor <= 0) return acc;
    const snap = getQuoteFinancialSnapshot(quote);
    const adjustment = normalizeFinancialNumber(quote.manualAdjustment || snap.manualAdjustment || 0);
    const fullTotal = normalizeFinancialNumber(snap.total || quote.finalPrice || 0);
    acc.total += fullTotal * factor;
    acc.fullTotal += fullTotal;
    acc.pendingBalance += Math.max(fullTotal - (fullTotal * factor), 0);
    acc.materials += normalizeFinancialNumber(snap.materials || 0) * factor;
    acc.operational += normalizeFinancialNumber(snap.operational || 0) * factor;
    acc.labor += normalizeFinancialNumber(snap.labor || 0) * factor;
    acc.estimatedCost += normalizeFinancialNumber(snap.estimatedCost || 0) * factor;
    acc.profit += normalizeFinancialNumber(snap.profit || 0) * factor;
    acc.manualAdjustmentPositive += adjustment > 0 ? adjustment * factor : 0;
    acc.manualAdjustmentNegative += adjustment < 0 ? Math.abs(adjustment) * factor : 0;
    acc.quantity += normalizeFinancialNumber(snap.totalQuantity || quote.batch || 0);
    acc.products += Array.isArray(quote.items) && quote.items.length ? quote.items.length : 1;
    acc.count += 1;
    if (factor > 0 && factor < 1) acc.partialCount += 1;
    return acc;
  }, { ...empty });
  total.marginPercent = total.total > 0 ? (total.profit / total.total) * 100 : 0;
  total.ticketAverage = total.count > 0 ? total.total / total.count : 0;
  return total;
}

function renderFinanceMiniPillar(title, value, note = '', icon = '📌', format = 'currency') {
  const display = format === 'percent' ? `${toNumber(value).toFixed(1)}%` : formatCurrency(value || 0);
  return `
    <div class="pricing-pillar quote-campaign-pillar">
      <div class="pricing-pillar__head">
        <div class="pricing-pillar__icon">${icon}</div>
        <div>
          <p class="pricing-pillar__title">${title}</p>
          ${note ? `<p class="pricing-pillar__subtitle">${note}</p>` : ''}
        </div>
      </div>
      <strong class="pricing-pillar__value">${display}</strong>
    </div>
  `;
}

function renderCampaignFlashboard(quotes = []) {
  const scopedQuotes = getCampaignFilteredQuotes(sortQuoteHistory(quotes), { includeSearch: false });
  const campaignQuotes = quoteHistoryFilters.campaign === 'all'
    ? scopedQuotes
    : scopedQuotes.filter((quote) => getQuoteCampaignName(quote) === quoteHistoryFilters.campaign);
  const eligibleCampaignQuotes = campaignQuotes.filter(isQuoteEligibleForFlashboard);
  const eligiblePeriodQuotes = scopedQuotes.filter(isQuoteEligibleForFlashboard);
  const excludedCount = Math.max(0, campaignQuotes.length - eligibleCampaignQuotes.length);
  const current = sumQuoteFinancialSnapshots(eligibleCampaignQuotes);
  const periodTotal = sumQuoteFinancialSnapshots(eligiblePeriodQuotes);
  const campaignLabel = quoteHistoryFilters.campaign === 'all' ? 'Todas as campanhas' : quoteHistoryFilters.campaign;
  const periodLabel = quoteHistoryFilters.dateStart || quoteHistoryFilters.dateEnd
    ? `${quoteHistoryFilters.dateStart || 'início'} até ${quoteHistoryFilters.dateEnd || 'hoje'}`
    : 'Todo o período';

  return `
    <div class="result-box quote-campaign-flashboard">
      <div class="quote-campaign-flashboard__head">
        <div>
          <p class="metric-card__eyebrow">G.3.2 · Flashboard comercial</p>
          <h3>Controle financeiro por campanha</h3>
          <span>${campaignLabel} · ${periodLabel}</span>
        </div>
        <div class="quote-campaign-flashboard__badge">${current.count} financeiro(s)</div>
      </div>

      <div class="quote-campaign-flashboard__grid">
        ${renderFinanceMiniPillar('Total da seleção', current.total, 'Pago 50% entra proporcionalmente; Pago 100%, Produzido Pago e Concluído entram integralmente', '💰')}
        ${renderFinanceMiniPillar('Saldo pendente', current.pendingBalance, 'Restante dos pedidos com pagamento parcial', '⏳')}
        ${renderFinanceMiniPillar('Insumos', current.materials, 'Materiais reais dos itens', '📦')}
        ${renderFinanceMiniPillar('Operação', current.operational, 'Custos operacionais rateados', '🏭')}
        ${renderFinanceMiniPillar('Salários', current.labor, 'Mão de obra envolvida', '👤')}
        ${renderFinanceMiniPillar('Lucro estimado', current.profit, 'Livre após custos', '📈')}
        ${renderFinanceMiniPillar('Margem média', current.marginPercent, 'Lucro / total vendido', '🎯', 'percent')}
        ${renderFinanceMiniPillar('Ticket médio', current.ticketAverage, 'Média por orçamento', '🧾')}
        ${renderFinanceMiniPillar('Total geral no período', periodTotal.total, 'Sem limitar por campanha', '🌐')}
      </div>

      <div class="quote-campaign-flashboard__footer">
        <span>${current.products} produto(s) · ${current.quantity} unidade(s)</span>
        <span>${excludedCount} orçamento(s) fora do financeiro por não terem pagamento reconhecido.</span>
        <span>Custo operacional extra: ${formatCurrency(current.manualAdjustmentPositive)} · Descontos: ${formatCurrency(current.manualAdjustmentNegative)}</span>
      </div>
    </div>
  `;
}

function normalizeQuoteSearchText(value = '') {
  return String(value || '').trim().toLowerCase();
}

function getQuoteSearchHaystack(quote = {}) {
  return normalizeQuoteSearchText([
    quote.customerName,
    quote.customerPhone,
    quote.customerEmail,
    quote.productName,
    getQuoteCampaignName(quote),
    quote.quoteText,
    quote.deadlineText,
    Array.isArray(quote.items) ? quote.items.map((item) => item.productName || item.name || '').join(' ') : '',
  ].filter(Boolean).join(' '));
}

function getQuoteSortTime(quote = {}, index = 0) {
  const dateTime = new Date(quote.updatedAt || quote.createdAt || 0).getTime();
  if (Number.isFinite(dateTime) && dateTime > 0) return dateTime;

  const idTime = String(quote.id || '').match(/(\d{10,})/);
  if (idTime) return Number(idTime[1]);

  return index;
}

function sortQuoteHistory(quotes = []) {
  const order = quoteHistoryFilters.order || 'recent';

  if (order === 'price_high') {
    return [...quotes].sort((a, b) => (Number(b.finalPrice || b.total || 0)) - (Number(a.finalPrice || a.total || 0)));
  }

  if (order === 'price_low') {
    return [...quotes].sort((a, b) => (Number(a.finalPrice || a.total || 0)) - (Number(b.finalPrice || b.total || 0)));
  }

  return [...quotes].sort((a, b) => {
    const aIndex = quotes.indexOf(a);
    const bIndex = quotes.indexOf(b);
    return getQuoteSortTime(b, bIndex) - getQuoteSortTime(a, aIndex);
  });
}

function filterQuoteHistory(quotes = []) {
  return getCampaignFilteredQuotes(quotes, { includeSearch: true });
}

function renderQuoteHistoryFilters(total = 0, filtered = 0) {
  const hasSearchText = Boolean(quoteHistoryFilters.search);
  const hasActiveSearch = hasSearchText && quoteHistoryFilters.search.length >= 3;
  const hasFilters = Boolean(hasActiveSearch || quoteHistoryFilters.status !== 'all' || quoteHistoryFilters.campaign !== 'all' || quoteHistoryFilters.dateStart || quoteHistoryFilters.dateEnd || quoteHistoryFilters.order !== 'recent');

  return `
    <div class="quote-history-filters">
      <div class="field-row field-row--3" style="align-items:end;">
        <div>
          <label class="field-label">Buscar orçamento</label>
          <input
            id="quote-history-search"
            class="input-field"
            type="search"
            placeholder="Digite 3+ letras: cliente, telefone, título, campanha ou produto..."
            value="${quoteHistoryFilters.search || ''}"
            autocomplete="off"
          />
        </div>
        <div>
          <label class="field-label">Campanha</label>
          <select id="quote-history-campaign" class="select-field">
            <option value="all" ${quoteHistoryFilters.campaign === 'all' ? 'selected' : ''}>Todas as campanhas</option>
            ${getQuoteCampaignOptions().map((name) => `
              <option value="${name}" ${quoteHistoryFilters.campaign === name ? 'selected' : ''}>${name}</option>
            `).join('')}
          </select>
        </div>
        <div>
          <label class="field-label">Status</label>
          <select id="quote-history-status" class="select-field">
            <option value="all" ${quoteHistoryFilters.status === 'all' ? 'selected' : ''}>Todos os status</option>
            ${getEffectiveQuoteStatusOptions().map((status) => `
              <option value="${status.value}" ${quoteHistoryFilters.status === status.value ? 'selected' : ''}>${status.label || status.title || status.value}</option>
            `).join('')}
          </select>
        </div>
      </div>
      <div class="field-row field-row--3" style="align-items:end;margin-top:.75rem;">
        <div>
          <label class="field-label">Data inicial</label>
          <input id="quote-history-date-start" class="input-field" type="date" value="${quoteHistoryFilters.dateStart || ''}" />
        </div>
        <div>
          <label class="field-label">Data final</label>
          <input id="quote-history-date-end" class="input-field" type="date" value="${quoteHistoryFilters.dateEnd || ''}" />
        </div>
        <div>
          <label class="field-label">Organizar</label>
          <select id="quote-history-order" class="select-field">
            <option value="recent" ${quoteHistoryFilters.order === 'recent' ? 'selected' : ''}>Mais recentes</option>
            <option value="price_high" ${quoteHistoryFilters.order === 'price_high' ? 'selected' : ''}>Maior valor</option>
            <option value="price_low" ${quoteHistoryFilters.order === 'price_low' ? 'selected' : ''}>Menor valor</option>
          </select>
        </div>
      </div>

      <div class="quote-history-filters__footer">
        <span>${filtered} de ${total} orçamento(s) visível(is)${hasSearchText && !hasActiveSearch ? ' • digite pelo menos 3 caracteres para buscar' : ''}</span>
        ${hasFilters || hasSearchText ? `
          <button class="btn-secondary" type="button" data-clear-quote-filters>
            <i class="fas fa-filter-circle-xmark"></i>
            <span>Limpar filtros</span>
          </button>
        ` : ''}
      </div>
    </div>
  `;
}


function renderQuoteList(quotes) {
  const sortedQuotes = sortQuoteHistory(quotes);
  const filteredQuotes = filterQuoteHistory(sortedQuotes);

  if (!quotes.length) {
    return `
      <div class="empty-state">
        <p style="margin:0 0 .5rem;font-weight:700;">Nenhum orçamento salvo ainda.</p>
        <p style="margin:0;">Crie seus itens na aba Precificação e salve como orçamento profissional.</p>
      </div>
    `;
  }

  const hasAdvancedHistory = isFeatureEnabled('advancedHistory');
  const visibleQuotes = hasAdvancedHistory ? filteredQuotes : filteredQuotes.slice(0, 3);

  return `
    ${renderCampaignFlashboard(sortedQuotes)}
    ${renderQuoteHistoryFilters(sortedQuotes.length, filteredQuotes.length)}
    <div class="quote-history-pro">
      ${visibleQuotes.length ? visibleQuotes.map((quote) => {
        const itemsCount = Array.isArray(quote.items) ? quote.items.length : 0;
        const customer = quote.customerName || 'Cliente não informado';
        const phoneOk = isValidWhatsappPhone(quote.customerPhone || '');
        const paymentAttention = isQuotePendingPaymentAttention(quote);
        const cardClasses = ['quote-card-pro'];
        if (quote.communicationPending) cardClasses.push('quote-card-pro--pending');
        if (paymentAttention) cardClasses.push('quote-card-pro--payment-pending');
        return `
          <article class="${cardClasses.join(' ')}">
            <div class="quote-card-pro__main">
              <div class="quote-card-pro__titleline">
                <div>
                  <p class="quote-card-pro__customer">${customer}</p>
                  <p class="quote-card-pro__summary">${getQuoteItemsSummary(quote)}</p>
                </div>
                <div class="quote-card-pro__status-stack">
                  <div class="quote-status-pill">${getQuoteStatusLabel(quote.status || 'created')}</div>
                  ${paymentAttention ? '<div class="quote-payment-alert"><i class="fas fa-circle-exclamation"></i><span>Ainda não pago</span></div>' : ''}
                </div>
              </div>

              <div class="quote-card-pro__metrics">
                <div>
                  <span>Produtos</span>
                  <strong>${itemsCount || 1}</strong>
                </div>
                <div>
                  <span>Quantidade</span>
                  <strong>${quote.batch || 1}</strong>
                </div>
                <div>
                  <span>Total</span>
                  <strong>${formatCurrency(quote.finalPrice || 0)}</strong>
                </div>
                <div>
                  <span>Unitário médio</span>
                  <strong>${formatCurrency(quote.unit || 0)}</strong>
                </div>
              </div>

              <div class="quote-card-pro__meta">
                <span>${formatDateTime(quote.updatedAt || quote.createdAt)}</span>
                <span>${phoneOk ? 'WhatsApp cadastrado' : 'Sem WhatsApp cadastrado'}</span>
                <span>Campanha: ${getQuoteCampaignName(quote)}</span>
              </div>
            </div>

            <div class="quote-card-pro__side quote-card-pro__side--guided">
              ${paymentAttention ? '<div class="quote-payment-warning"><i class="fas fa-bell"></i><strong>Pagamento pendente</strong><span>Este pedido ainda não entra no flashboard financeiro.</span></div>' : ''}
              <div class="quote-guided-status">
                <p class="metric-card__eyebrow">Próxima ação</p>
                <strong>${getQuoteStatusGuide(quote.status || 'created').title}</strong>
                <span>${getQuoteStatusGuide(quote.status || 'created').text}</span>
              </div>

              ${renderQuoteActions(quote)}
            </div>
          </article>
        `;
      }).join('') : `
        <div class="empty-state" style="padding:1.25rem;">
          Nenhum orçamento encontrado com os filtros atuais.
        </div>
      `}
      ${!hasAdvancedHistory && filteredQuotes.length > 3 ? `
        <div class="card card--dashed" style="margin-top:1rem;">
          <div class="card__body" style="text-align:center;">
            <p style="margin:0 0 .45rem;font-weight:900;">Histórico comercial ampliado bloqueado</p>
            <p style="margin:0 0 1rem;color:rgba(51,51,51,.62);font-size:.86rem;line-height:1.6;">No Free mostramos apenas os 3 orçamentos mais recentes. Libere o Profissional para visualizar todo o histórico e métricas comerciais.</p>
            <button class="btn-main" type="button" data-upgrade-history>Desbloquear histórico</button>
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderLastCalcCard() {
  const state = Store.getState();
  if (!state.lastCalc) return '';

  return `
    <div class="card" style="margin-bottom:2rem;">
      <div class="card__body">
        <h3 class="section-title" style="font-size:1.4rem;">Último cálculo realizado</h3>
        <p class="section-subtitle">Use como base para um orçamento flexível</p>

        <div class="grid grid-3" style="margin-bottom:1rem;">
          <div class="card card--dashed">
            <div class="card__body">
              <p class="metric-card__eyebrow">Produto</p>
              <p class="table__title">${state.lastCalc.productName || 'Personalizado Premium'}</p>
            </div>
          </div>

          <div class="card card--dashed">
            <div class="card__body">
              <p class="metric-card__eyebrow">Preço total</p>
              <p class="table__title">${formatCurrency(state.lastCalc.finalPrice || 0)}</p>
            </div>
          </div>

          <div class="card card--dashed">
            <div class="card__body">
              <p class="metric-card__eyebrow">Preço unitário</p>
              <p class="table__title">${formatCurrency(state.lastCalc.unitPrice || 0)}</p>
            </div>
          </div>
        </div>

        <button id="quote-use-lastcalc-inline" type="button" class="btn-main">
          <i class="fas fa-wand-magic-sparkles"></i>
          <span>Usar este cálculo como base</span>
        </button>
      </div>
    </div>
  `;
}


function normalizeIncludeListText(value = []) {
  return Array.isArray(value) ? value.join('\n') : String(value || '');
}

function getQuoteStatusGuide(status = 'created') {
  const custom = getQuoteStatusOptions().find((item) => item.value === status);
  return {
    title: custom?.title || custom?.label || 'Atualização do pedido',
    text: custom?.text || 'Use para enviar uma atualização personalizada ao cliente.',
    button: custom?.button || 'Enviar mensagem',
  };
}

function renderStatusCommunicationGuide(quote = {}) {
  const guide = getQuoteStatusGuide(quote.status || 'created');
  return `
    <div class="quote-status-guide ${quote.communicationPending ? 'quote-status-guide--pending' : ''}">
      <p class="quote-status-guide__eyebrow">Mensagem sugerida</p>
      <strong>${guide.title}</strong>
      <span>${guide.text}</span>
    </div>
  `;
}


function getQuoteEditBaseTotalForDesiredPrice(overlay, quote = {}) {
  const items = Array.isArray(quote.items) ? quote.items : [];
  if (items.length) {
    return calculateQuoteItemsTotals(items).finalPrice || 0;
  }
  return toNumber(overlay.querySelector('#quote-edit-final-price')?.value) || 0;
}

function updateQuoteEditDesiredPricePreview(overlay, quote = {}) {
  const baseTotal = getQuoteEditBaseTotalForDesiredPrice(overlay, quote);
  const adjustment = toNumber(overlay.querySelector('#quote-edit-manual-adjustment')?.value) || 0;
  const total = Math.max(baseTotal + adjustment, 0);
  const batch = toNumber(overlay.querySelector('#quote-edit-batch')?.value) || 1;
  const finalPriceInput = overlay.querySelector('#quote-edit-final-price');
  const unitPriceInput = overlay.querySelector('#quote-edit-unit-price');
  const preview = overlay.querySelector('#quote-edit-adjusted-total-preview');

  if (finalPriceInput) finalPriceInput.value = total.toFixed(2);
  if (unitPriceInput) unitPriceInput.value = (batch > 0 ? total / batch : total).toFixed(2);
  if (preview) preview.value = formatCurrency(total);
}

function applyQuoteEditDesiredPrice(overlay, quote = {}) {
  const desired = toNumber(overlay.querySelector('#quote-edit-desired-price')?.value) || 0;
  if (desired <= 0) {
    showToast('Informe um preço desejado válido.', false);
    return;
  }

  const baseTotal = getQuoteEditBaseTotalForDesiredPrice(overlay, quote);
  const adjustment = desired - baseTotal;
  const adjustmentInput = overlay.querySelector('#quote-edit-manual-adjustment');
  const visibleSelect = overlay.querySelector('#quote-edit-manual-adjustment-visible');
  const noteInput = overlay.querySelector('#quote-edit-manual-adjustment-note');

  if (adjustmentInput) adjustmentInput.value = adjustment.toFixed(2);
  if (visibleSelect && adjustment > 0) visibleSelect.value = 'visible';
  if (noteInput && adjustment > 0 && !noteInput.value) noteInput.value = 'Custos operacionais';

  updateQuoteEditDesiredPricePreview(overlay, quote);
  showToast('Preço desejado aplicado.');
}


function renderQuotePresetOptions() {
  const presets = Store.getState().productPresets || [];
  return presets.map((preset) => `<option value="${preset.id}">${preset.nome || preset.productName || 'Produto cadastrado'}</option>`).join('');
}

function createQuoteItemFromPreset(preset = {}, quantity = 1) {
  const state = Store.getState();
  const qty = Math.max(toNumber(quantity), 1);
  const timeMinutes = (toNumber(preset.timeHours) * 60) + toNumber(preset.timeMinutes);
  const breakdown = buildPricingBreakdown({
    recipeItems: Array.isArray(preset.recipeItems) ? structuredClone(preset.recipeItems) : [],
    fixedCosts: state.fixedCosts || [],
    equipment: state.equipment || [],
    team: state.team || [],
    config: state.config || {},
    timeMinutes,
    batchSize: 1,
    profitPercent: toNumber(preset.profitPercent || state.config?.profitTarget || 0),
    printAreaPercent: toNumber(preset.printAreaPercent || 100),
  });

  const materialCost = toNumber(breakdown.materialCost) * qty;
  const operationalCost = toNumber(breakdown.operationalCost) * qty;
  const laborCost = toNumber(breakdown.laborCost) * qty;
  const totalCost = toNumber(breakdown.totalCost) * qty;
  const profitValue = toNumber(breakdown.profitValue) * qty;
  const finalPrice = toNumber(breakdown.finalPrice) * qty;

  return {
    id: `qitem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    productPresetId: preset.id || '',
    productName: preset.productName || preset.nome || 'Produto cadastrado',
    quantity: qty,
    baseUnitPrice: toNumber(breakdown.finalPrice),
    calculatedUnitPrice: toNumber(breakdown.finalPrice),
    originalUnitPrice: toNumber(breakdown.finalPrice),
    unitPrice: toNumber(breakdown.finalPrice),
    manualUnitPrice: toNumber(breakdown.finalPrice),
    totalPrice: finalPrice,
    manualPriceAdjustment: 0,
    manualPriceReasonMode: 'auto',
    manualPriceReasonLabel: '',
    manualPriceVisible: false,
    unitCost: toNumber(breakdown.totalCost),
    totalCost,
    materialCost,
    operationalCost,
    laborCost,
    profitValue,
    timeMinutes,
    totalTimeMinutes: timeMinutes * qty,
    recipeItems: Array.isArray(preset.recipeItems) ? structuredClone(preset.recipeItems) : [],
    breakdown: {
      ...breakdown,
      finalPrice,
      unitPrice: toNumber(breakdown.finalPrice),
      totalCost,
      materialCost,
      operationalCost,
      laborCost,
      profitValue,
      batchSize: qty,
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}


function getQuoteItemBaseUnitPrice(item = {}) {
  const base = toNumber(item.baseUnitPrice || item.calculatedUnitPrice || item.originalUnitPrice || item.breakdown?.unitPrice || item.breakdown?.finalPrice || 0);
  return base || toNumber(item.unitPrice || item.unit || item.price || 0);
}

function getQuoteItemAdjustmentLabel(adjustment = 0, mode = 'auto') {
  if (mode === 'hidden') return '';
  if (mode === 'operational') return 'Custo Operacional';
  if (mode === 'discount') return 'Desconto Aplicado';
  if (adjustment > 0) return 'Custo Operacional';
  if (adjustment < 0) return 'Desconto Aplicado';
  return '';
}

function applyManualUnitPriceToQuoteItem(item = {}, manualUnitPrice = 0, reasonMode = 'auto') {
  const quantity = Math.max(toNumber(item.quantity || item.qty || item.batch || 1), 1);
  const baseUnitPrice = getQuoteItemBaseUnitPrice(item);
  const nextUnitPrice = Math.max(toNumber(manualUnitPrice || baseUnitPrice), 0);
  const totalCost = toNumber(item.totalCost || item.cost || item.breakdown?.totalCost || 0);
  const totalPrice = nextUnitPrice * quantity;
  const adjustment = (nextUnitPrice - baseUnitPrice) * quantity;
  const label = getQuoteItemAdjustmentLabel(adjustment, reasonMode);

  return {
    ...item,
    quantity,
    baseUnitPrice,
    calculatedUnitPrice: baseUnitPrice,
    originalUnitPrice: item.originalUnitPrice || baseUnitPrice,
    unitPrice: nextUnitPrice,
    manualUnitPrice: nextUnitPrice,
    totalPrice,
    subtotal: totalPrice,
    finalPrice: totalPrice,
    manualPriceAdjustment: adjustment,
    manualPriceReasonMode: reasonMode || 'auto',
    manualPriceReasonLabel: label,
    manualPriceVisible: Boolean(label && adjustment),
    profitValue: Math.max(totalPrice - totalCost, 0),
    breakdown: {
      ...(item.breakdown || {}),
      unitPrice: nextUnitPrice,
      finalPrice: totalPrice,
      batchSize: quantity,
      profitValue: Math.max(totalPrice - totalCost, 0),
      manualPriceAdjustment: adjustment,
      manualPriceReasonLabel: label,
    },
    updatedAt: new Date().toISOString(),
  };
}

function syncQuoteEditAddProductPreview(overlay) {
  const presetId = overlay.querySelector('#quote-edit-add-product')?.value || '';
  const qty = Math.max(toNumber(overlay.querySelector('#quote-edit-add-product-qty')?.value), 1);
  const preset = Store.getState().productPresets.find((item) => item.id === presetId);
  const calculatedInput = overlay.querySelector('#quote-edit-add-product-calculated');
  const manualInput = overlay.querySelector('#quote-edit-add-product-manual-price');
  const diffInput = overlay.querySelector('#quote-edit-add-product-diff');
  const subtotalInput = overlay.querySelector('#quote-edit-add-product-subtotal');
  if (!preset) {
    if (calculatedInput) calculatedInput.value = '';
    if (diffInput) diffInput.value = '';
    if (subtotalInput) subtotalInput.value = '';
    return;
  }
  const previewItem = createQuoteItemFromPreset(preset, qty);
  const calculatedUnit = getQuoteItemBaseUnitPrice(previewItem);
  if (calculatedInput) calculatedInput.value = formatCurrency(calculatedUnit);
  if (manualInput && !manualInput.value) manualInput.value = calculatedUnit.toFixed(2);
  const manualUnit = toNumber(manualInput?.value) || calculatedUnit;
  const diff = (manualUnit - calculatedUnit) * qty;
  if (diffInput) diffInput.value = diff ? `${diff > 0 ? '+' : '-'} ${formatCurrency(Math.abs(diff))}` : formatCurrency(0);
  if (subtotalInput) subtotalInput.value = formatCurrency(manualUnit * qty);
}

function recalculateWorkingItemFromInputs(overlay, workingItems, itemId) {
  const current = workingItems.find((item) => item.id === itemId);
  if (!current) return workingItems;
  const unitInput = overlay.querySelector(`[data-edit-item-unit="${itemId}"]`);
  const reasonSelect = overlay.querySelector(`[data-edit-item-reason="${itemId}"]`);
  return workingItems.map((item) => (
    item.id === itemId
      ? applyManualUnitPriceToQuoteItem(item, toNumber(unitInput?.value) || getQuoteItemBaseUnitPrice(item), reasonSelect?.value || item.manualPriceReasonMode || 'auto')
      : item
  ));
}

function renderQuoteEditItemsManager(items = []) {
  if (!items.length) {
    return `<div class="empty-state" style="padding:1rem;">Nenhum produto vinculado a este orçamento.</div>`;
  }

  return `
    <div class="quote-item-accordion-list">
      ${items.map((item) => renderQuoteEditItemAccordion(item)).join('')}
    </div>
  `;
}

function refreshQuoteEditItemsUI(overlay, items = [], quote = {}) {
  const holder = overlay.querySelector('#quote-edit-items-list');
  if (holder) holder.innerHTML = renderQuoteEditItemsManager(items);

  const totals = calculateQuoteItemsTotals(items);
  const materialCost = items.reduce((sum, item) => sum + toNumber(item.materialCost || item.breakdown?.materialCost), 0);
  const operationalCost = items.reduce((sum, item) => sum + toNumber(item.operationalCost || item.breakdown?.operationalCost), 0);
  const laborCost = items.reduce((sum, item) => sum + toNumber(item.laborCost || item.breakdown?.laborCost), 0);
  const profitValue = items.reduce((sum, item) => sum + toNumber(item.profitValue || item.breakdown?.profitValue), 0);

  const summary = overlay.querySelector('#quote-edit-items-summary');
  if (summary) {
    summary.innerHTML = `
      <div><span>Produtos</span><strong>${items.length}</strong></div>
      <div><span>Qtd.</span><strong>${totals.totalQuantity || 0}</strong></div>
      <div><span>Insumos</span><strong>${formatCurrency(materialCost)}</strong></div>
      <div><span>Operação</span><strong>${formatCurrency(operationalCost)}</strong></div>
      <div><span>Salários</span><strong>${formatCurrency(laborCost)}</strong></div>
      <div><span>Lucro</span><strong>${formatCurrency(profitValue)}</strong></div>
    `;
  }

  if (items.length) {
    const batchInput = overlay.querySelector('#quote-edit-batch');
    const finalInput = overlay.querySelector('#quote-edit-final-price');
    const unitInput = overlay.querySelector('#quote-edit-unit-price');
    if (batchInput) batchInput.value = totals.totalQuantity || 1;
    if (finalInput) finalInput.value = (totals.finalPrice || 0).toFixed(2);
    if (unitInput) unitInput.value = (totals.unitPrice || 0).toFixed(2);
  }

  updateQuoteEditDesiredPricePreview(overlay, { ...quote, items });
}



function renderQuoteEditAccordionSection({ id = '', eyebrow = '', title = '', summary = '', open = false, content = '' }) {
  return `
    <details class="quote-edit-accordion" ${open ? 'open' : ''} data-quote-edit-section="${id}">
      <summary class="quote-edit-accordion__summary">
        <span class="quote-edit-accordion__icon"><i class="fas fa-chevron-down"></i></span>
        <span class="quote-edit-accordion__text">
          ${eyebrow ? `<span class="quote-edit-accordion__eyebrow">${eyebrow}</span>` : ''}
          <strong>${title}</strong>
          ${summary ? `<small>${summary}</small>` : ''}
        </span>
      </summary>
      <div class="quote-edit-accordion__content">
        ${content}
      </div>
    </details>
  `;
}

function renderQuoteEditItemAccordion(item = {}) {
  const baseUnitPrice = getQuoteItemBaseUnitPrice(item);
  const unitPrice = toNumber(item.unitPrice || item.manualUnitPrice || baseUnitPrice);
  const quantity = Math.max(toNumber(item.quantity || item.qty || item.batch || 1), 1);
  const adjustment = toNumber(item.manualPriceAdjustment || ((unitPrice - baseUnitPrice) * quantity));
  const reasonMode = item.manualPriceReasonMode || 'auto';
  const reasonLabel = getQuoteItemAdjustmentLabel(adjustment, reasonMode);
  const total = toNumber(item.totalPrice || item.subtotal || item.finalPrice || unitPrice * quantity);

  return `
    <details class="quote-item-accordion">
      <summary class="quote-item-accordion__summary">
        <span>
          <strong>${item.productName || 'Produto'}</strong>
          <small>${quantity} un. • original ${formatCurrency(baseUnitPrice)} un.</small>
        </span>
        <b>${formatCurrency(total)}</b>
      </summary>
      <div class="quote-item-accordion__body">
        <div class="field-row">
          <div>
            <label class="field-label">Preço unitário deste item</label>
            <input class="input-field" type="number" step="0.01" min="0" value="${unitPrice.toFixed(2)}" data-edit-item-unit="${item.id}" />
          </div>
          <div>
            <label class="field-label">Mostrar no PDF como</label>
            <select class="select-field" data-edit-item-reason="${item.id}">
              <option value="auto" ${reasonMode === 'auto' ? 'selected' : ''}>Automático</option>
              <option value="operational" ${reasonMode === 'operational' ? 'selected' : ''}>Custo Operacional</option>
              <option value="discount" ${reasonMode === 'discount' ? 'selected' : ''}>Desconto Aplicado</option>
              <option value="hidden" ${reasonMode === 'hidden' ? 'selected' : ''}>Não mostrar</option>
            </select>
          </div>
        </div>
        <p class="quote-item-accordion__meta">Custo: ${formatCurrency(item.totalCost || 0)} • Lucro: ${formatCurrency(item.profitValue || 0)}${reasonLabel && adjustment ? ` • ${reasonLabel}: ${adjustment > 0 ? '+' : '-'}${formatCurrency(Math.abs(adjustment))}` : ''}</p>
        <button class="btn-secondary" type="button" data-remove-quote-edit-item="${item.id}">
          <i class="fas fa-trash"></i>
          <span>Remover produto</span>
        </button>
      </div>
    </details>
  `;
}

function openQuoteEditModal({ quote, rerender, saveState }) {
  if (!quote) return;

  document.querySelector('.quote-edit-modal')?.remove();

  const includeText = normalizeIncludeListText(quote.includeList || []);
  let workingItems = Array.isArray(quote.items) ? structuredClone(quote.items) : [];
  const overlay = document.createElement('div');
  overlay.className = 'quote-edit-modal';
  overlay.innerHTML = `
    <div class="quote-edit-modal__backdrop" data-close-quote-edit></div>
    <div class="quote-edit-modal__dialog" role="dialog" aria-modal="true" aria-label="Editar orçamento">
      <div class="quote-edit-modal__head">
        <div>
          <p class="metric-card__eyebrow">Editar orçamento</p>
          <h3 class="section-title" style="font-size:1.45rem;">Atualize os dados do cliente e da proposta</h3>
          <p class="section-subtitle" style="margin-bottom:0;">A edição acontece aqui, sem jogar você de volta para o formulário principal.</p>
        </div>
        <button class="icon-btn" type="button" data-close-quote-edit aria-label="Fechar"><i class="fas fa-times"></i></button>
      </div>

      <div class="quote-edit-modal__body field-group quote-edit-modal__body--accordion">
        ${renderQuoteEditAccordionSection({
          id: 'contact',
          eyebrow: 'Etapa 1',
          title: 'Dados pessoais e contato',
          summary: `${quote.customerName || 'Cliente'} • ${getQuoteCampaignName(quote) || 'Sem campanha'} • ${quote.customerPhone || 'sem WhatsApp'}`,
          open: true,
          content: `
            <div class="field-row">
              <div>
                <label class="field-label">Cliente</label>
                <input id="quote-edit-customer-name" class="input-field" type="text" value="${quote.customerName || ''}" placeholder="Nome do cliente" />
              </div>
              <div>
                <label class="field-label">WhatsApp</label>
                <input id="quote-edit-customer-phone" class="input-field" type="tel" value="${quote.customerPhone || ''}" placeholder="Ex: 81999999999" />
              </div>
            </div>
            <div class="field-row">
              <div>
                <label class="field-label">Título do orçamento</label>
                <input id="quote-edit-product-name" class="input-field" type="text" value="${quote.productName || ''}" />
              </div>
              <div>
                <label class="field-label">E-mail</label>
                <input id="quote-edit-customer-email" class="input-field" type="email" value="${quote.customerEmail || ''}" />
              </div>
            </div>
            <div>
              <label class="field-label">Categoria / Campanha</label>
              <input id="quote-edit-campaign-name" class="input-field" type="text" list="quote-campaign-options" placeholder="Ex: Dia das Mães" value="${getQuoteCampaignName(quote)}" />
              <p class="calc-helper-text">Essa categoria alimenta o flashboard comercial da aba Orçamentos.</p>
            </div>
            ${renderCampaignDatalist()}
          `
        })}

        ${renderQuoteEditAccordionSection({
          id: 'status',
          eyebrow: 'Etapa 2',
          title: 'Status e prazo',
          summary: `${getQuoteStatusLabel(quote.status || 'created')} • ${quote.deadlineText || 'A combinar'}`,
          content: `
            <div class="field-row">
              <div>
                <label class="field-label">Status</label>
                <select id="quote-edit-status" class="select-field">${renderStatusOptions(quote.status || 'created')}</select>
              </div>
              <div>
                <label class="field-label">Prazo</label>
                <input id="quote-edit-deadline" class="input-field" type="text" value="${quote.deadlineText || 'A combinar conforme agenda.'}" />
              </div>
            </div>
          `
        })}

        ${renderQuoteEditAccordionSection({
          id: 'adjustments',
          eyebrow: 'Etapa 3',
          title: 'Descontos e ajustes comerciais',
          summary: `${formatCurrency(quote.finalPrice || 0)} total • ${quote.discountPercent || 0}% desconto`,
          content: `
            <div class="field-row field-row--3">
              <div>
                <label class="field-label">Quantidade total</label>
                <input id="quote-edit-batch" class="input-field" type="number" min="1" value="${quote.batch || 1}" />
              </div>
              <div>
                <label class="field-label">Preço total</label>
                <input id="quote-edit-final-price" class="input-field" type="number" step="0.01" value="${quote.finalPrice || 0}" />
              </div>
              <div>
                <label class="field-label">Unitário médio</label>
                <input id="quote-edit-unit-price" class="input-field" type="number" step="0.01" value="${quote.unit || 0}" />
              </div>
            </div>
            ${canUseCommercialAdjustments() ? `
              <div class="field-row field-row--3">
                <div>
                  <label class="field-label">Cupom de desconto</label>
                  <input id="quote-edit-discount-code" class="input-field" type="text" placeholder="Ex: MAE10" value="${quote.discountCode || ''}" />
                </div>
                <div>
                  <label class="field-label">Desconto (%)</label>
                  <input id="quote-edit-discount-percent" class="input-field" type="number" min="0" step="0.01" value="${quote.discountPercent || 0}" />
                </div>
                <div>
                  <label class="field-label">Margem interna (%)</label>
                  <input id="quote-edit-margin-percent" class="input-field" type="number" min="0" step="0.01" value="${quote.marginPercent || 0}" />
                </div>
              </div>
              <div class="card card--dashed" style="margin:0;">
                <div class="card__body" style="padding:1rem;">
                  <p class="metric-card__eyebrow">Preço desejado do orçamento</p>
                  <div class="field-row field-row--3">
                    <div>
                      <label class="field-label">Preço desejado</label>
                      <input id="quote-edit-desired-price" class="input-field" type="number" step="0.01" placeholder="Ex: 25" value="${quote.desiredPrice || ''}" />
                      <p class="calc-helper-text">Digite o total que deseja cobrar.</p>
                    </div>
                    <div>
                      <label class="field-label">Aplicar preço</label>
                      <button id="quote-edit-apply-desired-price" type="button" class="btn-secondary" style="width:100%;height:44px;">Aplicar preço desejado</button>
                      <p class="calc-helper-text">Calcula a diferença automaticamente.</p>
                    </div>
                    <div>
                      <label class="field-label">Ajuste calculado</label>
                      <input id="quote-edit-manual-adjustment" class="input-field" type="number" step="0.01" value="${quote.manualAdjustment || 0}" />
                      <p class="calc-helper-text">Diferença entre itens e preço desejado.</p>
                    </div>
                  </div>
                  <div class="field-row field-row--3">
                    <div>
                      <label class="field-label">Exibição no PDF/WhatsApp</label>
                      <select id="quote-edit-manual-adjustment-visible" class="select-field">
                        <option value="hidden" ${quote.manualAdjustmentVisible ? '' : 'selected'}>Não mostrar</option>
                        <option value="visible" ${quote.manualAdjustmentVisible ? 'selected' : ''}>Mostrar como Custos operacionais</option>
                      </select>
                    </div>
                    <div>
                      <label class="field-label">Motivo interno</label>
                      <input id="quote-edit-manual-adjustment-note" class="input-field" type="text" placeholder="Ex: urgência, operação, frete" value="${quote.manualAdjustmentNote || ''}" />
                    </div>
                    <div>
                      <label class="field-label">Total final atual</label>
                      <input id="quote-edit-adjusted-total-preview" class="input-field" type="text" value="${quote.finalPrice ? formatCurrency(quote.finalPrice) : ''}" readonly />
                    </div>
                  </div>
                </div>
              </div>
            ` : renderCommercialLockedCallout()}
          `
        })}

        ${renderQuoteEditAccordionSection({
          id: 'items',
          eyebrow: 'Etapa 4',
          title: 'Itens do orçamento',
          summary: `${workingItems.length} produto(s) • ${formatCurrency(calculateQuoteItemsTotals(workingItems).finalPrice || quote.finalPrice || 0)}`,
          open: true,
          content: `
            <div class="quote-edit-add-product-box">
              <p class="metric-card__eyebrow">Adicionar produto cadastrado</p>
              <p class="section-subtitle" style="margin-bottom:1rem;">Inclua produtos já cadastrados sem refazer o orçamento do zero.</p>
              <div class="field-row field-row--3">
                <div>
                  <label class="field-label">Produto cadastrado</label>
                  <select id="quote-edit-add-product" class="select-field">
                    <option value="">Selecione um produto</option>
                    ${renderQuotePresetOptions()}
                  </select>
                </div>
                <div>
                  <label class="field-label">Quantidade</label>
                  <input id="quote-edit-add-product-qty" class="input-field" type="number" min="1" value="1" />
                </div>
                <div>
                  <label class="field-label">Preço calculado</label>
                  <input id="quote-edit-add-product-calculated" class="input-field" type="text" readonly placeholder="Selecione um produto" />
                </div>
              </div>
              <div class="field-row field-row--3">
                <div>
                  <label class="field-label">Preço unitário manual</label>
                  <input id="quote-edit-add-product-manual-price" class="input-field" type="number" step="0.01" min="0" placeholder="Opcional" />
                </div>
                <div>
                  <label class="field-label">Mostrar no PDF como</label>
                  <select id="quote-edit-add-product-reason" class="select-field">
                    <option value="auto">Automático</option>
                    <option value="operational">Custo Operacional</option>
                    <option value="discount">Desconto Aplicado</option>
                    <option value="hidden">Não mostrar</option>
                  </select>
                </div>
                <div>
                  <label class="field-label">Subtotal previsto</label>
                  <input id="quote-edit-add-product-subtotal" class="input-field" type="text" readonly />
                </div>
              </div>
              <div class="field-row field-row--2">
                <div>
                  <label class="field-label">Diferença comercial</label>
                  <input id="quote-edit-add-product-diff" class="input-field" type="text" readonly />
                </div>
                <div>
                  <label class="field-label">Adicionar</label>
                  <button id="quote-edit-add-product-btn" type="button" class="btn-secondary" style="width:100%;height:44px;">
                    <i class="fas fa-plus"></i>
                    <span>Incluir produto com este preço</span>
                  </button>
                </div>
              </div>
            </div>
            <div id="quote-edit-items-list">
              ${renderQuoteEditItemsManager(workingItems)}
            </div>
            <div>
              <label class="field-label">O que está incluso</label>
              <textarea id="quote-edit-include-list" class="textarea-field" rows="4">${includeText}</textarea>
            </div>
          `
        })}

        ${renderQuoteEditAccordionSection({
          id: 'finance',
          eyebrow: 'Leitura rápida',
          title: 'Resumo financeiro',
          summary: 'Insumos, operação, salários e lucro',
          content: `<div id="quote-edit-items-summary" class="quote-edit-items-summary quote-edit-items-summary--premium"></div>`
        })}

        ${renderQuoteEditAccordionSection({
          id: 'notes',
          eyebrow: 'Interno',
          title: 'Observações internas',
          summary: quote.notes ? 'Com observações registradas' : 'Sem observações',
          content: `
            <div>
              <label class="field-label">Observações</label>
              <textarea id="quote-edit-notes" class="textarea-field" rows="4">${quote.notes || ''}</textarea>
            </div>
          `
        })}
      </div>

      <div class="quote-edit-modal__actions">
        <button class="btn-secondary" type="button" data-close-quote-edit>Cancelar</button>
        <button class="btn-main" type="button" data-save-quote-edit>
          <i class="fas fa-save"></i>
          <span>Salvar alterações</span>
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  refreshQuoteEditItemsUI(overlay, workingItems, quote);

  ['#quote-edit-add-product', '#quote-edit-add-product-qty', '#quote-edit-add-product-manual-price'].forEach((selector) => {
    overlay.querySelector(selector)?.addEventListener('input', () => syncQuoteEditAddProductPreview(overlay));
    overlay.querySelector(selector)?.addEventListener('change', () => syncQuoteEditAddProductPreview(overlay));
  });

  overlay.querySelector('#quote-edit-add-product-btn')?.addEventListener('click', () => {
    const presetId = overlay.querySelector('#quote-edit-add-product')?.value || '';
    const qty = toNumber(overlay.querySelector('#quote-edit-add-product-qty')?.value) || 1;
    const manualUnitPrice = toNumber(overlay.querySelector('#quote-edit-add-product-manual-price')?.value) || 0;
    const reasonMode = overlay.querySelector('#quote-edit-add-product-reason')?.value || 'auto';
    const preset = Store.getState().productPresets.find((item) => item.id === presetId);
    if (!preset) {
      showToast('Selecione um produto cadastrado para incluir.', false);
      return;
    }
    const baseItem = createQuoteItemFromPreset(preset, qty);
    workingItems.push(applyManualUnitPriceToQuoteItem(baseItem, manualUnitPrice || getQuoteItemBaseUnitPrice(baseItem), reasonMode));
    overlay.querySelector('#quote-edit-add-product').value = '';
    overlay.querySelector('#quote-edit-add-product-qty').value = '1';
    overlay.querySelector('#quote-edit-add-product-manual-price').value = '';
    syncQuoteEditAddProductPreview(overlay);
    refreshQuoteEditItemsUI(overlay, workingItems, quote);
    showToast('Produto incluído no orçamento.');
  });

  overlay.addEventListener('click', (event) => {
    const removeButton = event.target.closest?.('[data-remove-quote-edit-item]');
    if (!removeButton) return;
    const itemId = removeButton.getAttribute('data-remove-quote-edit-item');
    workingItems = workingItems.filter((item) => item.id !== itemId);
    refreshQuoteEditItemsUI(overlay, workingItems, quote);
    showToast('Produto removido do orçamento.');
  });

  overlay.addEventListener('input', (event) => {
    const unitInput = event.target.closest?.('[data-edit-item-unit]');
    if (!unitInput) return;
    workingItems = recalculateWorkingItemFromInputs(overlay, workingItems, unitInput.getAttribute('data-edit-item-unit'));
    refreshQuoteEditItemsUI(overlay, workingItems, quote);
  });

  overlay.addEventListener('change', (event) => {
    const reasonSelect = event.target.closest?.('[data-edit-item-reason]');
    if (!reasonSelect) return;
    workingItems = recalculateWorkingItemFromInputs(overlay, workingItems, reasonSelect.getAttribute('data-edit-item-reason'));
    refreshQuoteEditItemsUI(overlay, workingItems, quote);
  });

  overlay.querySelector('#quote-edit-apply-desired-price')?.addEventListener('click', () => {
    applyQuoteEditDesiredPrice(overlay, quote);
  });

  ['#quote-edit-manual-adjustment', '#quote-edit-batch', '#quote-edit-final-price'].forEach((selector) => {
    const input = overlay.querySelector(selector);
    if (input) input.addEventListener('input', () => updateQuoteEditDesiredPricePreview(overlay, quote));
  });

  const close = () => overlay.remove();
  overlay.querySelectorAll('[data-close-quote-edit]').forEach((el) => el.addEventListener('click', close));

  overlay.querySelector('[data-save-quote-edit]')?.addEventListener('click', async () => {
    const items = Array.isArray(workingItems)
      ? workingItems.map((item) => ({
          ...item,
          productName: item.productName || item.name || item.title || 'Produto',
          quantity: toNumber(item.quantity || item.qty || item.batch || 1) || 1,
          baseUnitPrice: toNumber(item.baseUnitPrice || item.calculatedUnitPrice || item.originalUnitPrice || item.breakdown?.unitPrice || item.unitPrice || 0),
          calculatedUnitPrice: toNumber(item.calculatedUnitPrice || item.baseUnitPrice || item.originalUnitPrice || item.breakdown?.unitPrice || item.unitPrice || 0),
          originalUnitPrice: toNumber(item.originalUnitPrice || item.baseUnitPrice || item.calculatedUnitPrice || item.breakdown?.unitPrice || item.unitPrice || 0),
          unitPrice: toNumber(item.unitPrice || item.manualUnitPrice || item.unit || item.price || 0),
          manualUnitPrice: toNumber(item.manualUnitPrice || item.unitPrice || item.unit || item.price || 0),
          totalPrice: toNumber(item.totalPrice || item.total || item.subtotal || item.finalPrice || 0),
          manualPriceAdjustment: toNumber(item.manualPriceAdjustment || 0),
          manualPriceReasonMode: item.manualPriceReasonMode || 'auto',
          manualPriceReasonLabel: item.manualPriceReasonLabel || '',
          manualPriceVisible: Boolean(item.manualPriceVisible),
          totalCost: toNumber(item.totalCost || item.cost || 0),
          materialCost: toNumber(item.materialCost || item.breakdown?.materialCost || 0),
          operationalCost: toNumber(item.operationalCost || item.breakdown?.operationalCost || 0),
          laborCost: toNumber(item.laborCost || item.breakdown?.laborCost || 0),
          profitValue: toNumber(item.profitValue || item.breakdown?.profitValue || 0),
        }))
      : [];
    const itemTotals = calculateQuoteItemsTotals(items);
    const itemsMaterialCost = items.reduce((sum, item) => sum + toNumber(item.materialCost || item.breakdown?.materialCost || 0), 0);
    const itemsOperationalCost = items.reduce((sum, item) => sum + toNumber(item.operationalCost || item.breakdown?.operationalCost || 0), 0);
    const itemsLaborCost = items.reduce((sum, item) => sum + toNumber(item.laborCost || item.breakdown?.laborCost || 0), 0);
    const nextStatus = overlay.querySelector('#quote-edit-status')?.value || quote.status || 'created';
    const statusChanged = nextStatus !== (quote.status || 'created');

    const payload = normalizeQuoteFormData({
      customerName: overlay.querySelector('#quote-edit-customer-name')?.value?.trim() || '',
      customerPhone: overlay.querySelector('#quote-edit-customer-phone')?.value?.trim() || '',
      phone: overlay.querySelector('#quote-edit-customer-phone')?.value?.trim() || '',
      whatsapp: overlay.querySelector('#quote-edit-customer-phone')?.value?.trim() || '',
      customerWhatsapp: overlay.querySelector('#quote-edit-customer-phone')?.value?.trim() || '',
      customerEmail: overlay.querySelector('#quote-edit-customer-email')?.value?.trim() || '',
      campaignName: overlay.querySelector('#quote-edit-campaign-name')?.value?.trim() || 'Sem campanha',
      campaign: overlay.querySelector('#quote-edit-campaign-name')?.value?.trim() || 'Sem campanha',
      category: overlay.querySelector('#quote-edit-campaign-name')?.value?.trim() || 'Sem campanha',
      productName: overlay.querySelector('#quote-edit-product-name')?.value?.trim() || quote.productName || '',
      batch: toNumber(overlay.querySelector('#quote-edit-batch')?.value) || itemTotals.totalQuantity || 1,
      finalPrice: toNumber(overlay.querySelector('#quote-edit-final-price')?.value) || itemTotals.finalPrice || 0,
      unitPrice: toNumber(overlay.querySelector('#quote-edit-unit-price')?.value) || itemTotals.unitPrice || 0,
      deadlineText: overlay.querySelector('#quote-edit-deadline')?.value?.trim() || 'A combinar conforme agenda.',
      notes: overlay.querySelector('#quote-edit-notes')?.value?.trim() || '',
      includeListText: overlay.querySelector('#quote-edit-include-list')?.value || '',
      status: nextStatus,
      discountCode: canUseCommercialAdjustments() ? (overlay.querySelector('#quote-edit-discount-code')?.value?.trim() || '') : '',
      discountPercent: canUseCommercialAdjustments() ? (toNumber(overlay.querySelector('#quote-edit-discount-percent')?.value) || 0) : 0,
      marginPercent: canUseCommercialAdjustments() ? (toNumber(overlay.querySelector('#quote-edit-margin-percent')?.value) || 0) : 0,
      desiredPrice: canUseCommercialAdjustments() ? (toNumber(overlay.querySelector('#quote-edit-desired-price')?.value) || 0) : 0,
      manualAdjustment: canUseCommercialAdjustments() ? (toNumber(overlay.querySelector('#quote-edit-manual-adjustment')?.value) || 0) : 0,
      manualAdjustmentVisible: canUseCommercialAdjustments() ? (overlay.querySelector('#quote-edit-manual-adjustment-visible')?.value === 'visible') : false,
      manualAdjustmentNote: canUseCommercialAdjustments() ? (overlay.querySelector('#quote-edit-manual-adjustment-note')?.value?.trim() || '') : '',
      items,
      recipeItems: quote.recipeItems || [],
      laborCost: itemsLaborCost || quote.laborCost || 0,
      operationalCost: itemsOperationalCost || quote.operationalCost || 0,
      totalMatCost: itemsMaterialCost || quote.totalMatCost || itemTotals.totalCost || 0,
    });

    payload.financialSnapshot = createQuoteFinancialSnapshot(payload);

  if (!payload.productName || payload.finalPrice <= 0 || payload.batch <= 0) {
      showToast('Preencha corretamente título, quantidade e valor total.', false);
      return;
    }

    Store.updateQuote(quote.id, {
      ...payload,
      items: payload.items && payload.items.length ? payload.items : items,
      communicationPending: statusChanged ? true : quote.communicationPending,
    });

    await saveState?.(true);
    close();
    showToast('Orçamento atualizado com sucesso!');
    rerender?.();
  });
}

function openQuoteSendModal({ quote, rerender, saveState }) {
  if (!quote) return;

  document.querySelector('.quote-pdf-modal')?.remove();

  const overlay = document.createElement('div');
  overlay.className = 'quote-pdf-modal';
  overlay.innerHTML = `
    <div class="quote-pdf-modal__backdrop" data-close-pdf-modal></div>
    <div class="quote-pdf-modal__dialog quote-send-guide-modal" role="dialog" aria-modal="true" aria-label="Enviar orçamento com PDF e WhatsApp">
      <div class="quote-pdf-modal__head">
        <div>
          <p class="metric-card__eyebrow">Fluxo guiado de envio</p>
          <h3 class="section-title" style="font-size:1.45rem;">Primeiro salve o PDF, depois envie no WhatsApp</h3>
          <p class="section-subtitle" style="margin-bottom:0;">
            Esse fluxo evita que o cliente receba só a mensagem sem o arquivo profissional. Siga os passos abaixo para enviar orçamento com aparência completa.
          </p>
        </div>
        <button class="icon-btn" type="button" data-close-pdf-modal aria-label="Fechar"><i class="fas fa-times"></i></button>
      </div>

      <div class="quote-send-guide">
        <div class="quote-send-step quote-send-step--primary">
          <div class="quote-send-step__number">1</div>
          <div class="quote-send-step__content">
            <p class="metric-card__eyebrow">Passo obrigatório recomendado</p>
            <h4>Gerar e salvar PDF profissional</h4>
            <p>
              Abra a prévia do PDF, confira os itens, salve no computador ou celular e deixe o arquivo pronto para anexar na conversa.
            </p>
            <button class="btn-main quote-pdf-pulse" type="button" data-open-pdf-preview>
              <i class="fas fa-file-pdf"></i>
              <span>1º Abrir PDF para salvar</span>
            </button>
          </div>
        </div>

        <div class="quote-send-step">
          <div class="quote-send-step__number">2</div>
          <div class="quote-send-step__content">
            <p class="metric-card__eyebrow">Depois do PDF salvo</p>
            <h4>Enviar mensagem detalhada no WhatsApp</h4>
            <p>
              A mensagem já sai pronta com itens, quantidades, unitários, subtotais e total. Após abrir o WhatsApp, anexe manualmente o PDF salvo no passo 1.
            </p>
            <button class="btn-secondary" type="button" data-send-detailed-whatsapp>
              <i class="fab fa-whatsapp"></i>
              <span>2º Enviar mensagem detalhada</span>
            </button>
          </div>
        </div>
      </div>

      <div class="info-box quote-send-guide__warning">
        <strong>Por que o anexo é manual?</strong>
        <span>
          O WhatsApp não permite que um site anexe arquivos automaticamente por segurança. A automação prepara a mensagem e o PDF; o anexo precisa ser escolhido por você no momento do envio.
        </span>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelectorAll('[data-close-pdf-modal]').forEach((el) => el.addEventListener('click', close));
  overlay.querySelector('[data-open-pdf-preview]')?.addEventListener('click', () => openPdfPreview(quote));
  overlay.querySelector('[data-send-detailed-whatsapp]')?.addEventListener('click', () => {
    sendQuoteToWhatsapp(quote, { mode: 'quote', rerender, saveState });
  });
}

function renderDraftCartCard() {
  const draftItems = ensureDraftCart();
  if (!draftItems.length) return '';

  const totals = calculateQuoteItemsTotals(draftItems);

  return `
    <div class="card" style="margin-bottom:2rem;">
      <div class="card__body">
        <h3 class="section-title" style="font-size:1.4rem;">Carrinho vindo da Precificação</h3>
        <p class="section-subtitle">Itens prontos para virar orçamento</p>

        ${renderQuoteItemsPreview(draftItems)}

        <div class="card card--dashed" style="margin-top:1rem;">
          <div class="card__body">
            <div class="grid grid-3">
              <div>
                <p class="metric-card__eyebrow">Qtd total</p>
                <p class="table__title">${totals.totalQuantity || 0} un.</p>
              </div>
              <div>
                <p class="metric-card__eyebrow">Custo</p>
                <p class="table__title">${formatCurrency(totals.totalCost || 0)}</p>
              </div>
              <div>
                <p class="metric-card__eyebrow">Total</p>
                <p class="table__title" style="color:var(--brand-primary);">${formatCurrency(totals.finalPrice || 0)}</p>
              </div>
            </div>
          </div>
        </div>

        <button id="quote-use-cart-inline" type="button" class="btn-main" style="margin-top:1rem;width:100%;">
          Usar carrinho como orçamento
        </button>
      </div>
    </div>
  `;
}

function openPdfPreview(quote) {
  if (!isFeatureEnabled('quotePdf')) {
    openFeatureUpgradeModal('quotePdf');
    return;
  }

  const html = buildPdfHtml({
    quoteId: buildQuoteDisplayNumber(quote),
    date: quote.updatedAt || quote.createdAt || new Date(),
    customerName: quote.customerName || '',
    productName: quote.productName || '',
    batch: quote.batch || 1,
    finalPrice: quote.finalPrice || 0,
    unitPrice: quote.unit || 0,
    items: Array.isArray(quote.items) ? quote.items : [],
    recipeItems: quote.recipeItems || [],
    includeList: quote.includeList || [],
    notes: quote.notes ? [quote.notes] : [],
    deadlineText: quote.deadlineText || 'A combinar conforme agenda.',
    status: quote.status || 'created',
    quoteText: quote.quoteText || '',
    discountCode: quote.discountCode || '',
    discountPercent: quote.discountPercent || 0,
    discountValue: quote.discountValue || 0,
    priceBeforeDiscount: quote.priceBeforeDiscount || 0,
    marginPercent: quote.marginPercent || 0,
    manualAdjustment: quote.manualAdjustment || 0,
    manualAdjustmentVisible: Boolean(quote.manualAdjustmentVisible),
    manualAdjustmentNote: quote.manualAdjustmentNote || '',
    companyName: Store.getState().config?.companyName || '',
    pdfSubtitle: Store.getState().config?.pdfSubtitle || '',
    pdfFooter: Store.getState().config?.pdfFooter || '',
    pdfAccentColor: Store.getState().config?.pdfAccentColor || '',
    planKey: Store.getUser?.()?.plan || 'free',
    canEditPdfFooter: isFeatureEnabled('quotePdf'),
    canUsePdfIdentity: isFeatureEnabled('pdfIdentity'),
  });

  const popup = window.open('', '_blank', 'width=900,height=700');
  if (!popup) {
    showToast('Não foi possível abrir a prévia do PDF.', false);
    return;
  }

  popup.document.write(`
    <html lang="pt-BR">
      <head>
        <title>Prévia do orçamento</title>
        <meta charset="utf-8" />
      </head>
      <body style="margin:0;background:#f3f3f3;padding:24px;">
        <div style="max-width:900px;margin:0 auto;background:#fff;box-shadow:0 8px 30px rgba(0,0,0,.08);">
          ${html}
        </div>
      </body>
    </html>
  `);
  popup.document.close();
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  }
}

function getSiteUrl() {
  return 'https://cabanacriativa.com.br';
}

function getQuoteYear(quote = {}) {
  const rawDate = quote.createdAt || quote.updatedAt || quote.date || new Date();
  const parsed = new Date(rawDate);
  return Number.isFinite(parsed.getTime()) ? parsed.getFullYear() : new Date().getFullYear();
}

function buildQuoteDisplayNumber(quote = {}) {
  const state = Store.getState();
  const targetYear = getQuoteYear(quote);

  const quotesOfYear = (state.quotes || [])
    .filter((item) => getQuoteYear(item) === targetYear)
    .sort((a, b) => {
      const dateA = new Date(a.createdAt || a.updatedAt || 0).getTime();
      const dateB = new Date(b.createdAt || b.updatedAt || 0).getTime();

      if (dateA !== dateB) return dateA - dateB;

      return String(a.id || '').localeCompare(String(b.id || ''), 'pt-BR');
    });

  const index = quotesOfYear.findIndex((item) => String(item.id || '') === String(quote.id || ''));

  const sequence = index >= 0 ? index + 1 : quotesOfYear.length + 1;
  return `${String(sequence).padStart(4, '0')}/${targetYear}`;
}


function hydrateFormFromLastCalc(container) {
  const seed = getLastCalcSeed();
  if (!seed) {
    showToast('Nenhum cálculo recente encontrado.', false);
    return;
  }

  const fields = {
    '#quote-product-name': seed.productName,
    '#quote-batch': seed.batch,
    '#quote-final-price': seed.finalPrice,
    '#quote-unit-price': seed.unit,
    '#quote-deadline': seed.deadlineText,
    '#quote-notes': seed.notes,
    '#quote-status': seed.status,
  };

  Object.entries(fields).forEach(([selector, value]) => {
    const el = container.querySelector(selector);
    if (el) el.value = value ?? '';
  });

  const includeEl = container.querySelector('#quote-include-list');
  if (includeEl) includeEl.value = '';

  showToast('Último cálculo aplicado ao formulário!');
}

function hydrateFormFromCart(container) {
  const seed = getDraftCartSeed();
  if (!seed) {
    showToast('Nenhum item no carrinho.', false);
    return;
  }

  const fields = {
    '#quote-product-name': seed.productName,
    '#quote-batch': seed.batch,
    '#quote-final-price': seed.finalPrice,
    '#quote-unit-price': seed.unit,
    '#quote-deadline': seed.deadlineText,
    '#quote-notes': seed.notes,
    '#quote-status': seed.status,
  };

  Object.entries(fields).forEach(([selector, value]) => {
    const el = container.querySelector(selector);
    if (el) el.value = value ?? '';
  });

  showToast('Carrinho aplicado ao formulário!');
}


function getQuoteBaseTotalForDesiredPrice(container) {
  const editingQuote = getEditingQuote();
  const draftSeed = getDraftCartSeed();
  const currentItems =
    (editingQuote?.items && editingQuote.items.length)
      ? editingQuote.items
      : (draftSeed?.items && draftSeed.items.length)
        ? draftSeed.items
        : [];

  if (currentItems.length) {
    return calculateQuoteItemsTotals(currentItems).finalPrice || 0;
  }

  return toNumber(container.querySelector('#quote-final-price')?.value) || 0;
}

function updateDesiredPricePreview(container) {
  const baseTotal = getQuoteBaseTotalForDesiredPrice(container);
  const adjustment = toNumber(container.querySelector('#quote-manual-adjustment')?.value) || 0;
  const total = Math.max(baseTotal + adjustment, 0);
  const finalPriceInput = container.querySelector('#quote-final-price');
  const unitPriceInput = container.querySelector('#quote-unit-price');
  const batch = toNumber(container.querySelector('#quote-batch')?.value) || 1;
  const preview = container.querySelector('#quote-adjusted-total-preview');

  if (finalPriceInput) finalPriceInput.value = total.toFixed(2);
  if (unitPriceInput) unitPriceInput.value = (batch > 0 ? total / batch : total).toFixed(2);
  if (preview) preview.value = formatCurrency(total);
}

function applyDesiredQuotePrice(container) {
  const desired = toNumber(container.querySelector('#quote-desired-price')?.value) || 0;
  if (desired <= 0) {
    showToast('Informe um preço desejado válido.', false);
    return;
  }

  const baseTotal = getQuoteBaseTotalForDesiredPrice(container);
  const adjustment = desired - baseTotal;
  const adjustmentInput = container.querySelector('#quote-manual-adjustment');
  const visibleSelect = container.querySelector('#quote-manual-adjustment-visible');
  const noteInput = container.querySelector('#quote-manual-adjustment-note');

  if (adjustmentInput) adjustmentInput.value = adjustment.toFixed(2);

  if (visibleSelect && adjustment > 0) {
    visibleSelect.value = 'visible';
  }

  if (noteInput && adjustment > 0 && !noteInput.value) {
    noteInput.value = 'Custos operacionais';
  }

  updateDesiredPricePreview(container);
  showToast('Preço desejado aplicado ao orçamento.');
}


async function saveQuoteFromForm(container, rerender, saveState) {
  const state = Store.getState();
  const editingQuote = getEditingQuote();
  const draftSeed = getDraftCartSeed();

  const currentItems =
    (editingQuote?.items && editingQuote.items.length)
      ? editingQuote.items
      : (draftSeed?.items && draftSeed.items.length)
        ? draftSeed.items
        : [];

  const itemTotals = calculateQuoteItemsTotals(currentItems);

  const payload = normalizeQuoteFormData({
    customerName: container.querySelector('#quote-customer-name')?.value?.trim() || '',
    customerPhone: container.querySelector('#quote-customer-phone')?.value?.trim() || '',
    phone: container.querySelector('#quote-customer-phone')?.value?.trim() || '',
    whatsapp: container.querySelector('#quote-customer-phone')?.value?.trim() || '',
    customerWhatsapp: container.querySelector('#quote-customer-phone')?.value?.trim() || '',
    customerEmail: container.querySelector('#quote-customer-email')?.value?.trim() || '',
    campaignName: container.querySelector('#quote-campaign-name')?.value?.trim() || 'Sem campanha',
    campaign: container.querySelector('#quote-campaign-name')?.value?.trim() || 'Sem campanha',
    category: container.querySelector('#quote-campaign-name')?.value?.trim() || 'Sem campanha',
    productName: container.querySelector('#quote-product-name')?.value?.trim() || '',
    batch: toNumber(container.querySelector('#quote-batch')?.value) || itemTotals.totalQuantity || 1,
    finalPrice: toNumber(container.querySelector('#quote-final-price')?.value) || itemTotals.finalPrice || 0,
    unitPrice: toNumber(container.querySelector('#quote-unit-price')?.value) || itemTotals.unitPrice || 0,
    deadlineText: container.querySelector('#quote-deadline')?.value?.trim() || 'A combinar conforme agenda.',
    notes: container.querySelector('#quote-notes')?.value?.trim() || '',
    includeListText: container.querySelector('#quote-include-list')?.value || '',
    status: container.querySelector('#quote-status')?.value || 'created',
    discountCode: canUseCommercialAdjustments() ? (container.querySelector('#quote-discount-code')?.value?.trim() || '') : '',
    discountPercent: canUseCommercialAdjustments() ? (toNumber(container.querySelector('#quote-discount-percent')?.value) || 0) : 0,
    marginPercent: canUseCommercialAdjustments() ? (toNumber(container.querySelector('#quote-margin-percent')?.value) || 0) : 0,
        desiredPrice: canUseCommercialAdjustments() ? (toNumber(container.querySelector('#quote-desired-price')?.value) || 0) : 0,
manualAdjustment: canUseCommercialAdjustments() ? (toNumber(container.querySelector('#quote-manual-adjustment')?.value) || 0) : 0,
    manualAdjustmentVisible: canUseCommercialAdjustments() ? (container.querySelector('#quote-manual-adjustment-visible')?.value === 'visible') : false,
    manualAdjustmentNote: canUseCommercialAdjustments() ? (container.querySelector('#quote-manual-adjustment-note')?.value?.trim() || '') : '',
    items: currentItems,
    recipeItems: editingQuote?.recipeItems || state.lastCalc?.recipeItems || [],
    laborCost: editingQuote?.laborCost || state.lastCalc?.laborCost || 0,
    operationalCost: editingQuote?.operationalCost || state.lastCalc?.operationalCost || 0,
    totalMatCost: editingQuote?.totalMatCost || state.lastCalc?.materialCost || itemTotals.totalCost || 0,
  });

  if (!payload.productName || payload.finalPrice <= 0 || payload.batch <= 0) {
    showToast('Preencha corretamente título/produto, quantidade e valor total.', false);
    return;
  }

  if (editingQuote) {
    Store.updateQuote(editingQuote.id, payload);
    Store.clearEditing();
    showToast('Orçamento atualizado com sucesso!');
  } else {
    if (!canCreateResource('quotes')) {
      openResourceLimitModal('quotes');
      return;
    }
    Store.addQuote(payload);

    if (currentItems.length && Store.clearDraftQuoteItems) {
      Store.clearDraftQuoteItems();
    } else if (currentItems.length) {
      Store.getState().draftQuoteItems = [];
    }

    showToast('Orçamento criado com sucesso!');
  }

  await saveState?.(true);
  rerender();
}

async function duplicateQuote(id, rerender, saveState) {
  const quote = Store.getState().quotes.find((item) => item.id === id);
  if (!quote) return;

  if (!canCreateResource('quotes')) {
    openResourceLimitModal('quotes');
    return;
  }

  const duplicatedQuote = {
    ...quote,
    id: undefined,
    status: 'created',
    productName: `${quote.productName || 'Orçamento'} (cópia)`,
    customerName: quote.customerName,
    items: Array.isArray(quote.items) ? quote.items : [],
  };
  duplicatedQuote.financialSnapshot = createQuoteFinancialSnapshot(duplicatedQuote);

  Store.addQuote(duplicatedQuote);

  await saveState?.(true);
  showToast('Orçamento duplicado!');
  rerender();
}

async function updateQuoteStatus(id, newStatus, rerender, saveState) {
  const quote = Store.getState().quotes.find((item) => item.id === id);
  if (!quote) return;

  Store.updateQuote(id, {
    status: newStatus,
    communicationPending: true,
    quoteText: buildQuoteText({
      productName: quote.productName,
      customerName: quote.customerName,
      batch: quote.batch,
      finalPrice: quote.finalPrice,
      unitPrice: quote.unit,
      items: quote.items || [],
      includeList: quote.includeList || [],
      deadlineText: quote.deadlineText || 'A combinar conforme agenda.',
      notes: quote.notes || '',
      discountCode: quote.discountCode || '',
      discountPercent: quote.discountPercent || 0,
      discountValue: quote.discountValue || 0,
      priceBeforeDiscount: quote.priceBeforeDiscount || 0,
        manualAdjustment: quote.manualAdjustment || 0,
        manualAdjustmentVisible: Boolean(quote.manualAdjustmentVisible),
      }),
  });

  await saveState?.(true);
  showToast('Status atualizado!');
  rerender();
}

function bindQuoteEvents(container, rerender, saveState) {
  const form = container.querySelector('#quote-form');
  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      await saveQuoteFromForm(container, rerender, saveState);
    });
  }

  const cancelButton = container.querySelector('#quote-cancel-btn');
  if (cancelButton) {
    cancelButton.addEventListener('click', () => {
      Store.clearEditing();
      rerender();
    });
  }

  const useLastCalc = container.querySelector('#quote-use-lastcalc-btn');
  if (useLastCalc) {
    useLastCalc.addEventListener('click', () => {
      hydrateFormFromLastCalc(container);
    });
  }

  const useLastCalcInline = container.querySelector('#quote-use-lastcalc-inline');
  if (useLastCalcInline) {
    useLastCalcInline.addEventListener('click', () => {
      Store.clearEditing();
      rerender();
      setTimeout(() => hydrateFormFromLastCalc(container), 30);
    });
  }

  const useCartInline = container.querySelector('#quote-use-cart-inline');
  if (useCartInline) {
    useCartInline.addEventListener('click', () => {
      Store.clearEditing();
      rerender();
      setTimeout(() => hydrateFormFromCart(container), 30);
    });
  }

  container.querySelectorAll('[data-load-cart-item]').forEach((button) => {
    button.addEventListener('click', () => {
      showToast('Para editar um item específico, volte à aba Precificação e use Editar no item do orçamento.', false);
    });
  });

  bindCommercialUpgradeButtons(container);

  const applyDesiredPriceButton = container.querySelector('#quote-apply-desired-price');
  if (applyDesiredPriceButton) {
    applyDesiredPriceButton.addEventListener('click', () => applyDesiredQuotePrice(container));
  }

  ['#quote-manual-adjustment', '#quote-batch', '#quote-final-price'].forEach((selector) => {
    const input = container.querySelector(selector);
    if (input) input.addEventListener('input', () => updateDesiredPricePreview(container));
  });

  let quoteSearchTimeout = null;
  const quoteHistorySearch = container.querySelector('#quote-history-search');
  if (quoteHistorySearch) {
    quoteHistorySearch.addEventListener('input', () => {
      clearTimeout(quoteSearchTimeout);

      const currentValue = quoteHistorySearch.value || '';
      if (currentValue.length > 0 && currentValue.length < 3) {
        return;
      }

      quoteSearchTimeout = setTimeout(() => {
        quoteHistoryFilters.search = currentValue;
        rerender();
      }, 350);
    });

    quoteHistorySearch.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        clearTimeout(quoteSearchTimeout);
        const currentValue = quoteHistorySearch.value || '';
        if (currentValue.length >= 3 || currentValue.length === 0) {
          quoteHistoryFilters.search = currentValue;
          rerender();
        }
      }
    });
  }

  const quoteHistoryCampaign = container.querySelector('#quote-history-campaign');
  if (quoteHistoryCampaign) {
    quoteHistoryCampaign.addEventListener('change', () => {
      quoteHistoryFilters.campaign = quoteHistoryCampaign.value || 'all';
      rerender();
    });
  }

  ['#quote-history-date-start', '#quote-history-date-end'].forEach((selector) => {
    const input = container.querySelector(selector);
    if (input) {
      input.addEventListener('change', () => {
        quoteHistoryFilters.dateStart = container.querySelector('#quote-history-date-start')?.value || '';
        quoteHistoryFilters.dateEnd = container.querySelector('#quote-history-date-end')?.value || '';
        rerender();
      });
    }
  });

  const quoteHistoryStatus = container.querySelector('#quote-history-status');
  if (quoteHistoryStatus) {
    quoteHistoryStatus.addEventListener('change', () => {
      quoteHistoryFilters.status = quoteHistoryStatus.value || 'all';
      rerender();
    });
  }

  const quoteHistoryOrder = container.querySelector('#quote-history-order');
  if (quoteHistoryOrder) {
    quoteHistoryOrder.addEventListener('change', () => {
      quoteHistoryFilters.order = quoteHistoryOrder.value || 'recent';
      rerender();
    });
  }

  container.querySelectorAll('[data-clear-quote-filters]').forEach((button) => {
    button.addEventListener('click', () => {
      quoteHistoryFilters = { search: '', status: 'all', campaign: 'all', dateStart: '', dateEnd: '', order: 'recent' };
      rerender();
    });
  });

  container.querySelectorAll('[data-go-calc]').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelector('[data-view="calc"]')?.click();
    });
  });

  container.querySelectorAll('[data-go-premium]').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelector('[data-view="premium"]')?.click();
    });
  });

  container.querySelectorAll('[data-open-quote-actions]').forEach((button) => {
    button.addEventListener('click', () => {
      const quote = Store.getState().quotes.find((item) => item.id === button.getAttribute('data-open-quote-actions'));
      if (!quote) return;
      openQuoteActionsModal({ quote, rerender, saveState });
    });
  });

  container.querySelectorAll('[data-edit-quote]').forEach((button) => {
    button.addEventListener('click', () => {
      const quote = Store.getState().quotes.find((item) => item.id === button.getAttribute('data-edit-quote'));
      if (!quote) return;
      openQuoteEditModal({ quote, rerender, saveState });
    });
  });

  container.querySelectorAll('[data-duplicate-quote]').forEach((button) => {
    button.addEventListener('click', async () => {
      await duplicateQuote(button.getAttribute('data-duplicate-quote'), rerender, saveState);
    });
  });

  container.querySelectorAll('[data-finance-quote]').forEach((button) => {
    button.addEventListener('click', () => {
      const quote = Store.getState().quotes.find((item) => item.id === button.getAttribute('data-finance-quote'));
      if (quote) openQuoteFinanceModal(quote);
    });
  });

  container.querySelectorAll('[data-delete-quote]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.getAttribute('data-delete-quote');
      const quote = Store.getState().quotes.find((item) => item.id === id);
      const confirmed = window.confirm(`Excluir o orçamento de ${quote?.customerName || 'cliente não informado'}?`);
      if (!confirmed) return;
      Store.removeQuote(id);
      if (Store.getState().ui.editingScope === 'quotes' && Store.getState().ui.editingId === id) {
        Store.clearEditing();
      }
      await saveState?.(true);
      showToast('Orçamento removido.');
      rerender();
    });
  });

  container.querySelectorAll('[data-copy-quote]').forEach((button) => {
    button.addEventListener('click', async () => {
      const quote = Store.getState().quotes.find((item) => item.id === button.getAttribute('data-copy-quote'));
      if (!quote) return;

      const ok = await copyText(quote.quoteText || '');
      showToast(ok ? 'Mensagem copiada!' : 'Não foi possível copiar.', ok);
    });
  });

  container.querySelectorAll('[data-send-whatsapp]').forEach((button) => {
    button.addEventListener('click', () => {
      const quote = Store.getState().quotes.find((item) => item.id === button.getAttribute('data-send-whatsapp'));
      if (!quote) return;
      openQuoteSendModal({ quote, rerender, saveState });
    });
  });

  container.querySelectorAll('[data-preview-pdf]').forEach((button) => {
    button.addEventListener('click', () => {
      const quote = Store.getState().quotes.find((item) => item.id === button.getAttribute('data-preview-pdf'));
      if (!quote) return;
      openQuoteSendModal({ quote, rerender, saveState });
    });
  });

  container.querySelectorAll('[data-upgrade-history]').forEach((button) => {
    button.addEventListener('click', () => openFeatureUpgradeModal('advancedHistory'));
  });

  container.querySelectorAll('[data-status-select]').forEach((select) => {
    select.addEventListener('change', async () => {
      await updateQuoteStatus(
        select.getAttribute('data-status-select'),
        select.value,
        rerender,
        saveState
      );
    });
  });

  container.querySelectorAll('[data-send-status-msg], [data-copy-status-msg]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.getAttribute('data-send-status-msg') || button.getAttribute('data-copy-status-msg');
      const quote = Store.getState().quotes.find((item) => item.id === id);
      if (!quote) return;
      sendQuoteToWhatsapp(quote, { mode: 'status', rerender, saveState });
    });
  });
}

export function renderQuotes(container, { saveState } = {}) {
  const rerender = () => renderQuotes(container, { saveState });
  const quotes = Store.getState().quotes || [];

  container.innerHTML = `
    <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(280px,340px);align-items:start;gap:1.5rem;">
      <div class="grid" style="gap:1.5rem;">
        ${renderLastCalcCard()}
        ${renderDraftCartCard()}
        <div class="card">
          <div class="card__body">
            <div style="display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;flex-wrap:wrap;margin-bottom:.75rem;">
              <div>
                <h3 class="section-title" style="font-size:1.4rem;margin-bottom:.25rem;">Histórico de orçamentos</h3>
                <p class="section-subtitle" style="margin-bottom:0;">Mais recentes, maior valor ou menor valor. Use filtros para encontrar clientes e status rapidamente.</p>
              </div>
              <button class="btn-secondary" type="button" data-go-calc>
                <i class="fas fa-calculator"></i>
                <span>Ir para Precificação</span>
              </button>
            </div>
            ${renderQuoteList(quotes)}
          </div>
        </div>
      </div>

      <aside class="card quote-plan-cta">
        <div class="card__body">
          <p class="metric-card__eyebrow">Venda com mais controle</p>
          <h3 class="section-title" style="font-size:1.35rem;">Transforme orçamento em rotina comercial</h3>
          <p class="section-subtitle">PDF profissional, WhatsApp guiado, cupons, margem e identidade visual ajudam a organizar a venda e aumentar a percepção de valor.</p>
          <button class="btn-main" type="button" data-go-premium>
            <i class="fas fa-crown"></i>
            <span>Conhecer todos os planos</span>
          </button>
        </div>
      </aside>
    </div>
  `;

  bindQuoteEvents(container, rerender, saveState);
}