import { Store } from '../store.js';
import { APP_CONFIG } from '../config/app-config.js';
import { getHelp } from '../config/help-content.js';
import { buildPricingBreakdown, buildPricingModeComparison } from '../services/pricingservice.js';
import { createQuoteRecord, getQuoteStatusOptions } from '../services/quoteservice.js';
import { formatCurrency, toNumber } from '../ui/formatters.js';
import { createInlineHelp } from '../ui/tooltip.js';
import { createInfoCard } from '../ui/infocard.js';
import { showToast } from '../ui/toast.js';
import { canCreateResource, getResourceLimitMessage, isFeatureEnabled } from '../services/accessservice.js';

function ensureDraftCart() {
  const state = Store.getState();
  if (!Array.isArray(state.draftQuoteItems)) state.draftQuoteItems = [];
  return state.draftQuoteItems;
}

function createLocalId(prefix = 'item') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getStockOptions(selectedId = '') {
  return Store.getState().stock.map((item) => `
    <option value="${item.id}" data-unit="${item.unit}" data-type="${item.tipo || ''}" data-area-consumption="${item.consumoPorArea || 0}" ${String(selectedId) === String(item.id) ? 'selected' : ''}>
      ${item.nome} (${formatCurrency(item.unit)})
    </option>
  `).join('');
}

function recipeRowTemplate(selectedId = '', qty = '') {
  return `
    <div class="recipe-row card" style="border-radius:1.5rem;">
      <div class="card__body" style="padding:1rem;">
        <div class="field-row" style="grid-template-columns:minmax(0,1fr) 120px auto;">
          <div>
            <label class="field-label">Insumo da receita unitária</label>
            <select class="select-field recipe-sel">
              <option value="">Selecione...</option>
              ${getStockOptions(selectedId)}
            </select>
          </div>
          <div>
            <label class="field-label">Qtd p/ 1 un.</label>
            <input class="input-field recipe-qty" type="number" step="0.01" value="${qty}" placeholder="0" />
          </div>
          <div style="display:flex;align-items:end;">
            <button type="button" class="btn-ghost recipe-remove" style="color:#c53030;"><i class="fas fa-trash"></i></button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function getPresetCategory(preset = {}) {
  return String(preset.categoria || preset.category || preset.tipo || 'Sem categoria').trim() || 'Sem categoria';
}

function renderPresetOptions(selectedId = '') {
  const groups = new Map();

  Store.getState().productPresets.forEach((preset) => {
    const category = getPresetCategory(preset);
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(preset);
  });

  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([category, presets]) => {
    const categoryLabel = String(category || 'Sem categoria').toUpperCase();
    const options = presets
      .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'))
      .map((preset) => `
        <option value="${preset.id}" ${String(selectedId) === String(preset.id) ? 'selected' : ''}>   ${preset.nome}</option>
      `).join('');

    return `
      <option value="" disabled class="preset-category-option">━━ ${categoryLabel}</option>
      ${options}
    `;
  }).join('');
}


function renderPresetCategoryCards(selectedId = '') {
  const presets = Store.getState().productPresets || [];
  if (!presets.length) {
    return `<div class="empty-state" style="padding:1.5rem;">Nenhum produto cadastrado ainda.</div>`;
  }
  const groups = new Map();
  presets.forEach((preset) => {
    const category = getPresetCategory(preset);
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(preset);
  });
  return `<div class="calc-preset-accordion-list">
    ${[...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([category, items], index) => `
      <details class="quote-edit-accordion calc-preset-accordion" ${index === 0 ? 'open' : ''}>
        <summary class="quote-edit-accordion__summary">
          <span class="quote-edit-accordion__icon"><i class="fas fa-chevron-down"></i></span>
          <span class="quote-edit-accordion__text"><strong>${category}</strong><small>${items.length} produto(s) cadastrados</small></span>
        </summary>
        <div class="quote-edit-accordion__content calc-preset-card-grid">
          ${items.sort((a, b) => String(a.nome || a.productName || '').localeCompare(String(b.nome || b.productName || ''), 'pt-BR')).map((preset) => `
            <button type="button" class="calc-preset-card ${String(selectedId) === String(preset.id) ? 'is-active' : ''}" data-select-preset="${preset.id}">
              <span><strong>${preset.nome || preset.productName || 'Produto cadastrado'}</strong><small>${getPresetCategory(preset)}</small></span>
              <i class="fas fa-check-circle"></i>
            </button>
          `).join('')}
        </div>
      </details>
    `).join('')}
  </div>`;
}

function getCartItemManualPrice(item = {}) {
  return toNumber(item.manualCommercialPrice || item.breakdown?.manualCommercialPrice || 0);
}


function getCartItemEffectiveTotal(item = {}) {
  const manual = getCartItemManualPrice(item);
  if (manual > 0) return manual;
  return toNumber(item.totalPrice || item.finalPrice || item.subtotal || item.breakdown?.finalPrice || 0);
}

function getCartItemEffectiveUnitPrice(item = {}) {
  const quantity = Math.max(toNumber(item.quantity), 1);
  const manual = getCartItemManualPrice(item);
  if (manual > 0) return manual / quantity;
  return toNumber(item.unitPrice || item.breakdown?.unitPrice || (getCartItemEffectiveTotal(item) / quantity));
}

function getCartItemEffectiveProfit(item = {}) {
  return getCartItemEffectiveTotal(item) - toNumber(item.totalCost || item.breakdown?.totalCost || 0);
}

function normalizeCartItemForQuote(item = {}) {
  const totalPrice = getCartItemEffectiveTotal(item);
  const unitPrice = getCartItemEffectiveUnitPrice(item);
  const profitValue = getCartItemEffectiveProfit(item);
  return {
    ...item,
    unitPrice,
    totalPrice,
    subtotal: totalPrice,
    finalPrice: totalPrice,
    profitValue,
    manualCommercialPrice: getCartItemManualPrice(item),
    breakdown: item.breakdown ? {
      ...item.breakdown,
      unitPrice,
      finalPrice: totalPrice,
      profitValue,
      manualCommercialPrice: getCartItemManualPrice(item),
      commercialMarginPercent: totalPrice > 0 ? (profitValue / totalPrice) * 100 : 0,
    } : item.breakdown,
  };
}

function applyCartItemBreakdown(cart, index, rawBreakdown, manualValue) {
  const breakdown = applyManualCommercialPrice(rawBreakdown, manualValue);
  if (!breakdown.productName || breakdown.finalPrice <= 0 || breakdown.quantity <= 0) return null;
  const current = cart[index] || {};
  const normalized = normalizeCartItemForQuote({
    ...current,
    productName: breakdown.productName,
    quantity: breakdown.quantity,
    unitPrice: breakdown.unitPrice,
    totalPrice: breakdown.finalPrice,
    unitCost: breakdown.unitCost,
    totalCost: breakdown.totalCost,
    profitValue: breakdown.profitValue,
    manualCommercialPrice: breakdown.manualCommercialPrice || 0,
    calculatedFinalPrice: breakdown.calculatedFinalPrice || rawBreakdown.finalPrice,
    commercialMarginPercent: breakdown.commercialMarginPercent,
    timeMinutes: breakdown.timeMinutes,
    recipeItems: breakdown.recipeItems,
    breakdown,
    updatedAt: new Date().toISOString(),
  });
  cart[index] = normalized;
  return normalized;
}

function renderProductWorkflowHeader(activeStep = 'start') {
  const steps = [
    { key: 'start', number: 1, title: 'Escolher', text: 'Produto novo ou cadastrado' },
    { key: 'order', number: 2, title: 'Pedido', text: 'Quantidade e lucro' },
    { key: 'result', number: 3, title: 'Preço', text: 'Conferir e adicionar' },
  ];

  return `
    <div class="calc-flow-steps" aria-label="Fluxo de precificação">
      ${steps.map((step) => `
        <div class="calc-flow-step ${step.key === activeStep ? 'active' : ''}">
          <span class="calc-flow-step__number">${step.number}</span>
          <div>
            <strong>${step.title}</strong>
            <small>${step.text}</small>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderRecipeSection() {
  const helpRecipe = getHelp('calc', 'recipe');
  const state = Store.getState();

  return `
    <section class="card calc-flow-shell">
      <div class="card__body">
        ${renderProductWorkflowHeader('start')}

        <div class="calc-step-panel" data-calc-step="start">
          <div class="calc-section-heading">
            <div>
              <p class="metric-card__eyebrow">Precificação guiada</p>
              <h3 class="section-title">O que você quer fazer agora?</h3>
              <p class="section-subtitle">Escolha uma ação por vez. Isso evita tela cheia demais e deixa o fluxo mais parecido com aplicativo.</p>
            </div>
          </div>

          <div class="grid grid-2 calc-action-grid">
            <button id="calc-open-products" type="button" class="card calc-action-card">
              <div class="card__body">
                <span class="calc-action-card__icon"><i class="fas fa-box-open"></i></span>
                <p class="metric-card__eyebrow">Mais rápido</p>
                <p class="table__title">Usar produto cadastrado</p>
                <p class="calc-helper-text">Escolha uma receita já salva e informe apenas a quantidade e o lucro deste pedido.</p>
              </div>
            </button>

            <button id="calc-open-new-product" type="button" class="card calc-action-card">
              <div class="card__body">
                <span class="calc-action-card__icon"><i class="fas fa-plus"></i></span>
                <p class="metric-card__eyebrow">Nova receita</p>
                <p class="table__title">Cadastrar produto novo</p>
                <p class="calc-helper-text">Crie a receita de 1 unidade com materiais, tempo e área de impressão. Depois salve para usar de novo.</p>
              </div>
            </button>
          </div>

          <div class="info-box" style="margin-top:1rem;">
            O cálculo continua sendo feito por unidade. Primeiro escolha ou cadastre o produto. Depois informe quantas unidades o cliente pediu.
          </div>
        </div>

        <div class="calc-step-panel hidden" data-calc-step="products">
          <div class="calc-section-heading">
            <div>
              <p class="metric-card__eyebrow">Produto cadastrado</p>
              <h3 class="section-title">Escolha uma receita salva</h3>
              <p class="section-subtitle">A lista já pode ser organizada por categoria. O campo de busca foi removido para evitar falsa expectativa.</p>
            </div>
            <button type="button" class="btn-ghost calc-step-back" data-calc-back="start"><i class="fas fa-arrow-left"></i><span>Voltar</span></button>
          </div>

          <div class="card card--dashed calc-choice-card">
            <div class="card__body" style="padding:1rem;">
              <details class="quote-edit-accordion calc-main-accordion" open>
                <summary class="quote-edit-accordion__summary">
                  <span class="quote-edit-accordion__icon"><i class="fas fa-chevron-down"></i></span>
                  <span class="quote-edit-accordion__text"><strong>Produtos cadastrados por categoria</strong><small>Toque numa categoria e selecione o produto sem enfrentar uma lista gigante.</small></span>
                </summary>
                <div class="quote-edit-accordion__content">
                  <select id="calc-preset-select" class="select-field calc-hidden-select" aria-label="Produto cadastrado">
                    <option value="">Selecione um produto cadastrado</option>
                    ${renderPresetOptions()}
                  </select>
                  <div id="calc-preset-category-cards">${renderPresetCategoryCards()}</div>
                  <button id="apply-preset-btn" type="button" class="btn-main" style="width:100%;margin-top:1rem;">
                    <i class="fas fa-check-circle"></i>
                    <span>Usar produto selecionado</span>
                  </button>
                </div>
              </details>

              <details class="quote-edit-accordion calc-main-accordion">
                <summary class="quote-edit-accordion__summary">
                  <span class="quote-edit-accordion__icon"><i class="fas fa-chevron-down"></i></span>
                  <span class="quote-edit-accordion__text"><strong>Gerenciar produto cadastrado</strong><small>Editar receita, duplicar ou excluir o produto selecionado.</small></span>
                </summary>
                <div class="quote-edit-accordion__content">
                  <div class="calc-small-actions">
                    <button id="edit-preset-btn" type="button" class="btn-ghost btn-icon-action" title="Editar receita" aria-label="Editar receita"><i class="fas fa-pen"></i></button>
                    <button id="duplicate-preset-btn" type="button" class="btn-ghost btn-icon-action" title="Duplicar" aria-label="Duplicar"><i class="fas fa-copy"></i></button>
                    <button id="delete-preset-btn" type="button" class="btn-ghost btn-icon-action btn-icon-action--danger danger-soft" title="Excluir" aria-label="Excluir"><i class="fas fa-trash"></i></button>
                  </div>
                </div>
              </details>
            </div>
          </div>
        </div>

        <div class="calc-step-panel hidden" data-calc-step="new-product">
          <div class="calc-section-heading">
            <div>
              <p class="metric-card__eyebrow">Receita de 1 unidade</p>
              <h3 class="section-title">Cadastrar produto novo</h3>
              <p class="section-subtitle">Preencha somente o que será usado para produzir 1 unidade do produto.</p>
            </div>
            <button type="button" class="btn-ghost calc-step-back" data-calc-back="start"><i class="fas fa-arrow-left"></i><span>Voltar</span></button>
          </div>

          <div class="field-group">
            <div class="field-row">
              <div>
                <label class="field-label">Nome do produto</label>
                <input id="calc-product-name" class="input-field" type="text" placeholder="Ex: Painel 50x50, Caixa Milk, Foto 10x15" value="${APP_CONFIG.defaultQuote.productName}" />
              </div>
              <div>
                <label class="field-label">Categoria</label>
                <input id="calc-product-category" class="input-field" type="text" list="calc-category-list" placeholder="Ex: Painéis, Caixas, Fotos" />
                <datalist id="calc-category-list">
                  ${[...new Set((state.productPresets || []).map(getPresetCategory))].map((category) => `<option value="${category}"></option>`).join('')}
                </datalist>
                <p class="calc-helper-text">Digite uma categoria nova ou reaproveite uma já existente.</p>
              </div>
            </div>

            <div class="field-row">
              <div>
                <label class="field-label">Horas por unidade</label>
                <input id="calc-time-hours" class="input-field" type="number" min="0" value="0" />
              </div>
              <div>
                <label class="field-label">Minutos por unidade</label>
                <input id="calc-time-minutes" class="input-field" type="number" min="0" max="59" value="30" />
              </div>
            </div>

            <div>
              <label class="field-label">Área de impressão</label>
              <select id="calc-print-area" class="select-field">
                <option value="25">Até 25% da folha</option>
                <option value="50">Até 50% da folha</option>
                <option value="75">Até 75% da folha</option>
                <option value="100" selected>100% da folha</option>
              </select>
              <p class="calc-helper-text">Use este campo principalmente para produtos impressos. Ele ajuda a estimar o consumo de tinta.</p>
            </div>

            <div class="card calc-recipe-card">
              <div class="card__body" style="padding:1rem;">
                <div class="calc-section-heading">
                  <div>
                    <p class="metric-card__eyebrow">Materiais usados</p>
                    <h3 class="section-title" style="font-size:1.35rem;">O que vai em 1 unidade</h3>
                    <p class="section-subtitle">${createInlineHelp({ label: 'Informe somente o consumo para produzir 1 unidade', help: helpRecipe })}</p>
                  </div>
                </div>

                <div class="info-box" style="margin-bottom:1rem;">
                  Preencha como se fosse produzir apenas <strong>1 unidade</strong>. A quantidade pedida pelo cliente será informada no próximo passo.
                </div>

                <div id="recipe-list" class="grid" style="gap:1rem;">${recipeRowTemplate()}</div>
                <div style="margin-top:1rem;">
                  <button id="add-recipe-row" type="button" class="btn-secondary" style="width:100%;">
                    <i class="fas fa-plus"></i>
                    <span>Adicionar material usado em 1 unidade</span>
                  </button>
                </div>
              </div>
            </div>

            <div class="calc-order-actions">
              <button id="save-preset-btn" type="button" class="btn-secondary">
                <i class="fas fa-save"></i>
                <span>Salvar como produto cadastrado</span>
              </button>
              <button id="update-preset-btn" type="button" class="btn-ghost hidden">
                <i class="fas fa-pen"></i>
                <span>Atualizar produto salvo</span>
              </button>
            </div>
          </div>
        </div>

        <div class="calc-step-panel hidden" data-calc-step="order">
          <div class="calc-section-heading">
            <div>
              <p class="metric-card__eyebrow">Pedido do cliente</p>
              <h3 class="section-title">Quantidade e lucro</h3>
              <p class="section-subtitle">Agora informe quantas unidades deste produto entram no orçamento e qual lucro deseja aplicar.</p>
            </div>
            <button type="button" class="btn-ghost calc-step-back" data-calc-back="start"><i class="fas fa-arrow-left"></i><span>Voltar</span></button>
          </div>

          <div class="calc-selected-product-card">
            <div>
              <p class="metric-card__eyebrow">Produto selecionado</p>
              <p class="table__title" id="calc-selected-product-name">${APP_CONFIG.defaultQuote.productName}</p>
              <p class="calc-helper-text" id="calc-selected-product-meta">Receita carregada. Informe quantidade e lucro para gerar o item.</p>
            </div>
            <button type="button" class="btn-ghost" data-calc-back="products"><i class="fas fa-exchange-alt"></i><span>Trocar produto</span></button>
          </div>

          <div class="field-row" style="margin-top:1rem;">
            <div>
              <label class="field-label">Quantidade deste produto</label>
              <input id="calc-order-qty" class="input-field" type="number" min="1" value="1" />
              <p class="calc-helper-text">Aqui é a quantidade total deste produto no orçamento.</p>
            </div>
            <div>
              <label class="field-label">${createInlineHelp({ label: 'Lucro desejado (%)', help: getHelp('calc', 'profitValue') })}</label>
              <input id="calc-profit" class="input-field" type="number" min="0" value="${state.config.profitTarget}" />
              <p class="calc-helper-text">Lucro não é salário. É o dinheiro que sobra para reinvestir, guardar ou distribuir.</p>
            </div>
          </div>

          <div class="calc-order-actions">
            <button id="add-to-quote-btn-inline" type="button" class="btn-main">
              <i class="fas fa-cart-plus"></i>
              <span>Adicionar produto selecionado</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderProductionSection() {
  return '';
}

function renderPricingModeNotice() {
  const pricingMode = Store.getState().config.pricingMode === 'pro' ? 'pro' : 'basic';

  return `
    <section class="card">
      <div class="card__body" style="padding:1rem;">
        <p class="metric-card__eyebrow">Modo de precificação</p>
        <p class="table__title">${pricingMode === 'pro' ? 'Profissional' : 'Básico'}</p>
        <p style="margin:.5rem 0 0;font-size:.82rem;line-height:1.6;color:rgba(51,51,51,.68);">
          ${
            pricingMode === 'pro'
              ? 'Este cálculo inclui pró-labore/equipe e depreciação na hora técnica.'
              : 'Este cálculo simplifica a formação do preço. Ative o modo profissional para incluir salário, equipe e depreciação no custo real.'
          }
        </p>
      </div>
    </section>
  `;
}

function getIntelligenceColor(health = 'boa') {
  if (health === 'baixa') return '#e53e3e';
  if (health === 'media') return '#d69e2e';
  return '#38a169';
}


function safePercent(value = 0) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function getMainPriceDriver(analysis = {}) {
  const factors = [
    {
      label: 'tempo de produção',
      icon: '⏱️',
      share: safePercent(analysis.laborShare),
      simple: 'Esse produto demora bastante para ser feito.',
      meaning: 'Quando o produto toma muito tempo, o salário de quem produz pesa mais no preço.',
    },
    {
      label: 'estrutura do negócio',
      icon: '🏠',
      share: safePercent(analysis.operationalShare),
      simple: 'Parte do preço vem dos custos para manter a empresa funcionando.',
      meaning: 'Aqui entram energia, internet, ferramentas, depreciação e outros custos da operação.',
    },
    {
      label: 'materiais e tinta',
      icon: '📦',
      share: safePercent(analysis.materialShare),
      simple: 'Os insumos também participam do preço final.',
      meaning: 'São papéis, tinta, cola, embalagens e outros materiais usados no produto.',
    },
  ];

  return factors.sort((a, b) => b.share - a.share)[0] || factors[0];
}

function buildHumanSummary(analysis = {}) {
  const driver = getMainPriceDriver(analysis);
  const health = analysis.health || 'boa';

  if (health === 'baixa') {
    return `
      <p style="margin:.45rem 0 0;line-height:1.65;">
        Você está trabalhando bastante para ganhar pouco nesse produto.
      </p>
      <p style="margin:.45rem 0 0;line-height:1.65;">
        O principal motivo é <strong>${driver.label}</strong>. ${driver.simple}
      </p>
    `;
  }

  if (health === 'media') {
    return `
      <p style="margin:.45rem 0 0;line-height:1.65;">
        Esse produto pode dar lucro, mas ainda merece atenção antes de virar padrão de venda.
      </p>
      <p style="margin:.45rem 0 0;line-height:1.65;">
        O que mais pesa no preço é <strong>${driver.label}</strong>. ${driver.simple}
      </p>
    `;
  }

  return `
    <p style="margin:.45rem 0 0;line-height:1.65;">
      Esse produto está com uma formação de preço saudável.
    </p>
    <p style="margin:.45rem 0 0;line-height:1.65;">
      Mesmo assim, vale observar o peso de <strong>${driver.label}</strong> para melhorar ainda mais sua margem.
    </p>
  `;
}

function buildHumanActionList(analysis = {}) {
  const actions = [];
  const laborShare = safePercent(analysis.laborShare);
  const operationalShare = safePercent(analysis.operationalShare);
  const materialShare = safePercent(analysis.materialShare);
  const marginOnCost = safePercent(analysis.marginOnCost);

  if (laborShare >= 45) {
    actions.push('Tente produzir em lote para fazer mais unidades no mesmo tempo.');
    actions.push('Veja se alguma etapa pode ser simplificada, preparada antes ou feita com molde.');
  }

  if (operationalShare >= 25) {
    actions.push('Aumente o volume de produção para diluir melhor os custos fixos da operação.');
  }

  if (materialShare >= 35) {
    actions.push('Confira se existe fornecedor melhor ou se dá para comprar insumos em maior quantidade.');
  }

  if (marginOnCost >= 80) {
    actions.push('Se precisar competir melhor, teste uma margem menor sem mexer no salário e na operação.');
  }

  if (!actions.length) {
    actions.push('Mantenha esse produto como referência e acompanhe se o tempo real de produção confirma o cálculo.');
  }

  return actions.slice(0, 4).map((action) => `
    <div style="display:flex;gap:.45rem;align-items:flex-start;">
      <span style="color:var(--brand-green);font-weight:800;">✓</span>
      <span>${action}</span>
    </div>
  `).join('');
}

function buildHumanFactors(analysis = {}) {
  const factors = [
    {
      label: 'Tempo de produção',
      icon: '⏱️',
      share: safePercent(analysis.laborShare),
      text: 'quanto do preço vem do trabalho necessário para produzir.',
    },
    {
      label: 'Operação',
      icon: '🏠',
      share: safePercent(analysis.operationalShare),
      text: 'custos para manter o negócio funcionando.',
    },
    {
      label: 'Insumos',
      icon: '📦',
      share: safePercent(analysis.materialShare),
      text: 'materiais, tinta e itens consumidos no produto.',
    },
    {
      label: 'Margem',
      icon: '📈',
      share: safePercent(analysis.marginOnCost),
      text: 'lucro definido por você para sobrar no caixa da empresa.',
    },
  ];

  return factors.map((factor) => `
    <div style="padding:.65rem;border-radius:.8rem;background:rgba(255,255,255,.07);">
      <strong style="display:block;margin-bottom:.2rem;">${factor.icon} ${factor.label}: ${factor.share.toFixed(1)}%</strong>
      <span style="color:rgba(255,255,255,.74);font-size:.78rem;line-height:1.5;">${factor.text}</span>
    </div>
  `).join('');
}

function buildEducationalComparison(comparison) {
  if (!comparison) return '';

  return `
    <div style="padding:12px;border-radius:12px;background:rgba(255,255,255,.08);margin-top:.85rem;">
      <strong style="display:block;margin-bottom:6px;">⚠️ Como muita gente calcula no começo</strong>
      <p style="margin:.45rem 0 0;font-size:.82rem;line-height:1.6;">
        Se você calculasse de forma simplificada, o preço ficaria em <strong>${formatCurrency(comparison.basic.finalPrice)}</strong>.
      </p>
      <p style="margin:.45rem 0 0;font-size:.82rem;line-height:1.6;">
        Mas esse valor deixa de fora partes importantes do negócio, como salário real, estrutura e desgaste dos equipamentos.
      </p>
      <p style="margin:.45rem 0 0;font-size:.82rem;line-height:1.6;">
        No modo profissional, o preço fica em <strong>${formatCurrency(comparison.pro.finalPrice)}</strong>, porque mostra o custo real da empresa.
      </p>
    </div>
  `;
}

function buildHumanWarnings(analysis = {}) {
  const warnings = Array.isArray(analysis.warnings) ? analysis.warnings : [];
  if (!warnings.length) return '';

  return `
    <div style="display:grid;gap:.65rem;margin-top:.85rem;">
      ${warnings.map((warning) => `
        <div style="padding:10px;border-radius:10px;background:rgba(255,255,255,.07);">
          <strong style="display:block;margin-bottom:4px;">${warning.title}</strong>
          <span>${warning.text}</span>
        </div>
      `).join('')}
    </div>
  `;
}


function buildCartBreakdown() {
  const items = ensureDraftCart();
  if (!items.length) return null;

  const firstBreakdown = items.find((item) => item?.breakdown)?.breakdown || {};
  const totals = items.reduce((acc, item) => {
    const quantity = Math.max(toNumber(item.quantity), 0);
    const bd = item.breakdown || {};
    const regular = toNumber(bd.regularMaterialCostWithWaste) * quantity;
    const ink = toNumber(bd.inkMaterialCost) * quantity;
    const labor = toNumber(bd.laborCost) * quantity;
    const operation = toNumber(bd.operationalCost) * quantity;
    const totalCost = toNumber(item.totalCost);
    const totalPrice = getCartItemEffectiveTotal(item);
    const profitValue = getCartItemEffectiveProfit(item);
    const timeMinutes = toNumber(item.timeMinutes || bd.timeMinutes) * quantity;

    acc.quantity += quantity;
    acc.regularMaterialCostWithWaste += regular;
    acc.inkMaterialCost += ink;
    acc.materialCost += regular + ink;
    acc.laborCost += labor;
    acc.operationalCost += operation;
    acc.totalCost += totalCost;
    acc.finalPrice += totalPrice;
    acc.profitValue += profitValue;
    acc.totalTimeMinutes += timeMinutes;

    const comparison = bd.modeComparison || item.breakdown?.modeComparison;
    if (comparison?.basic) acc.basicTotal += toNumber(comparison.basic.finalPrice);
    if (comparison?.pro) acc.proTotal += toNumber(comparison.pro.finalPrice);
    return acc;
  }, { quantity: 0, regularMaterialCostWithWaste: 0, inkMaterialCost: 0, materialCost: 0, laborCost: 0, operationalCost: 0, totalCost: 0, finalPrice: 0, profitValue: 0, totalTimeMinutes: 0, basicTotal: 0, proTotal: 0 });

  const unitPrice = totals.quantity > 0 ? totals.finalPrice / totals.quantity : 0;
  const unitCost = totals.quantity > 0 ? totals.totalCost / totals.quantity : 0;
  const marginOnCost = totals.totalCost > 0 ? (totals.profitValue / totals.totalCost) * 100 : 0;
  const materialShare = totals.totalCost > 0 ? (totals.materialCost / totals.totalCost) * 100 : 0;
  const laborShare = totals.totalCost > 0 ? (totals.laborCost / totals.totalCost) * 100 : 0;
  const operationalShare = totals.totalCost > 0 ? (totals.operationalCost / totals.totalCost) * 100 : 0;
  const hourlyProfit = totals.totalTimeMinutes > 0 ? totals.profitValue / (totals.totalTimeMinutes / 60) : 0;

  let health = 'boa';
  if (marginOnCost < 30) health = 'baixa';
  else if (marginOnCost < 60 || laborShare >= 45) health = 'media';

  const analysis = {
    health,
    severity: health === 'baixa' ? 'danger' : health === 'media' ? 'warning' : 'success',
    headline: health === 'baixa' ? 'Orçamento pede atenção.' : health === 'media' ? 'Orçamento viável, mas merece revisão.' : 'Orçamento saudável.',
    reason: 'Esta análise considera todos os itens adicionados ao orçamento atual.',
    recommendation: 'Use esse resumo para ajustar quantidade, margem ou produtos antes de salvar o orçamento.',
    dominantFactor: laborShare >= materialShare && laborShare >= operationalShare ? 'tempo' : operationalShare >= materialShare ? 'estrutura' : 'materiais',
    dominantShare: Math.max(materialShare, laborShare, operationalShare),
    marginOnCost,
    hourlyProfit,
    materialShare,
    laborShare,
    operationalShare,
    pricingMode: firstBreakdown.pricingMode || Store.getState().config.pricingMode || 'basic',
    isPro: (firstBreakdown.pricingMode || Store.getState().config.pricingMode) === 'pro',
    warnings: [],
  };

  if (laborShare >= 45) analysis.warnings.push({ title: 'Tempo pesando no orçamento.', text: 'A maior parte do custo vem do trabalho. Produzir em lote ou reduzir etapas pode melhorar o preço.' });
  if (marginOnCost < 30) analysis.warnings.push({ title: 'Lucro baixo.', text: 'O orçamento cobre custos, mas deixa pouca sobra para caixa, reinvestimento ou crescimento.' });

  const hasComparison = totals.basicTotal > 0 || totals.proTotal > 0;
  const modeComparison = hasComparison ? {
    basic: { finalPrice: totals.basicTotal },
    pro: { finalPrice: totals.proTotal },
    difference: totals.proTotal - totals.basicTotal,
    percentDifference: totals.basicTotal > 0 ? ((totals.proTotal - totals.basicTotal) / totals.basicTotal) * 100 : 0,
  } : null;

  return {
    source: 'cart',
    productName: `Orçamento com ${items.length} item(ns)`,
    quantity: totals.quantity,
    unitCost,
    unitPrice,
    pricingMode: firstBreakdown.pricingMode || Store.getState().config.pricingMode || 'basic',
    regularMaterialCostWithWaste: totals.regularMaterialCostWithWaste,
    inkMaterialCost: totals.inkMaterialCost,
    materialCost: totals.materialCost,
    laborCost: totals.laborCost,
    operationalCost: totals.operationalCost,
    totalCost: totals.totalCost,
    finalPrice: totals.finalPrice,
    profitValue: totals.profitValue,
    profitPercent: marginOnCost,
    totalTimeMinutes: totals.totalTimeMinutes,
    modeComparison,
    analysis,
  };
}

function refreshResultFromCartOrCurrent(container, fallbackBreakdown = null) {
  const cartBreakdown = buildCartBreakdown();
  if (cartBreakdown) {
    updateResultUI(container, cartBreakdown);
    Store.setLastCalc(cartBreakdown);
    return cartBreakdown;
  }

  if (fallbackBreakdown) {
    updateResultUI(container, fallbackBreakdown);
    return fallbackBreakdown;
  }

  return buildCurrentBreakdown(container);
}

function renderBusinessIntelligence(container, breakdown) {
  const box = container.querySelector('#calc-business-intelligence');
  if (!box || !breakdown?.analysis) return;

  const analysis = breakdown.analysis;
  const color = getIntelligenceColor(analysis.health);
  const comparison = breakdown.modeComparison;
  const driver = getMainPriceDriver(analysis);
  const canSeeAdvancedInsights = isFeatureEnabled('advancedInsights');

  const premiumContent = `
    <div style="
      padding:14px;
      border-radius:16px;
      background:linear-gradient(135deg,rgba(255,255,255,.12),rgba(255,255,255,.055));
      border:1px solid rgba(255,255,255,.12);
      border-left:4px solid ${color};
      color:rgba(255,255,255,.94);
      font-size:.84rem;
      line-height:1.65;
      margin-top:1rem;
      box-shadow:0 18px 40px rgba(0,0,0,.16);
    ">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:.8rem;margin-bottom:1rem;">
        <div>
          <p style="margin:0 0 .25rem;font-size:.58rem;font-weight:900;text-transform:uppercase;letter-spacing:.18em;color:var(--brand-green);">Inteligência profissional</p>
          <strong style="display:block;font-size:1.05rem;margin-bottom:4px;">💡 Resumo rápido do orçamento</strong>
        </div>
        <span style="display:inline-flex;align-items:center;gap:.35rem;border-radius:999px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.12);padding:.42rem .6rem;font-size:.64rem;font-weight:900;text-transform:uppercase;letter-spacing:.12em;color:#fff;white-space:nowrap;">
          <i class="fas fa-crown" style="color:#ffd166;"></i> Pro
        </span>
      </div>

      <div style="margin-bottom:1rem;">
        ${buildHumanSummary(analysis)}
      </div>

      <div style="display:grid;grid-template-columns:1fr;gap:.75rem;margin-bottom:1rem;">
        <div style="padding:12px;border-radius:14px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.08);">
          <strong style="display:block;margin-bottom:4px;">Principal ponto de atenção</strong>
          <span>${driver.icon} <strong>${driver.label}</strong>: ${driver.meaning}</span>
        </div>

        <div style="padding:12px;border-radius:14px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.08);">
          <strong style="display:block;margin-bottom:.55rem;">🎯 O que você pode fazer agora</strong>
          <div style="display:grid;gap:.35rem;font-size:.82rem;">
            ${buildHumanActionList(analysis)}
          </div>
        </div>
      </div>

      <details style="margin-top:.85rem;">
        <summary style="cursor:pointer;font-weight:900;display:flex;align-items:center;gap:.45rem;"><i class="fas fa-chart-pie" style="color:#ffd166;"></i> Ver de onde o preço saiu</summary>
        <div style="
          display:grid;
          grid-template-columns:repeat(2,minmax(0,1fr));
          gap:.5rem;
          margin-top:.75rem;
          font-size:.78rem;
        ">
          ${buildHumanFactors(analysis)}
        </div>
      </details>

      ${buildEducationalComparison(comparison)}
      ${buildHumanWarnings(analysis)}
    </div>
  `;

  if (canSeeAdvancedInsights) {
    box.innerHTML = premiumContent;
    return;
  }

  box.innerHTML = `
    <div style="position:relative;margin-top:1rem;border-radius:16px;overflow:hidden;">
      <div aria-hidden="true" style="filter:blur(5px);opacity:.42;pointer-events:none;user-select:none;max-height:335px;overflow:hidden;">
        ${premiumContent}
      </div>

      <div style="
        position:absolute;
        inset:0;
        z-index:2;
        display:flex;
        align-items:center;
        justify-content:center;
        padding:1rem;
        background:linear-gradient(135deg,rgba(253,248,243,.9),rgba(255,255,255,.78));
        backdrop-filter:blur(7px);
        border:1px solid rgba(205,104,57,.18);
        border-radius:16px;
        box-shadow:0 18px 44px rgba(0,0,0,.16);
      ">
        <div style="text-align:center;max-width:390px;color:var(--brand-dark);">
          <div style="width:3.25rem;height:3.25rem;margin:0 auto .75rem;border-radius:1.2rem;background:rgba(205,104,57,.12);color:var(--brand-primary);display:flex;align-items:center;justify-content:center;font-size:1.25rem;">
            <i class="fas fa-lock"></i>
          </div>
          <p style="margin:0 0 .35rem;font-size:.58rem;font-weight:900;text-transform:uppercase;letter-spacing:.2em;color:var(--brand-green);">Plano Profissional</p>
          <strong style="display:block;font-family:'Playfair Display',serif;font-size:1.45rem;line-height:1.1;margin-bottom:.55rem;">Desbloqueie a análise completa do seu lucro</strong>
          <p style="margin:0 auto .9rem;font-size:.86rem;line-height:1.55;color:rgba(51,51,51,.72);">
            Veja o principal ponto de atenção, ações recomendadas e a distribuição completa entre insumos, operação, salários e margem.
          </p>
          <button type="button" onclick="window.GestaoApp?.navigate?.('premium')" style="border:0;border-radius:999px;background:var(--brand-primary);color:#fff;padding:.82rem 1.1rem;font-weight:900;cursor:pointer;box-shadow:0 14px 26px rgba(205,104,57,.24);">
            <i class="fas fa-crown"></i> Liberar no Profissional
          </button>
        </div>
      </div>
    </div>
  `;
}
function renderResultHelp(title, text) {
  return `
    <span class="simple-help" tabindex="0" aria-label="${title}">
      <i class="fas fa-question"></i>
      <span class="simple-help__box"><strong>${title}</strong>${text}</span>
    </span>
  `;
}

function renderPillarCard({ icon, title, subtitle, valueId, value = 'R$ 0,00', helpTitle, helpText, children = '' }) {
  return `
    <div class="pricing-pillar">
      <div class="pricing-pillar__head">
        <span class="pricing-pillar__icon">${icon}</span>
        <div>
          <p class="pricing-pillar__title">${title} ${renderResultHelp(helpTitle, helpText)}</p>
          <p class="pricing-pillar__subtitle">${subtitle}</p>
        </div>
      </div>
      <strong class="pricing-pillar__value" id="${valueId}">${value}</strong>
      ${children ? `<div class="pricing-pillar__details">${children}</div>` : ''}
    </div>
  `;
}

function renderResultPanel() {
  return `
    <aside class="result-panel">
      <div class="result-box">
        <div class="result-box__content">
          <div class="result-hero">
            <p class="result-hero__eyebrow">Resumo consolidado</p>
            <h3 class="section-title" style="color:#fff;font-size:1.9rem;">Orçamento atual</h3>
            <p class="result-hero__text">Aqui a tela preta mostra o total dos itens adicionados: insumos, operação, salários e lucro do orçamento inteiro.</p>
          </div>

          <div class="result-line"><span class="result-line__label">Modo</span><span class="result-line__value" id="r-pricing-mode">Básico</span></div>
          <div class="result-line"><span class="result-line__label">Preço médio por unidade</span><span class="result-line__value" id="r-unit" style="color:var(--brand-green);">R$ 0,00</span></div>
          <div class="result-line"><span class="result-line__label">Quantidade total</span><span class="result-line__value" id="r-order-qty">1 un.</span></div>
          <div class="result-line"><span class="result-line__label">Custo médio por unidade</span><span class="result-line__value" id="r-unit-cost">R$ 0,00</span></div>

          <div class="result-divider"></div>

          <div class="pricing-pillars">
            ${renderPillarCard({
              icon: '📦',
              title: 'Insumos',
              subtitle: 'O que entra fisicamente no produto.',
              valueId: 'r-inputs-total',
              helpTitle: 'Insumos',
              helpText: 'São os materiais usados para fabricar cada unidade: papel, tinta, embalagem, acabamento e outros itens do estoque.',
              children: `
                <div><span>Materiais do estoque</span><strong id="r-stock">R$ 0,00</strong></div>
                <div><span>Tinta / impressão</span><strong id="r-ink">R$ 0,00</strong></div>
              `,
            })}

            ${renderPillarCard({
              icon: '🏠',
              title: 'Operação',
              subtitle: 'O custo para o negócio existir.',
              valueId: 'r-operation-total',
              helpTitle: 'Custo operacional',
              helpText: 'Inclui despesas fixas, energia, internet, aluguel, ferramentas, depreciação e estrutura. O sistema dilui esses custos pelo tempo usado no pedido.',
              children: `
                <div><span>Estrutura usada neste pedido</span><strong id="r-fixed">R$ 0,00</strong></div>
                <small>Despesas fixas e depreciação entram aqui conforme o modo escolhido.</small>
              `,
            })}

            ${renderPillarCard({
              icon: '👷',
              title: 'Salários',
              subtitle: 'O valor do trabalho envolvido.',
              valueId: 'r-labor-total',
              helpTitle: 'Salários e pró-labore',
              helpText: 'Pró-labore é o nome contábil do salário do dono. Aqui também entram equipe, diárias ou ajuda contratada quando fizer sentido.',
              children: `
                <div><span>Mão de obra neste pedido</span><strong id="r-labor">R$ 0,00</strong></div>
                <small>Lucro não é salário. Salário paga quem trabalhou.</small>
              `,
            })}

            ${renderPillarCard({
              icon: '📈',
              title: 'Lucro',
              subtitle: 'Dinheiro livre para decisão do negócio.',
              valueId: 'r-profit-val',
              helpTitle: 'Lucro',
              helpText: 'É o resultado que sobra para a dona ou dono decidir: reinvestir, guardar em caixa, melhorar equipamentos ou retirar como distribuição de resultado.',
              children: `
                <div><span>Margem definida</span><strong id="r-profit-percent">0%</strong></div>
                <div><span>Ganho por hora</span><strong id="r-hourly-profit" style="color:#ffd166;">R$ 0,00</strong></div>
              `,
            })}
          </div>

          <div class="result-highlight">
            <p class="result-highlight__label">Total do orçamento</p>
            <p class="result-highlight__value" id="r-final">R$ 0,00</p>
            <p class="result-highlight__hint" id="r-final-hint">1 unidade no orçamento</p>
          </div>


          <div class="result-line"><span class="result-line__label" style="color:var(--brand-primary);">Custo total do orçamento</span><span class="result-line__value" id="r-total-cost">R$ 0,00</span></div>

          <div id="calc-explanation" class="info-box" style="background:rgba(255,255,255,.08);border-left-color:var(--brand-green);color:rgba(255,255,255,.82);margin:1rem 0;">Aqui você verá a explicação resumida.</div>
          <div id="calc-business-intelligence"></div>

          <button id="save-quote-btn" type="button" class="btn-secondary" style="width:100%;margin-top:.75rem;background:rgba(255,255,255,.12);color:#fff;border-color:rgba(255,255,255,.16);"><i class="fas fa-file-signature"></i><span>Salvar orçamento completo</span></button>
        </div>
      </div>
    </aside>
  `;
}


function collectRecipeItems(container) {
  return [...container.querySelectorAll('.recipe-row')].map((row) => {
    const select = row.querySelector('.recipe-sel');
    const qty = toNumber(row.querySelector('.recipe-qty')?.value);
    const selectedOption = select?.options?.[select.selectedIndex];
    return selectedOption?.value ? {
      materialId: selectedOption.value,
      nome: selectedOption.text.split('(')[0].trim(),
      qty,
      unitPrice: toNumber(selectedOption.dataset.unit),
      type: selectedOption.dataset.type || 'outro',
      consumoPorArea: toNumber(selectedOption.dataset.areaConsumption),
    } : null;
  }).filter((item) => item && item.qty > 0);
}

function getTotalTimeMinutes(container) {
  return (Math.max(toNumber(container.querySelector('#calc-time-hours')?.value), 0) * 60) + Math.max(toNumber(container.querySelector('#calc-time-minutes')?.value), 0);
}

function getOrderQty(container) {
  return Math.max(toNumber(container.querySelector('#calc-order-qty')?.value), 1);
}

function getProductName(container) {
  return container.querySelector('#calc-product-name')?.value?.trim() || APP_CONFIG.defaultQuote.productName;
}

function applyManualCommercialPrice(breakdown = {}, manualValue = null) {
  const manualTotal = toNumber(manualValue);
  const quantity = Math.max(toNumber(breakdown.quantity), 1);
  const calculatedTotal = toNumber(breakdown.finalPrice);
  const totalCost = toNumber(breakdown.totalCost);
  if (!manualTotal || manualTotal <= 0) {
    return { ...breakdown, manualCommercialPrice: 0, calculatedFinalPrice: calculatedTotal, commercialDelta: 0, commercialMarginPercent: calculatedTotal > 0 ? ((calculatedTotal - totalCost) / calculatedTotal) * 100 : 0 };
  }
  const profitValue = manualTotal - totalCost;
  return {
    ...breakdown,
    calculatedFinalPrice: calculatedTotal,
    calculatedUnitPrice: toNumber(breakdown.unitPrice),
    manualCommercialPrice: manualTotal,
    unitPrice: manualTotal / quantity,
    finalPrice: manualTotal,
    profitValue,
    commercialDelta: manualTotal - calculatedTotal,
    commercialMarginPercent: manualTotal > 0 ? (profitValue / manualTotal) * 100 : 0,
    manualPriceApplied: true,
  };
}

function buildCurrentBreakdown(container) {
  const state = Store.getState();
  const timeMinutes = getTotalTimeMinutes(container);
  const quantity = getOrderQty(container);
  const unitBreakdown = buildPricingBreakdown({
    recipeItems: collectRecipeItems(container),
    fixedCosts: state.fixedCosts,
    equipment: state.equipment,
    team: state.team,
    config: state.config,
    timeMinutes,
    batchSize: 1,
    profitPercent: toNumber(container.querySelector('#calc-profit')?.value),
    printAreaPercent: toNumber(container.querySelector('#calc-print-area')?.value) || 100,
  });

  const modeComparison = buildPricingModeComparison({
    recipeItems: collectRecipeItems(container),
    fixedCosts: state.fixedCosts,
    equipment: state.equipment,
    team: state.team,
    config: state.config,
    timeMinutes,
    batchSize: 1,
    profitPercent: toNumber(container.querySelector('#calc-profit')?.value),
    printAreaPercent: toNumber(container.querySelector('#calc-print-area')?.value) || 100,
  });

  const breakdown = {
    ...unitBreakdown,
    productName: getProductName(container),
    quantity,
    unitCost: unitBreakdown.totalCost,
    unitPrice: unitBreakdown.finalPrice,
    totalCost: unitBreakdown.totalCost * quantity,
    finalPrice: unitBreakdown.finalPrice * quantity,
    profitValue: unitBreakdown.profitValue * quantity,
    totalTimeMinutes: timeMinutes * quantity,
    modeComparison: {
      basic: {
        ...modeComparison.basic,
        finalPrice: modeComparison.basic.finalPrice * quantity,
      },
      pro: {
        ...modeComparison.pro,
        finalPrice: modeComparison.pro.finalPrice * quantity,
      },
      difference: (modeComparison.pro.finalPrice - modeComparison.basic.finalPrice) * quantity,
      percentDifference: modeComparison.percentDifference,
    },
  };

  const manualInput = container.querySelector('#calc-manual-commercial-price');
  const commercialBreakdown = applyManualCommercialPrice(breakdown, manualInput?.value);
  Store.setLastCalc(commercialBreakdown);
  refreshResultFromCartOrCurrent(container, commercialBreakdown);
  return commercialBreakdown;
}

function updateResultUI(container, breakdown) {
  const setText = (id, value) => { const el = container.querySelector(id); if (el) el.textContent = value; };
  const inputsTotal = toNumber(breakdown.regularMaterialCostWithWaste) + toNumber(breakdown.inkMaterialCost);
  const hourlyProfit = breakdown.totalTimeMinutes > 0 ? breakdown.profitValue / (breakdown.totalTimeMinutes / 60) : 0;
  const pricingModeLabel = breakdown.pricingMode === 'pro' ? 'Profissional' : 'Básico';
  const modeText = breakdown.pricingMode === 'pro'
    ? 'Modo profissional: inclui salários e depreciação no preço.'
    : 'Modo básico: mantém o cálculo mais simples e deixa salários/depreciação como referência.';
  const isCartSummary = breakdown.source === 'cart';

  setText('#r-pricing-mode', pricingModeLabel);
  setText('#r-unit-cost', formatCurrency(breakdown.unitCost || 0));
  setText('#r-unit', formatCurrency(breakdown.unitPrice || 0));
  setText('#r-order-qty', `${breakdown.quantity || 1} un.`);
  setText('#r-stock', formatCurrency(breakdown.regularMaterialCostWithWaste || 0));
  setText('#r-ink', formatCurrency(breakdown.inkMaterialCost || 0));
  setText('#r-inputs-total', formatCurrency(inputsTotal));
  setText('#r-labor', formatCurrency(breakdown.laborCost || 0));
  setText('#r-labor-total', formatCurrency(breakdown.laborCost || 0));
  setText('#r-fixed', formatCurrency(breakdown.operationalCost || 0));
  setText('#r-operation-total', formatCurrency(breakdown.operationalCost || 0));
  setText('#r-total-cost', formatCurrency(breakdown.totalCost || 0));
  setText('#r-profit-val', formatCurrency(breakdown.profitValue || 0));
  setText('#r-profit-percent', `${toNumber(breakdown.profitPercent).toFixed(0)}%`);
  setText('#r-final', formatCurrency(breakdown.finalPrice || 0));
  setText('#r-final-hint', isCartSummary ? `${breakdown.quantity || 0} unidade(s) somadas no orçamento` : `${breakdown.quantity || 1} unidade(s) × ${formatCurrency(breakdown.unitPrice || 0)} por unidade`);
  setText('#r-hourly-profit', formatCurrency(hourlyProfit));
  const calcManual = container.querySelector('#calc-calculated-commercial-price');
  if (calcManual) calcManual.value = formatCurrency(breakdown.calculatedFinalPrice || breakdown.finalPrice || 0);
  setText('#calc-commercial-diff', formatCurrency(breakdown.commercialDelta || 0));
  setText('#calc-commercial-margin', `${toNumber(breakdown.commercialMarginPercent ?? (breakdown.finalPrice ? ((breakdown.finalPrice - breakdown.totalCost) / breakdown.finalPrice) * 100 : 0)).toFixed(1)}%`);
  setText('#calc-commercial-profit', formatCurrency(breakdown.profitValue || 0));

  const explanation = container.querySelector('#calc-explanation');
  if (explanation) {
    explanation.innerHTML = `
      <strong style="display:block;margin-bottom:8px;">${isCartSummary ? 'Resumo para pessoa leiga' : 'Explicação para pessoa leiga'}</strong>
      <div class="simple-breakdown">
        <div><span>${isCartSummary ? 'Resumo' : 'Produto'}</span><strong>${breakdown.productName}</strong></div>
        <div><span>${isCartSummary ? 'Preço médio por unidade' : 'Preço por unidade'}</span><strong>${formatCurrency(breakdown.unitPrice)}</strong></div>
        <div><span>${isCartSummary ? 'Quantidade total' : 'Quantidade do pedido'}</span><strong>${breakdown.quantity} unidade(s)</strong></div>
        <div><span>${isCartSummary ? 'Total do orçamento' : 'Total deste item no orçamento'}</span><strong>${formatCurrency(breakdown.finalPrice)}</strong></div>
      </div>
      <p style="margin:.85rem 0 0;font-size:.82rem;line-height:1.65;">${isCartSummary ? 'Este resumo soma todos os produtos já adicionados ao orçamento. ' : ''}${modeText}</p>
    `;
  }

  renderBusinessIntelligence(container, breakdown);
}


function renderQuoteCart() {
  const items = ensureDraftCart();
  const total = items.reduce((sum, item) => sum + getCartItemEffectiveTotal(item), 0);
  const cost = items.reduce((sum, item) => sum + Number(item.totalCost || 0), 0);
  const qty = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  return `
    <section class="card"><div class="card__body">
      <h3 class="section-title">Itens do orçamento</h3><p class="section-subtitle">Produtos adicionados ao orçamento atual</p>
      ${items.length === 0 ? `<div class="empty-state" style="padding:1.5rem;">Nenhum item adicionado ainda.</div>` : `
        <div class="list-stack">${items.map((item) => `
          <div class="list-item" style="align-items:flex-start;">
            <div style="flex:1;"><p class="list-item__title">${item.productName}</p><p class="list-item__meta">${item.quantity} unidade(s) • ${formatCurrency(getCartItemEffectiveUnitPrice(item))} por unidade</p><p style="margin:.5rem 0 0;font-size:.82rem;line-height:1.6;color:rgba(51,51,51,.7);">Custo unitário: ${formatCurrency(item.unitCost)} • Total: <strong>${formatCurrency(getCartItemEffectiveTotal(item))}</strong></p></div>
            <div style="display:flex;gap:.5rem;flex-wrap:wrap;justify-content:flex-end;"><button class="btn-secondary btn-icon-action" type="button" data-edit-cart-item="${item.id}" title="Editar" aria-label="Editar"><i class="fas fa-edit"></i></button><button class="btn-secondary btn-icon-action" type="button" data-duplicate-cart-item="${item.id}" title="Duplicar" aria-label="Duplicar"><i class="fas fa-copy"></i></button><button class="btn-ghost btn-icon-action btn-icon-action--danger" type="button" data-delete-cart-item="${item.id}" title="Excluir" aria-label="Excluir"><i class="fas fa-trash"></i></button></div>
          </div>`).join('')}</div>
        <div class="card card--dashed" style="margin-top:1.25rem;"><div class="card__body"><div class="grid grid-3"><div><p class="metric-card__eyebrow">Qtd total</p><p class="table__title">${qty} un.</p></div><div><p class="metric-card__eyebrow">Custo total</p><p class="table__title">${formatCurrency(cost)}</p></div><div><p class="metric-card__eyebrow">Total orçamento</p><p class="table__title" style="color:var(--brand-primary);">${formatCurrency(total)}</p></div></div></div></div>
      `}
    </div></section>
  `;
}

function renderCartEditModal() {
  return `
    <div id="cart-item-edit-modal" class="calc-modal hidden" role="dialog" aria-modal="true" aria-labelledby="cart-item-edit-title">
      <div class="calc-modal__backdrop" data-close-cart-edit></div>
      <div class="calc-modal__panel calc-modal__panel--wide">
        <div class="calc-modal__header">
          <div>
            <p class="metric-card__eyebrow">Editar item do orçamento</p>
            <h3 id="cart-item-edit-title" class="section-title">Ajustar produto adicionado</h3>
          </div>
          <button type="button" class="icon-btn" data-close-cart-edit aria-label="Fechar edição"><i class="fas fa-times"></i></button>
        </div>
        <div id="cart-item-edit-content" class="calc-modal__body"></div>
      </div>
    </div>
  `;
}

function cartEditRecipeRowTemplate(selectedId = '', qty = '') {
  return `
    <div class="cart-edit-recipe-row card" style="border-radius:1.5rem;">
      <div class="card__body" style="padding:1rem;">
        <div class="field-row cart-edit-recipe-grid">
          <div><label class="field-label">Material usado em 1 unidade</label><select class="select-field cart-edit-recipe-sel"><option value="">Selecione...</option>${getStockOptions(selectedId)}</select></div>
          <div><label class="field-label">Qtd p/ 1 un.</label><input class="input-field cart-edit-recipe-qty" type="number" step="0.01" value="${qty}" placeholder="0" /></div>
          <div style="display:flex;align-items:end;"><button type="button" class="btn-ghost cart-edit-recipe-remove" style="color:#c53030;"><i class="fas fa-trash"></i></button></div>
        </div>
      </div>
    </div>
  `;
}

function collectCartEditRecipeItems(modal) {
  return [...modal.querySelectorAll('.cart-edit-recipe-row')].map((row) => {
    const select = row.querySelector('.cart-edit-recipe-sel');
    const qty = toNumber(row.querySelector('.cart-edit-recipe-qty')?.value);
    const selectedOption = select?.options?.[select.selectedIndex];
    return selectedOption?.value ? { materialId: selectedOption.value, nome: selectedOption.text.split('(')[0].trim(), qty, unitPrice: toNumber(selectedOption.dataset.unit), type: selectedOption.dataset.type || 'outro', consumoPorArea: toNumber(selectedOption.dataset.areaConsumption) } : null;
  }).filter((item) => item && item.qty > 0);
}

function buildCartEditBreakdown(modal) {
  const state = Store.getState();
  const productName = modal.querySelector('#cart-edit-product-name')?.value?.trim() || APP_CONFIG.defaultQuote.productName;
  const quantity = Math.max(toNumber(modal.querySelector('#cart-edit-order-qty')?.value), 1);
  const timeMinutes = (Math.max(toNumber(modal.querySelector('#cart-edit-time-hours')?.value), 0) * 60) + Math.max(toNumber(modal.querySelector('#cart-edit-time-minutes')?.value), 0);
  const profitPercent = toNumber(modal.querySelector('#cart-edit-profit')?.value);
  const printAreaPercent = toNumber(modal.querySelector('#cart-edit-print-area')?.value) || 100;
  const recipeItems = collectCartEditRecipeItems(modal);
  const unitBreakdown = buildPricingBreakdown({ recipeItems, fixedCosts: state.fixedCosts, equipment: state.equipment, team: state.team, config: state.config, timeMinutes, batchSize: 1, profitPercent, printAreaPercent });
  const modeComparison = buildPricingModeComparison({ recipeItems, fixedCosts: state.fixedCosts, equipment: state.equipment, team: state.team, config: state.config, timeMinutes, batchSize: 1, profitPercent, printAreaPercent });
  return { ...unitBreakdown, productName, quantity, unitCost: unitBreakdown.totalCost, unitPrice: unitBreakdown.finalPrice, totalCost: unitBreakdown.totalCost * quantity, finalPrice: unitBreakdown.finalPrice * quantity, profitValue: unitBreakdown.profitValue * quantity, timeMinutes, totalTimeMinutes: timeMinutes * quantity, recipeItems, printAreaPercent, profitPercent, modeComparison: { basic: { ...modeComparison.basic, finalPrice: modeComparison.basic.finalPrice * quantity }, pro: { ...modeComparison.pro, finalPrice: modeComparison.pro.finalPrice * quantity }, difference: (modeComparison.pro.finalPrice - modeComparison.basic.finalPrice) * quantity, percentDifference: modeComparison.percentDifference } };
}

function updateCartEditPreview(modal) {
  const preview = modal.querySelector('#cart-edit-preview');
  if (!preview) return;
  const rawBreakdown = buildCartEditBreakdown(modal);
  const breakdown = applyManualCommercialPrice(rawBreakdown, modal.querySelector('#cart-edit-manual-price')?.value);
  const calculated = breakdown.calculatedFinalPrice || rawBreakdown.finalPrice || 0;
  const margin = toNumber(breakdown.commercialMarginPercent ?? (breakdown.finalPrice ? ((breakdown.finalPrice - breakdown.totalCost) / breakdown.finalPrice) * 100 : 0));
  preview.innerHTML = `
    <div class="cart-edit-preview-grid">
      <div><p class="metric-card__eyebrow">Preço unitário</p><strong>${formatCurrency(breakdown.unitPrice || 0)}</strong></div>
      <div><p class="metric-card__eyebrow">Custo unitário</p><strong>${formatCurrency(breakdown.unitCost || 0)}</strong></div>
      <div><p class="metric-card__eyebrow">Total calculado</p><strong>${formatCurrency(calculated)}</strong></div>
      <div><p class="metric-card__eyebrow">Total comercial</p><strong style="color:var(--brand-primary);">${formatCurrency(breakdown.finalPrice || 0)}</strong></div>
      <div><p class="metric-card__eyebrow">Margem final</p><strong>${margin.toFixed(1)}%</strong></div>
      <div><p class="metric-card__eyebrow">Lucro estimado</p><strong>${formatCurrency(breakdown.profitValue || 0)}</strong></div>
    </div>
  `;
}

function closeCartItemEditModal(container) {
  const modals = [...document.querySelectorAll('#cart-item-edit-modal')];
  const modal = modals.find((entry) => !container || container.contains(entry)) || modals[0];
  if (!modal) return;
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
  modal.style.display = '';
  document.body.classList.remove('calc-modal-open');
}

function bindCartEditModalEvents(container, modal, saveState, rerender) {
  modal.querySelectorAll('[data-close-cart-edit]').forEach((button) => button.addEventListener('click', () => closeCartItemEditModal(container)));
  const refreshBindings = () => {
    modal.querySelectorAll('#cart-edit-product-name, #cart-edit-order-qty, #cart-edit-profit, #cart-edit-time-hours, #cart-edit-time-minutes, #cart-edit-print-area, #cart-edit-manual-price, .cart-edit-recipe-sel, .cart-edit-recipe-qty').forEach((field) => {
      if (field.dataset.cartEditBound === 'true') return;
      field.dataset.cartEditBound = 'true';
      field.addEventListener('input', () => updateCartEditPreview(modal));
      field.addEventListener('change', () => updateCartEditPreview(modal));
    });
    modal.querySelectorAll('.cart-edit-recipe-remove').forEach((button) => {
      if (button.dataset.cartEditBound === 'true') return;
      button.dataset.cartEditBound = 'true';
      button.addEventListener('click', () => {
        const rows = modal.querySelectorAll('.cart-edit-recipe-row');
        if (rows.length <= 1) { const row = button.closest('.cart-edit-recipe-row'); row.querySelector('.cart-edit-recipe-sel').value = ''; row.querySelector('.cart-edit-recipe-qty').value = ''; }
        else button.closest('.cart-edit-recipe-row')?.remove();
        refreshBindings(); updateCartEditPreview(modal);
      });
    });
  };
  modal.querySelector('#cart-edit-add-material')?.addEventListener('click', () => { modal.querySelector('#cart-edit-recipe-list')?.insertAdjacentHTML('beforeend', cartEditRecipeRowTemplate()); refreshBindings(); updateCartEditPreview(modal); });
  modal.querySelector('#cart-edit-restore-auto')?.addEventListener('click', () => { const input = modal.querySelector('#cart-edit-manual-price'); if (input) input.value = ''; updateCartEditPreview(modal); });
  const saveEditedItem = async () => {
    const itemId = modal.querySelector('#cart-edit-item-id')?.value;
    const cart = ensureDraftCart();
    const index = cart.findIndex((entry) => entry.id === itemId);
    if (index === -1) return showToast('Não encontrei este item no orçamento.', false);
    const rawBreakdown = buildCartEditBreakdown(modal);
    const saved = applyCartItemBreakdown(cart, index, rawBreakdown, modal.querySelector('#cart-edit-manual-price')?.value);
    if (!saved) return showToast('Revise nome, quantidade, materiais e valores antes de salvar.', false);
    await saveState?.(true);
    closeCartItemEditModal(container);
    showToast('Item atualizado no orçamento!');
    rerender();
  };

  modal.querySelector('#cart-edit-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    await saveEditedItem();
  });

  modal.querySelector('#cart-edit-save')?.addEventListener('click', async (event) => {
    event.preventDefault();
    await saveEditedItem();
  });
  refreshBindings(); updateCartEditPreview(modal);
}

function openCartItemEditModal(container, itemId, saveState, rerender) {
  const item = ensureDraftCart().find((entry) => entry.id === itemId);
  const localModal = container.querySelector('#cart-item-edit-modal');
  document.querySelectorAll('#cart-item-edit-modal').forEach((entry) => {
    if (entry !== localModal && !container.contains(entry)) entry.remove();
  });
  const modal = localModal || document.querySelector('#cart-item-edit-modal');
  if (modal && modal.parentElement !== document.body) document.body.appendChild(modal);
  const content = modal?.querySelector('#cart-item-edit-content');
  if (!item || !modal || !content) {
    showToast('Não consegui abrir a edição deste item. Recarregue a tela e tente novamente.', false);
    return;
  }
  const breakdown = item.breakdown || {};
  const itemTimeMinutes = toNumber(item.timeMinutes || breakdown.timeMinutes || 0);
  const recipeItems = Array.isArray(item.recipeItems) && item.recipeItems.length ? item.recipeItems : [{ materialId: '', qty: '' }];
  const manualPrice = getCartItemManualPrice(item);
  content.innerHTML = `
    <form id="cart-edit-form" class="field-group calc-edit-accordion-form">
      <input id="cart-edit-item-id" type="hidden" value="${item.id}" />

      <details class="quote-edit-accordion calc-main-accordion" open>
        <summary class="quote-edit-accordion__summary">
          <span class="quote-edit-accordion__icon"><i class="fas fa-chevron-down"></i></span>
          <span class="quote-edit-accordion__text"><strong>Dados do item</strong><small>${item.productName || 'Produto'} • ${item.quantity || 1} un.</small></span>
        </summary>
        <div class="quote-edit-accordion__content">
          <div><label class="field-label">Nome do produto</label><input id="cart-edit-product-name" class="input-field" type="text" value="${item.productName || ''}" /></div>
          <div class="field-row field-row--3">
            <div><label class="field-label">Quantidade no orçamento</label><input id="cart-edit-order-qty" class="input-field" type="number" min="1" value="${item.quantity || 1}" /></div>
            <div><label class="field-label">Lucro desejado (%)</label><input id="cart-edit-profit" class="input-field" type="number" min="0" value="${breakdown.profitPercent ?? Store.getState().config.profitTarget}" /></div>
            <div><label class="field-label">Área de impressão</label><select id="cart-edit-print-area" class="select-field">${[25, 50, 75, 100].map((area) => `<option value="${area}" ${Number(breakdown.printAreaPercent || 100) === area ? 'selected' : ''}>${area}% da folha</option>`).join('')}</select></div>
          </div>
          <div class="field-row"><div><label class="field-label">Horas por unidade</label><input id="cart-edit-time-hours" class="input-field" type="number" min="0" value="${Math.floor(itemTimeMinutes / 60)}" /></div><div><label class="field-label">Minutos por unidade</label><input id="cart-edit-time-minutes" class="input-field" type="number" min="0" max="59" value="${itemTimeMinutes % 60}" /></div></div>
        </div>
      </details>

      <details class="quote-edit-accordion calc-main-accordion" open>
        <summary class="quote-edit-accordion__summary">
          <span class="quote-edit-accordion__icon"><i class="fas fa-chevron-down"></i></span>
          <span class="quote-edit-accordion__text"><strong>Preço manual deste item</strong><small>${manualPrice ? `Preço manual atual: ${formatCurrency(manualPrice)}` : 'Usa cálculo automático até você definir um preço manual.'}</small></span>
        </summary>
        <div class="quote-edit-accordion__content">
          <div class="commercial-pricing-box commercial-pricing-box--light">
            <div class="commercial-pricing-box__head"><strong>Preço manual deste item</strong><span>Use quando quiser vender acima ou abaixo do cálculo sem perder a leitura de lucro.</span></div>
            <label class="field"><span>Preço final manual do item</span><input id="cart-edit-manual-price" class="input-field" type="number" step="0.01" min="0" value="${manualPrice || ''}" placeholder="Deixe vazio para usar o cálculo" /></label>
            <button type="button" class="btn-secondary" id="cart-edit-restore-auto" style="width:100%;">Restaurar cálculo automático</button>
          </div>
          <div id="cart-edit-preview" class="cart-edit-preview"></div>
        </div>
      </details>

      <details class="quote-edit-accordion calc-main-accordion">
        <summary class="quote-edit-accordion__summary">
          <span class="quote-edit-accordion__icon"><i class="fas fa-chevron-down"></i></span>
          <span class="quote-edit-accordion__text"><strong>Materiais usados neste item</strong><small>${recipeItems.length} material(is) na receita de 1 unidade.</small></span>
        </summary>
        <div class="quote-edit-accordion__content">
          <div class="info-box">Edite aqui os dados deste item específico no orçamento. Isso não altera o produto salvo em “Produtos cadastrados”.</div>
          <div class="calc-modal__subhead"><div><p class="metric-card__eyebrow">Receita de 1 unidade</p><p class="table__title">Materiais usados neste item</p></div><button id="cart-edit-add-material" type="button" class="btn-secondary"><i class="fas fa-plus"></i><span>Adicionar material</span></button></div>
          <div id="cart-edit-recipe-list" class="grid" style="gap:1rem;">${recipeItems.map((recipeItem) => cartEditRecipeRowTemplate(recipeItem.materialId, recipeItem.qty)).join('')}</div>
        </div>
      </details>

      <div class="calc-modal__actions calc-modal__actions--sticky"><button type="button" class="btn-secondary" data-close-cart-edit>Cancelar</button><button id="cart-edit-save" type="button" class="btn-main"><i class="fas fa-save"></i><span>Salvar alterações</span></button></div>
    </form>`;
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
  modal.style.display = 'grid';
  const panel = modal.querySelector('.calc-modal__panel');
  if (panel) panel.scrollTop = 0;
  content.scrollTop = 0;
  document.body.classList.add('calc-modal-open');
  bindCartEditModalEvents(container, modal, saveState, rerender);
  requestAnimationFrame(() => modal.querySelector('#cart-edit-manual-price, #cart-edit-product-name')?.focus?.({ preventScroll: true }));
}

function updateSelectedProductSummary(container) {
  const title = container.querySelector('#calc-selected-product-name');
  const meta = container.querySelector('#calc-selected-product-meta');
  const name = getProductName(container);
  const totalMinutes = getTotalTimeMinutes(container);
  const printArea = toNumber(container.querySelector('#calc-print-area')?.value) || 100;
  const recipeCount = collectRecipeItems(container).length;

  if (title) title.textContent = name;
  if (meta) {
    const timeText = totalMinutes > 0 ? `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}min` : 'tempo não informado';
    meta.textContent = `${recipeCount} material(is) na receita • ${timeText} por unidade • impressão ${printArea}%`;
  }
}

function showCalcStep(container, step = 'start') {
  container.querySelectorAll('[data-calc-step]').forEach((panel) => {
    panel.classList.toggle('hidden', panel.dataset.calcStep !== step);
  });

  const resultPanel = container.querySelector('.result-panel');
  if (resultPanel) resultPanel.classList.toggle('calc-result-panel--active', step === 'order');

  container.querySelectorAll('.calc-flow-step').forEach((node, index) => {
    const isActive =
      ((step === 'start' || step === 'products' || step === 'new-product') && index === 0) ||
      (step === 'order' && index === 1);
    node.classList.toggle('active', isActive);
  });

  updateSelectedProductSummary(container);
  buildCurrentBreakdown(container);
}

function resetRecipeForm(container) {
  const list = container.querySelector('#recipe-list');
  if (list) list.innerHTML = recipeRowTemplate();
  const productName = container.querySelector('#calc-product-name');
  const category = container.querySelector('#calc-product-category');
  const hours = container.querySelector('#calc-time-hours');
  const minutes = container.querySelector('#calc-time-minutes');
  const printArea = container.querySelector('#calc-print-area');
  const qty = container.querySelector('#calc-order-qty');
  const profit = container.querySelector('#calc-profit');
  const updateButton = container.querySelector('#update-preset-btn');

  if (productName) productName.value = APP_CONFIG.defaultQuote.productName;
  if (category) category.value = '';
  if (hours) hours.value = 0;
  if (minutes) minutes.value = 30;
  if (printArea) printArea.value = 100;
  if (qty) qty.value = 1;
  if (profit) profit.value = Store.getState().config.profitTarget;
  if (updateButton) updateButton.classList.add('hidden');
  bindRecipeRowEvents(container);
  buildCurrentBreakdown(container);
}

function addRecipeRow(container, selectedId = '', qty = '') {
  const list = container.querySelector('#recipe-list');
  if (!list) return;
  list.insertAdjacentHTML('beforeend', recipeRowTemplate(selectedId, qty));
  bindRecipeRowEvents(container);
}

function fillRecipeFromPreset(container, preset) {
  const list = container.querySelector('#recipe-list');
  if (!list) return;
  list.innerHTML = '';
  const recipe = Array.isArray(preset.recipeItems) && preset.recipeItems.length ? preset.recipeItems : [{ materialId: '', qty: '' }];
  recipe.forEach((item) => list.insertAdjacentHTML('beforeend', recipeRowTemplate(item.materialId, item.qty)));
  container.querySelector('#calc-product-name').value = preset.productName || preset.nome || '';
  const category = container.querySelector('#calc-product-category');
  if (category) category.value = getPresetCategory(preset) === 'Sem categoria' ? '' : getPresetCategory(preset);
  container.querySelector('#calc-order-qty').value = preset.batchSize || 1;
  container.querySelector('#calc-time-hours').value = preset.timeHours || 0;
  container.querySelector('#calc-time-minutes').value = preset.timeMinutes || 0;
  container.querySelector('#calc-print-area').value = preset.printAreaPercent || 100;
  bindRecipeRowEvents(container);
  updateSelectedProductSummary(container);
  buildCurrentBreakdown(container);
}

function getSelectedPreset(container) {
  const selectedId = container.querySelector('#calc-preset-select')?.value;
  if (!selectedId) return null;
  return Store.getProductPresetById(selectedId);
}

function collectPresetPayload(container, presetName = '') {
  const productName = getProductName(container);
  const name = String(presetName || '').trim() || productName;

  return {
    nome: name,
    productName,
    batchSize: getOrderQty(container),
    categoria: container.querySelector('#calc-product-category')?.value?.trim() || 'Sem categoria',
    timeHours: toNumber(container.querySelector('#calc-time-hours')?.value) || 0,
    timeMinutes: toNumber(container.querySelector('#calc-time-minutes')?.value) || 0,
    printAreaPercent: toNumber(container.querySelector('#calc-print-area')?.value) || 100,
    recipeItems: collectRecipeItems(container),
  };
}

function refreshPresetSelect(container, selectedId = '') {
  const select = container.querySelector('#calc-preset-select');
  if (select) {
    select.innerHTML = `<option value="">Selecione um produto cadastrado</option>${renderPresetOptions(selectedId)}`;
    if (selectedId) select.value = selectedId;
  }

  const cardsHost = container.querySelector('#calc-preset-category-cards');
  if (cardsHost) {
    cardsHost.innerHTML = renderPresetCategoryCards(selectedId);
    cardsHost.querySelectorAll('[data-select-preset]').forEach((button) => {
      button.addEventListener('click', () => {
        const nextSelect = container.querySelector('#calc-preset-select');
        if (nextSelect) nextSelect.value = button.dataset.selectPreset || '';
        cardsHost.querySelectorAll('[data-select-preset]').forEach((node) => node.classList.toggle('is-active', node === button));
      });
    });
  }
}

async function editSelectedPreset(container, saveState) {
  const preset = getSelectedPreset(container);

  if (!preset) {
    showToast('Selecione um produto cadastrado para editar.', false);
    return;
  }

  fillRecipeFromPreset(container, preset);
  const updateButton = container.querySelector('#update-preset-btn');
  if (updateButton) updateButton.classList.remove('hidden');
  showCalcStep(container, 'new-product');
  showToast('Produto carregado para edição. Ajuste e clique em atualizar produto salvo.');
}

async function updateSelectedPresetFromForm(container, saveState) {
  const preset = getSelectedPreset(container);

  if (!preset) {
    showToast('Selecione um produto cadastrado para atualizar.', false);
    return;
  }

  Store.updateProductPreset(preset.id, collectPresetPayload(container, preset.nome));
  await saveState?.(true);

  refreshPresetSelect(container, preset.id);
  showToast('Produto cadastrado atualizado com sucesso!');
  showCalcStep(container, 'products');
}

async function duplicateSelectedPreset(container, saveState) {
  const preset = getSelectedPreset(container);

  if (!preset) {
    showToast('Selecione um produto cadastrado para duplicar.', false);
    return;
  }

  if (!canCreateResource('presets')) {
    showToast(getResourceLimitMessage('presets'), false);
    return;
  }

  const copy = Store.addProductPreset({
    ...structuredClone(preset),
    id: undefined,
    nome: `${preset.nome} (cópia)`,
    productName: preset.productName || preset.nome,
    recipeItems: Array.isArray(preset.recipeItems) ? structuredClone(preset.recipeItems) : [],
  });

  await saveState?.(true);

  refreshPresetSelect(container, copy?.id || '');
  showToast('Produto cadastrado duplicado com sucesso!');
}

async function deleteSelectedPreset(container, saveState) {
  const preset = getSelectedPreset(container);

  if (!preset) {
    showToast('Selecione um produto cadastrado para excluir.', false);
    return;
  }

  const confirmed = window.confirm(`Excluir o produto cadastrado "${preset.nome}"? Isso não altera orçamentos já salvos.`);
  if (!confirmed) return;

  Store.removeProductPreset(preset.id);
  await saveState?.(true);

  refreshPresetSelect(container);
  showToast('Produto cadastrado excluído.');
}

async function saveCurrentAsPreset(container, saveState) {
  const presetName = window.prompt('Digite um nome para este produto cadastrado:', getProductName(container));
  if (!presetName || !presetName.trim()) return;

  if (!canCreateResource('presets')) {
    showToast(getResourceLimitMessage('presets'), false);
    return;
  }

  const preset = Store.addProductPreset(collectPresetPayload(container, presetName));
  await saveState?.(true);

  refreshPresetSelect(container, preset?.id || '');
  if (preset?.id) {
    const select = container.querySelector('#calc-preset-select');
    if (select) select.value = preset.id;
  }

  showCalcStep(container, 'products');
  showToast(`Produto cadastrado salvo com sucesso: ${preset?.nome || presetName}`);
}

async function addCurrentItemToQuote(container, saveState, rerender) {
  const breakdown = buildCurrentBreakdown(container);
  if (!breakdown.productName || breakdown.finalPrice <= 0 || breakdown.quantity <= 0) {
    showToast('Preencha produto, quantidade e valores corretamente.', false);
    return;
  }
  ensureDraftCart().push({
    id: createLocalId('qitem'),
    productName: breakdown.productName,
    quantity: breakdown.quantity,
    unitPrice: breakdown.unitPrice,
    totalPrice: breakdown.finalPrice,
    unitCost: breakdown.unitCost,
    totalCost: breakdown.totalCost,
    profitValue: breakdown.profitValue,
    manualCommercialPrice: breakdown.manualCommercialPrice || 0,
    calculatedFinalPrice: breakdown.calculatedFinalPrice || breakdown.finalPrice,
    commercialMarginPercent: breakdown.commercialMarginPercent,
    timeMinutes: breakdown.timeMinutes,
    recipeItems: breakdown.recipeItems,
    breakdown,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  await saveState?.(true);
  showToast('Item adicionado ao orçamento!');
  rerender();
}

function loadCartItemIntoForm(container, itemId, rerender, saveState = null) {
  openCartItemEditModal(container, itemId, saveState, rerender);
}


function getDraftQuoteTotals() {
  const items = ensureDraftCart();
  const total = items.reduce((sum, item) => sum + getCartItemEffectiveTotal(item), 0);
  const cost = items.reduce((sum, item) => sum + Number(item.totalCost || 0), 0);
  const profit = items.reduce((sum, item) => sum + getCartItemEffectiveProfit(item), 0);
  const qty = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  return { items, total, cost, profit, qty, unitAverage: qty > 0 ? total / qty : 0 };
}

function renderQuoteSaveModal() {
  return `
    <div id="quote-save-modal" class="calc-modal hidden" role="dialog" aria-modal="true" aria-labelledby="quote-save-title">
      <div class="calc-modal__backdrop" data-close-quote-save></div>
      <div class="calc-modal__panel calc-modal__panel--wide">
        <div class="calc-modal__header">
          <div>
            <p class="metric-card__eyebrow">Salvar orçamento</p>
            <h3 id="quote-save-title" class="section-title" style="font-size:1.45rem;">Dados do cliente e da proposta</h3>
            <p class="section-subtitle" style="margin-bottom:0;">Confira os itens adicionados e preencha os dados mínimos antes de salvar.</p>
          </div>
          <button type="button" class="icon-btn" data-close-quote-save aria-label="Fechar"><i class="fas fa-times"></i></button>
        </div>
        <div id="quote-save-content" class="calc-modal__body"></div>
      </div>
    </div>
  `;
}

function closeQuoteSaveModal() {
  const modal = document.getElementById('quote-save-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  document.body.classList.remove('calc-modal-open');
}

function buildQuoteSaveItemsPreview(items = []) {
  if (!items.length) return '<div class="empty-state" style="padding:1rem;">Nenhum item no orçamento atual.</div>';
  return `
    <div class="quote-save-items">
      ${items.map((item, index) => `
        <div class="quote-save-item">
          <div>
            <strong>${index + 1}. ${item.productName || 'Produto'}</strong>
            <span>${Number(item.quantity || 0)} un. × ${formatCurrency(getCartItemEffectiveUnitPrice(item))}</span>
          </div>
          <strong>${formatCurrency(getCartItemEffectiveTotal(item))}</strong>
        </div>
      `).join('')}
    </div>
  `;
}

function openQuoteSaveModal(saveState, navigate) {
  const modal = document.getElementById('quote-save-modal');
  const body = document.getElementById('quote-save-content');
  if (!modal || !body) return;

  const { items, total, cost, profit, qty, unitAverage } = getDraftQuoteTotals();
  if (!items.length) {
    showToast('Adicione pelo menos um item ao orçamento.', false);
    return;
  }

  body.innerHTML = `
    <form id="quote-save-form" class="field-group">
      <div class="quote-save-summary">
        <div><span>Produtos/modelos</span><strong>${items.length}</strong></div>
        <div><span>Quantidade total</span><strong>${qty} un.</strong></div>
        <div><span>Unitário médio</span><strong>${formatCurrency(unitAverage)}</strong></div>
        <div><span>Total</span><strong>${formatCurrency(total)}</strong></div>
      </div>

      <div>
        <label class="field-label">Itens que entrarão no orçamento</label>
        ${buildQuoteSaveItemsPreview(items)}
      </div>

      <div class="field-row">
        <div>
          <label class="field-label">Nome do cliente</label>
          <input id="quote-save-customer-name" class="input-field" type="text" placeholder="Ex: Marta Luísa" />
        </div>
        <div>
          <label class="field-label">WhatsApp do cliente</label>
          <input id="quote-save-customer-phone" class="input-field" type="text" placeholder="Ex: 81999999999" />
        </div>
      </div>

      <div>
        <label class="field-label">Título/tema do orçamento</label>
        <input id="quote-save-product-name" class="input-field" type="text" value="Orçamento com ${items.length} modelo(s)" />
      </div>

      <div class="field-row">
        <div>
          <label class="field-label">Prazo</label>
          <input id="quote-save-deadline" class="input-field" type="text" value="A combinar conforme agenda." />
        </div>
        <div>
          <label class="field-label">Status inicial</label>
          <select id="quote-save-status" class="select-field">
            ${getQuoteStatusOptions().map((status) => `<option value="${status.value}" ${status.value === 'created' ? 'selected' : ''}>${status.label || status.title || status.value}</option>`).join('')}
          </select>
        </div>
      </div>

      <div>
        <label class="field-label">O que está incluso (1 item por linha)</label>
        <textarea id="quote-save-include-list" class="textarea-field" rows="4">Materiais premium de alta qualidade
Design exclusivo sob medida
Acabamento manual dedicado
Atendimento focado em cada detalhe</textarea>
      </div>

      <div>
        <label class="field-label">Observações</label>
        <textarea id="quote-save-notes" class="textarea-field" rows="3" placeholder="Ex: tema, prazo combinado, condições especiais"></textarea>
      </div>

      <div class="info-box">
        O orçamento será salvo com todos os itens, quantidades, unitários e subtotais. Esses detalhes também aparecerão na mensagem do WhatsApp e no PDF.
      </div>

      <div class="calc-modal__actions">
        <button type="button" class="btn-secondary" data-close-quote-save>Cancelar</button>
        <button type="submit" class="btn-main"><i class="fas fa-save"></i><span>Salvar orçamento</span></button>
      </div>
    </form>
  `;

  const close = () => closeQuoteSaveModal();
  modal.querySelectorAll('[data-close-quote-save]').forEach((button) => button.addEventListener('click', close));
  body.querySelector('#quote-save-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const includeList = String(body.querySelector('#quote-save-include-list')?.value || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const quote = createQuoteRecord({
      productName: body.querySelector('#quote-save-product-name')?.value?.trim() || `Orçamento com ${items.length} modelo(s)`,
      customerName: body.querySelector('#quote-save-customer-name')?.value?.trim() || '',
      customerPhone: body.querySelector('#quote-save-customer-phone')?.value?.trim() || '',
      batch: qty || 1,
      finalPrice: total,
      unitPrice: unitAverage,
      items: structuredClone(items.map(normalizeCartItemForQuote)),
      includeList,
      deadlineText: body.querySelector('#quote-save-deadline')?.value?.trim() || 'A combinar conforme agenda.',
      notes: body.querySelector('#quote-save-notes')?.value?.trim() || '',
      status: body.querySelector('#quote-save-status')?.value || 'created',
      totalMatCost: cost,
      profitValue: profit,
    });

    if (!canCreateResource('quotes')) {
      showToast(getResourceLimitMessage('quotes'), false);
      return;
    }

    Store.addQuote(quote);
    Store.getState().draftQuoteItems = [];
    await saveState?.(true);
    closeQuoteSaveModal();
    showToast('Orçamento completo salvo com todos os itens!');
    navigate?.('quotes');
  });

  modal.classList.remove('hidden');
  document.body.classList.add('calc-modal-open');
}

async function saveFullQuoteFromCart(saveState, navigate) {
  openQuoteSaveModal(saveState, navigate);
}

function filterProductPresetOptions(container) {
  const filter = String(container.querySelector('#calc-preset-filter')?.value || '').trim().toLowerCase();
  const select = container.querySelector('#calc-preset-select');
  if (!select) return;

  const currentValue = select.value;
  const presets = Store.getState().productPresets || [];
  const filtered = !filter
    ? presets
    : presets.filter((preset) => String(preset.nome || preset.productName || '').toLowerCase().includes(filter));

  select.innerHTML = `
    <option value="">${filtered.length ? 'Selecione um produto cadastrado' : 'Nenhum produto encontrado'}</option>
    ${filtered.map((preset) => `
      <option value="${preset.id}" ${String(currentValue) === String(preset.id) ? 'selected' : ''}>${preset.nome}</option>
    `).join('')}
  `;

  if (filtered.some((preset) => String(preset.id) === String(currentValue))) {
    select.value = currentValue;
  }
}

function bindRecipeRowEvents(container) {
  container.querySelectorAll('.recipe-remove').forEach((button) => {
    if (button.dataset.bound === 'true') return;
    button.dataset.bound = 'true';
    button.addEventListener('click', () => {
      const rows = container.querySelectorAll('.recipe-row');
      if (rows.length <= 1) {
        const row = button.closest('.recipe-row');
        row.querySelector('.recipe-sel').value = '';
        row.querySelector('.recipe-qty').value = '';
      } else button.closest('.recipe-row')?.remove();
      buildCurrentBreakdown(container);
    });
  });
  container.querySelectorAll('.recipe-sel, .recipe-qty').forEach((field) => {
    if (field.dataset.bound === 'true') return;
    field.dataset.bound = 'true';
    field.addEventListener('change', () => buildCurrentBreakdown(container));
    field.addEventListener('input', () => buildCurrentBreakdown(container));
  });
}

function bindCalcEvents(container, navigate, saveState, rerender) {
  container.querySelector('#calc-open-products')?.addEventListener('click', () => showCalcStep(container, 'products'));
  container.querySelector('#calc-open-new-product')?.addEventListener('click', () => {
    resetRecipeForm(container);
    showCalcStep(container, 'new-product');
  });
  container.querySelectorAll('[data-calc-back]').forEach((button) => {
    button.addEventListener('click', () => showCalcStep(container, button.dataset.calcBack || 'start'));
  });


  container.querySelectorAll('[data-select-preset]').forEach((button) => {
    button.addEventListener('click', () => {
      const select = container.querySelector('#calc-preset-select');
      if (select) select.value = button.dataset.selectPreset || '';
      container.querySelectorAll('[data-select-preset]').forEach((node) => node.classList.toggle('is-active', node === button));
    });
  });
  container.querySelector('#add-recipe-row')?.addEventListener('click', () => addRecipeRow(container));

  ['#calc-time-hours', '#calc-time-minutes', '#calc-profit', '#calc-order-qty', '#calc-print-area', '#calc-product-name', '#calc-product-category'].forEach((selector) => {
    const field = container.querySelector(selector);
    if (!field) return;
    field.addEventListener('input', () => {
      updateSelectedProductSummary(container);
      buildCurrentBreakdown(container);
    });
    field.addEventListener('change', () => {
      updateSelectedProductSummary(container);
      buildCurrentBreakdown(container);
    });
  });

  container.querySelector('#apply-preset-btn')?.addEventListener('click', () => {
    const preset = Store.getProductPresetById(container.querySelector('#calc-preset-select')?.value);
    if (!preset) return showToast('Selecione um produto cadastrado para usar.', false);
    fillRecipeFromPreset(container, preset);
    showCalcStep(container, 'order');
    showToast('Produto carregado. Agora informe quantidade e lucro.');
  });

  container.querySelector('#save-preset-btn')?.addEventListener('click', async () => {
    await saveCurrentAsPreset(container, saveState);
    showCalcStep(container, 'products');
  });

  container.querySelector('#update-preset-btn')?.addEventListener('click', async () => {
    await updateSelectedPresetFromForm(container, saveState);
  });

  container.querySelector('#edit-preset-btn')?.addEventListener('click', async () => {
    await editSelectedPreset(container, saveState);
  });

  container.querySelector('#duplicate-preset-btn')?.addEventListener('click', async () => {
    await duplicateSelectedPreset(container, saveState);
  });

  container.querySelector('#delete-preset-btn')?.addEventListener('click', async () => {
    await deleteSelectedPreset(container, saveState);
  });

  container.querySelector('#add-to-quote-btn')?.addEventListener('click', async () => addCurrentItemToQuote(container, saveState, rerender));
  container.querySelector('#add-to-quote-btn-inline')?.addEventListener('click', async () => addCurrentItemToQuote(container, saveState, rerender));
  container.querySelector('#calc-manual-commercial-price')?.addEventListener('input', () => buildCurrentBreakdown(container));
  container.querySelector('#restore-commercial-price')?.addEventListener('click', () => {
    const input = container.querySelector('#calc-manual-commercial-price');
    if (input) input.value = '';
    buildCurrentBreakdown(container);
  });
  container.querySelector('#save-quote-btn')?.addEventListener('click', async () => saveFullQuoteFromCart(saveState, navigate));
  container.querySelectorAll('[data-edit-cart-item]').forEach((button) => button.addEventListener('click', () => openCartItemEditModal(container, button.dataset.editCartItem, saveState, rerender)));
  container.querySelectorAll('[data-duplicate-cart-item]').forEach((button) => button.addEventListener('click', async () => {
    const item = ensureDraftCart().find((entry) => entry.id === button.dataset.duplicateCartItem);
    if (item) ensureDraftCart().push({ ...structuredClone(item), id: createLocalId('qitem'), productName: `${item.productName} (cópia)`, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await saveState?.(true);
    showToast('Item duplicado!');
    rerender();
  }));
  container.querySelectorAll('[data-delete-cart-item]').forEach((button) => button.addEventListener('click', async () => {
    const cart = ensureDraftCart();
    const index = cart.findIndex((entry) => entry.id === button.dataset.deleteCartItem);
    if (index !== -1) cart.splice(index, 1);
    await saveState?.(true);
    showToast('Item removido.');
    rerender();
  }));
  bindRecipeRowEvents(container);
  showCalcStep(container, 'start');
}

export function renderCalc(container, { navigate, saveState } = {}) {
  const rerender = () => renderCalc(container, { navigate, saveState });
  container.innerHTML = `
    <div class="grid" style="grid-template-columns:minmax(0,1fr) 450px;align-items:start;">
      <div class="grid" style="gap:2rem;">${renderRecipeSection()}${renderProductionSection()}${renderPricingModeNotice()}${renderQuoteCart()}</div>
      ${renderResultPanel()}
    </div>
    ${renderCartEditModal()}
    ${renderQuoteSaveModal()}
  `;
  bindCalcEvents(container, navigate, saveState, rerender);
  buildCurrentBreakdown(container);
}
