import { Store } from '../store.js';
import { formatCurrency, toNumber } from '../ui/formatters.js';
import { createTooltip, createInlineHelp } from '../ui/tooltip.js';
import { getHelp } from '../config/help-content.js';
import { showToast } from '../ui/toast.js';
import { canCreateResource, openResourceLimitModal } from '../services/accessservice.js';
import { saveRecord, deleteRecord } from '../services/firebaseservice.js';

const MATERIAL_TYPES = [
  { value: 'papel', label: 'Papel' },
  { value: 'tinta', label: 'Tinta' },
  { value: 'acabamento', label: 'Acabamento' },
  { value: 'embalagem', label: 'Embalagem' },
  { value: 'estrutura', label: 'Estrutura' },
  { value: 'outro', label: 'Outro' },
];

const CATEGORY_SUGGESTIONS = [
  'Papéis',
  'Tintas',
  'Laços e fitas',
  'Colas',
  'Adesivos',
  'Caixas',
  'Ferramentas',
  'Acabamentos',
];

let stockModal = null;

let stockFilters = {
  search: '',
  category: 'all',
  type: 'all',
};

async function persistStockItem(item) {
  if (!item?.id) throw new Error('Material sem ID para salvar.');
  await saveRecord('stock', item);
}

async function removeStockItemFromFirebase(id) {
  if (!id) throw new Error('Material sem ID para excluir.');
  await deleteRecord('stock', id);
}

function getUnitCostLabel(item) {
  const singular = String(item.unid || 'unidades').replace(/s$/, '') || 'unidade';
  return `${formatCurrency(item.unit)} / ${singular}`;
}

function renderTypeOptions(selected = 'papel') {
  return MATERIAL_TYPES.map((type) => `
    <option value="${type.value}" ${selected === type.value ? 'selected' : ''}>
      ${type.label}
    </option>
  `).join('');
}

function renderCategorySuggestions() {
  return CATEGORY_SUGGESTIONS.map((cat) => `
    <option value="${cat}"></option>
  `).join('');
}

function renderForm() {
  const state = Store.getState();
  const editingId = state.ui.editingId;
  const editingScope = state.ui.editingScope;
  const editingItem =
    editingScope === 'stock' && editingId
      ? state.stock.find((item) => item.id === editingId)
      : null;

  const costHelp = getHelp('stock', 'totalCost');
  const qtyHelp = getHelp('stock', 'quantity');

  return `
    <div class="card">
      <div class="card__body">
        <h3 class="section-title">${editingItem ? 'Editar material' : 'Novo material'}</h3>
        <p class="section-subtitle">Cadastre o material com mais detalhes para facilitar filtros, organização e precificação</p>

        <form id="stock-form" class="field-group">
          <div>
            <label class="field-label">Nome do material</label>
            <input
              id="stock-name"
              class="input-field"
              type="text"
              placeholder="Ex: Papel Offset 180g"
              value="${editingItem?.nome || ''}"
            />
          </div>

          <div class="field-row field-row--3">
            <div>
              <label class="field-label">Tipo</label>
              <select id="stock-type" class="select-field">
                ${renderTypeOptions(editingItem?.tipo || 'papel')}
              </select>
            </div>

            <div>
              <label class="field-label">Categoria</label>
              <input
                id="stock-category"
                class="input-field"
                type="text"
                list="stock-category-list"
                placeholder="Ex: Papéis"
                value="${editingItem?.categoria || ''}"
              />
              <datalist id="stock-category-list">
                ${renderCategorySuggestions()}
              </datalist>
            </div>

            <div>
              <label class="field-label">Unidade</label>
              <select id="stock-unit" class="select-field">
                ${['folhas', 'metros', 'gramas', 'ml', 'unidades'].map((unit) => `
                  <option value="${unit}" ${editingItem?.unid === unit ? 'selected' : ''}>
                    ${unit}
                  </option>
                `).join('')}
              </select>
            </div>
          </div>

          <div class="field-row">
            <div>
              <label class="field-label">
                ${createInlineHelp({
                  label: 'Custo pago',
                  help: costHelp,
                })}
              </label>
              <input
                id="stock-cost"
                class="input-field"
                type="number"
                step="0.01"
                placeholder="0.00"
                value="${editingItem?.custoTotal ?? ''}"
              />
            </div>

            <div>
              <label class="field-label">
                ${createInlineHelp({
                  label: 'Qtd comprada',
                  help: qtyHelp,
                })}
              </label>
              <input
                id="stock-qty"
                class="input-field"
                type="number"
                step="0.01"
                placeholder="100"
                value="${editingItem?.qtd ?? ''}"
              />
            </div>
          </div>

          <div class="field-row field-row--3">
            <div>
              <label class="field-label">
                Gramatura
                ${createTooltip({
                  title: 'Gramatura',
                  text: 'Muito útil para papéis. Exemplo: 180g, 230g, 240g.',
                })}
              </label>
              <input
                id="stock-grammage"
                class="input-field"
                type="text"
                placeholder="Ex: 180g"
                value="${editingItem?.gramatura || ''}"
              />
            </div>

            <div>
              <label class="field-label">
                Peso
                ${createTooltip({
                  title: 'Peso',
                  text: 'Pode ser o peso do material ou pacote, se isso ajudar no controle.',
                })}
              </label>
              <input
                id="stock-weight"
                class="input-field"
                type="text"
                placeholder="Ex: 500g"
                value="${editingItem?.peso || ''}"
              />
            </div>

            <div>
              <label class="field-label">
                Cor / acabamento
                ${createTooltip({
                  title: 'Cor ou acabamento',
                  text: 'Exemplo: branco, fosco, perolado, brilho, kraft.',
                })}
              </label>
              <input
                id="stock-finish"
                class="input-field"
                type="text"
                placeholder="Ex: Fosco"
                value="${editingItem?.acabamento || ''}"
              />
            </div>
          </div>

          <div class="field-row">
            <div>
              <label class="field-label">
                Fornecedor
                ${createTooltip({
                  title: 'Fornecedor',
                  text: 'Ajuda a lembrar onde comprar novamente e comparar custo entre fornecedores.',
                })}
              </label>
              <input
                id="stock-supplier"
                class="input-field"
                type="text"
                placeholder="Ex: Papelaria Central"
                value="${editingItem?.fornecedor || ''}"
              />
            </div>

            <div>
              <label class="field-label">
                Consumo por área
                ${createTooltip({
                  title: 'Consumo por área',
                  text: 'Campo pensado principalmente para tinta. Você poderá usar isso depois na lógica de área de impressão.',
                })}
              </label>
              <input
                id="stock-area-consumption"
                class="input-field"
                type="number"
                step="0.0001"
                placeholder="Ex: 0.15"
                value="${editingItem?.consumoPorArea ?? ''}"
              />
            </div>
          </div>

          <div>
            <label class="field-label">Observações</label>
            <textarea
              id="stock-notes"
              class="input-field"
              rows="3"
              placeholder="Anotações úteis sobre esse material"
            >${editingItem?.observacoes || ''}</textarea>
          </div>

          <div class="info-box">
            O sistema continuará calculando o custo unitário automaticamente, mas agora você terá mais contexto para encontrar, filtrar e usar melhor seus materiais.
          </div>

          <div class="field-group" style="margin-top: 0.5rem;">
            <button class="btn-main" type="submit">
              ${editingItem ? 'Salvar alteração' : 'Adicionar ao estoque'}
            </button>

            ${editingItem ? `
              <button class="btn-ghost" id="stock-cancel-btn" type="button">
                Cancelar edição
              </button>
            ` : ''}
          </div>
        </form>
      </div>
    </div>
  `;
}


function normalizeFilterText(value = '') {
  return String(value || '').trim().toLowerCase();
}

function getStockCategory(item = {}) {
  return String(item.categoria || item.category || 'Sem categoria').trim() || 'Sem categoria';
}

function getStockTypeLabel(value = '') {
  const type = MATERIAL_TYPES.find((item) => item.value === value);
  return type?.label || value || 'Material';
}

function getStockFilterData(stock = []) {
  const categories = [...new Set(stock.map(getStockCategory))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const types = [...new Set(stock.map((item) => item.tipo || 'outro'))]
    .filter(Boolean)
    .sort((a, b) => getStockTypeLabel(a).localeCompare(getStockTypeLabel(b), 'pt-BR'));

  return { categories, types };
}

function getFilteredStock(stock = []) {
  const search = normalizeFilterText(stockFilters.search);
  const category = stockFilters.category || 'all';
  const type = stockFilters.type || 'all';

  return stock.filter((item) => {
    const itemCategory = getStockCategory(item);
    const itemType = item.tipo || 'outro';
    const searchable = normalizeFilterText([
      item.nome,
      item.tipo,
      getStockTypeLabel(item.tipo),
      itemCategory,
      item.gramatura,
      item.peso,
      item.acabamento,
      item.fornecedor,
      item.observacoes,
    ].filter(Boolean).join(' '));

    const matchesSearch = !search || searchable.includes(search);
    const matchesCategory = category === 'all' || itemCategory === category;
    const matchesType = type === 'all' || itemType === type;

    return matchesSearch && matchesCategory && matchesType;
  });
}

function renderStockSummaryCards(stock = [], filtered = []) {
  const totalValue = stock.reduce((sum, item) => {
    return sum + toNumber(item.custoTotal || item.totalCost || item.valorTotal || item.total || 0);
  }, 0);

  const filteredValue = filtered.reduce((sum, item) => {
    return sum + toNumber(item.custoTotal || item.totalCost || item.valorTotal || item.total || 0);
  }, 0);

  const { categories } = getStockFilterData(stock);

  return `
    <div class="grid grid-3" style="margin-bottom:1rem;">
      <div class="card card--dashed" style="box-shadow:none;">
        <div class="card__body" style="padding:1rem;">
          <p class="metric-card__eyebrow">Materiais</p>
          <p class="table__title" style="font-size:1.15rem;">${stock.length}</p>
          <p class="table__meta">${filtered.length} visível(is) no filtro</p>
        </div>
      </div>

      <div class="card card--dashed" style="box-shadow:none;">
        <div class="card__body" style="padding:1rem;">
          <p class="metric-card__eyebrow">Categorias</p>
          <p class="table__title" style="font-size:1.15rem;">${categories.length}</p>
          <p class="table__meta">Organização do estoque</p>
        </div>
      </div>

      <div class="card card--dashed" style="box-shadow:none;">
        <div class="card__body" style="padding:1rem;">
          <p class="metric-card__eyebrow">Valor filtrado</p>
          <p class="table__title" style="font-size:1.15rem;color:var(--brand-green);">${formatCurrency(stockFilters.search || stockFilters.category !== 'all' || stockFilters.type !== 'all' ? filteredValue : totalValue)}</p>
          <p class="table__meta">Baseado no custo pago</p>
        </div>
      </div>
    </div>
  `;
}

function renderStockFilters(stock = []) {
  const { categories, types } = getStockFilterData(stock);
  const hasActiveFilters = Boolean(stockFilters.search || stockFilters.category !== 'all' || stockFilters.type !== 'all');

  return `
    <div class="stock-filter-panel" style="margin:1rem 0;">
      <div class="field-row field-row--3" style="align-items:end;">
        <div>
          <label class="field-label">Buscar material</label>
          <input
            id="stock-search-filter"
            class="input-field"
            type="search"
            placeholder="Nome, fornecedor, gramatura, acabamento..."
            value="${escapeAttr(stockFilters.search)}"
          />
        </div>

        <div>
          <label class="field-label">Categoria</label>
          <select id="stock-category-filter" class="select-field">
            <option value="all">Todas as categorias</option>
            ${categories.map((category) => `
              <option value="${escapeAttr(category)}" ${stockFilters.category === category ? 'selected' : ''}>${category}</option>
            `).join('')}
          </select>
        </div>

        <div>
          <label class="field-label">Tipo</label>
          <select id="stock-type-filter" class="select-field">
            <option value="all">Todos os tipos</option>
            ${types.map((type) => `
              <option value="${escapeAttr(type)}" ${stockFilters.type === type ? 'selected' : ''}>${getStockTypeLabel(type)}</option>
            `).join('')}
          </select>
        </div>
      </div>

      ${hasActiveFilters ? `
        <div style="display:flex;justify-content:flex-end;margin-top:.75rem;">
          <button class="btn-secondary" type="button" data-clear-stock-filters>
            <i class="fas fa-filter-circle-xmark"></i>
            <span>Limpar filtros</span>
          </button>
        </div>
      ` : ''}
    </div>
  `;
}


function renderStockCategoryAccordions(items = []) {
  const groups = items.reduce((acc, item) => {
    const category = getStockCategory(item);
    if (!acc[category]) acc[category] = [];
    acc[category].push(item);
    return acc;
  }, {});

  return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([category, group], index) => {
    const total = group.reduce((sum, item) => sum + toNumber(item.custoTotal || item.totalCost || item.valorTotal || item.total || 0), 0);
    return `
      <details class="stock-accordion" ${index === 0 ? 'open' : ''}>
        <summary>
          <span><i class="fas fa-layer-group"></i><strong>${category}</strong></span>
          <em>${group.length} item(ns) · ${formatCurrency(total)}</em>
        </summary>
        <div class="stock-card-grid">
          ${group.map((item) => `
            <article class="stock-premium-card">
              <div class="stock-premium-card__top">
                <div>
                  <p class="metric-card__eyebrow">${getStockTypeLabel(item.tipo || 'outro')}</p>
                  <h4>${item.nome}</h4>
                  <span>${[item.gramatura, item.peso, item.acabamento, item.fornecedor].filter(Boolean).join(' • ') || 'Sem detalhes extras'}</span>
                </div>
                <strong>${getUnitCostLabel(item)}</strong>
              </div>
              <div class="stock-premium-card__meta">
                <span>Total pago: <b>${formatCurrency(item.custoTotal)}</b></span>
                <span>Unidade: <b>${item.unidade || item.medida || item.tipoMedida || 'un.'}</b></span>
              </div>
              ${item.observacoes ? `<p class="stock-premium-card__note">${item.observacoes}</p>` : ''}
              <div class="stock-premium-card__actions">
                <button class="btn-secondary btn-icon-action" type="button" data-stock-edit="${item.id}" title="Editar" aria-label="Editar"><i class="fas fa-edit"></i></button>
                <button class="btn-secondary btn-icon-action" type="button" data-stock-duplicate="${item.id}" title="Duplicar" aria-label="Duplicar"><i class="fas fa-copy"></i></button>
                <button class="btn-ghost" type="button" data-stock-delete="${item.id}" style="color:#c53030;"><i class="fas fa-trash"></i></button>
              </div>
            </article>
          `).join('')}
        </div>
      </details>
    `;
  }).join('');
}

function renderTable() {
  const state = Store.getState();
  const stock = Array.isArray(state.stock) ? state.stock : [];
  const filteredStock = getFilteredStock(stock);

  return `
    <div class="card">
      <div class="card__body">
        <h3 class="section-title">Materiais cadastrados</h3>
        <p class="section-subtitle">Estoque em sanfonas por categoria, com cards mais confortáveis para celular e leitura rápida de custo.</p>

        ${stock.length ? renderStockSummaryCards(stock, filteredStock) : ''}
        ${stock.length ? renderStockFilters(stock) : ''}

        ${
          stock.length === 0
            ? `<div class="empty-state">Você ainda não cadastrou materiais. Comece pelo primeiro item que mais usa na produção.</div>`
            : filteredStock.length === 0
              ? `<div class="empty-state">Nenhum material encontrado com os filtros atuais.</div>`
              : `<div class="stock-accordion-list">${renderStockCategoryAccordions(filteredStock)}</div>`
        }
      </div>
    </div>
  `;
}

function escapeAttr(value = '') {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getStockModalItem() {
  const state = Store.getState();
  if (!stockModal) return null;

  if (stockModal.mode === 'edit') {
    return state.stock.find((item) => String(item.id) === String(stockModal.id)) || null;
  }

  if (stockModal.mode === 'duplicate') {
    const source = state.stock.find((item) => String(item.id) === String(stockModal.id));
    if (!source) return null;
    return {
      ...source,
      nome: stockModal.prefilledName || `${source.nome || 'Material'} (cópia)`,
    };
  }

  return null;
}

function renderStockModal() {
  if (!stockModal) return '';

  const item = getStockModalItem();
  if (!item) return '';

  const isDuplicate = stockModal.mode === 'duplicate';
  const title = isDuplicate ? 'Duplicar material' : 'Editar material';
  const subtitle = isDuplicate
    ? 'Revise os dados e salve como um novo material do estoque.'
    : 'Atualize este material sem sair da lista do estoque.';

  return `
    <div class="calc-modal stock-edit-modal" role="dialog" aria-modal="true" aria-labelledby="stock-modal-title">
      <button class="calc-modal__backdrop" type="button" data-stock-modal-close aria-label="Fechar edição"></button>

      <div class="calc-modal__panel calc-modal__panel--wide">
        <div class="calc-modal__header">
          <div>
            <p class="metric-card__eyebrow">Estoque</p>
            <h3 id="stock-modal-title" class="section-title">${title}</h3>
            <p class="section-subtitle">${subtitle}</p>
          </div>
          <button class="icon-btn" type="button" data-stock-modal-close aria-label="Fechar">
            <i class="fas fa-times"></i>
          </button>
        </div>

        <form id="stock-modal-form" class="calc-modal__body field-group">
          <div>
            <label class="field-label">Nome do material</label>
            <input id="stock-modal-name" class="input-field" type="text" placeholder="Ex: Papel Offset 180g" value="${escapeAttr(item.nome)}" />
          </div>

          <div class="field-row field-row--3">
            <div>
              <label class="field-label">Tipo</label>
              <select id="stock-modal-type" class="select-field">
                ${renderTypeOptions(item.tipo || 'papel')}
              </select>
            </div>

            <div>
              <label class="field-label">Categoria</label>
              <input id="stock-modal-category" class="input-field" type="text" list="stock-modal-category-list" placeholder="Ex: Papéis" value="${escapeAttr(item.categoria)}" />
              <datalist id="stock-modal-category-list">
                ${renderCategorySuggestions()}
              </datalist>
            </div>

            <div>
              <label class="field-label">Unidade</label>
              <select id="stock-modal-unit" class="select-field">
                ${['folhas', 'metros', 'gramas', 'ml', 'unidades'].map((unit) => `
                  <option value="${unit}" ${item.unid === unit ? 'selected' : ''}>${unit}</option>
                `).join('')}
              </select>
            </div>
          </div>

          <div class="field-row">
            <div>
              <label class="field-label">Custo pago</label>
              <input id="stock-modal-cost" class="input-field" type="number" step="0.01" placeholder="0.00" value="${item.custoTotal ?? ''}" />
            </div>

            <div>
              <label class="field-label">Qtd comprada</label>
              <input id="stock-modal-qty" class="input-field" type="number" step="0.01" placeholder="100" value="${item.qtd ?? ''}" />
            </div>
          </div>

          <div class="field-row field-row--3">
            <div>
              <label class="field-label">Gramatura</label>
              <input id="stock-modal-grammage" class="input-field" type="text" placeholder="Ex: 180g" value="${escapeAttr(item.gramatura)}" />
            </div>
            <div>
              <label class="field-label">Peso</label>
              <input id="stock-modal-weight" class="input-field" type="text" placeholder="Ex: 500g" value="${escapeAttr(item.peso)}" />
            </div>
            <div>
              <label class="field-label">Cor / acabamento</label>
              <input id="stock-modal-finish" class="input-field" type="text" placeholder="Ex: Fosco" value="${escapeAttr(item.acabamento)}" />
            </div>
          </div>

          <div class="field-row">
            <div>
              <label class="field-label">Fornecedor</label>
              <input id="stock-modal-supplier" class="input-field" type="text" placeholder="Ex: Papelaria Central" value="${escapeAttr(item.fornecedor)}" />
            </div>
            <div>
              <label class="field-label">Consumo por área</label>
              <input id="stock-modal-area-consumption" class="input-field" type="number" step="0.0001" placeholder="Ex: 0.15" value="${item.consumoPorArea ?? ''}" />
            </div>
          </div>

          <div>
            <label class="field-label">Observações</label>
            <textarea id="stock-modal-notes" class="textarea-field" rows="4" placeholder="Anotações úteis sobre esse material">${item.observacoes || ''}</textarea>
          </div>

          <div class="info-box">
            O custo unitário será recalculado automaticamente usando o custo pago dividido pela quantidade comprada.
          </div>

          <div class="calc-modal__actions">
            <button class="btn-secondary" type="button" data-stock-modal-close>Cancelar</button>
            <button class="btn-main" type="submit">
              <i class="fas fa-save"></i>
              <span>${isDuplicate ? 'Salvar como novo material' : 'Salvar alterações'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function getStockModalPayload() {
  const nome = document.getElementById('stock-modal-name')?.value?.trim() || '';
  const tipo = document.getElementById('stock-modal-type')?.value || 'papel';
  const categoria = document.getElementById('stock-modal-category')?.value?.trim() || '';
  const custoTotal = toNumber(document.getElementById('stock-modal-cost')?.value);
  const qtd = toNumber(document.getElementById('stock-modal-qty')?.value);
  const unid = document.getElementById('stock-modal-unit')?.value || 'unidades';
  const gramatura = document.getElementById('stock-modal-grammage')?.value?.trim() || '';
  const peso = document.getElementById('stock-modal-weight')?.value?.trim() || '';
  const acabamento = document.getElementById('stock-modal-finish')?.value?.trim() || '';
  const fornecedor = document.getElementById('stock-modal-supplier')?.value?.trim() || '';
  const consumoPorArea = toNumber(document.getElementById('stock-modal-area-consumption')?.value);
  const observacoes = document.getElementById('stock-modal-notes')?.value?.trim() || '';

  if (!nome || custoTotal <= 0 || qtd <= 0) {
    showToast('Preencha corretamente nome, custo e quantidade.', false);
    return null;
  }

  return {
    nome,
    tipo,
    categoria,
    custoTotal,
    qtd,
    unid,
    unit: custoTotal / qtd,
    gramatura,
    peso,
    acabamento,
    fornecedor,
    consumoPorArea,
    observacoes,
  };
}

async function handleStockModalSubmit(event, rerender, saveState) {
  event.preventDefault();

  if (!stockModal) return;
  const payload = getStockModalPayload();
  if (!payload) return;

  const previousStock = Store.listStock().map((item) => ({ ...item }));

  try {
    let savedItem = null;

    if (stockModal.mode === 'edit') {
      savedItem = Store.updateStock(stockModal.id, payload);
      if (!savedItem) throw new Error('Material não encontrado para edição.');
      await persistStockItem(savedItem, saveState);
      showToast('Material atualizado com sucesso!');
    } else {
      if (!canCreateResource('materials')) {
        openResourceLimitModal('materials');
        return;
      }
      savedItem = Store.addStock(payload);
      await persistStockItem(savedItem, saveState);
      showToast('Material duplicado e salvo no estoque!');
    }

    stockModal = null;
    rerender();
  } catch (error) {
    Store.getState().stock = previousStock;
    console.error('Falha ao persistir material:', error);
    showToast('Não foi possível salvar este material no Firebase.', false);
    rerender();
  }
}

async function handleSubmit(event, rerender, saveState) {
  event.preventDefault();

  const state = Store.getState();
  const editingId = state.ui.editingId;
  const editingScope = state.ui.editingScope;

  const nome = document.getElementById('stock-name')?.value?.trim() || '';
  const tipo = document.getElementById('stock-type')?.value || 'papel';
  const categoria = document.getElementById('stock-category')?.value?.trim() || '';
  const custoTotal = toNumber(document.getElementById('stock-cost')?.value);
  const qtd = toNumber(document.getElementById('stock-qty')?.value);
  const unid = document.getElementById('stock-unit')?.value || 'unidades';
  const gramatura = document.getElementById('stock-grammage')?.value?.trim() || '';
  const peso = document.getElementById('stock-weight')?.value?.trim() || '';
  const acabamento = document.getElementById('stock-finish')?.value?.trim() || '';
  const fornecedor = document.getElementById('stock-supplier')?.value?.trim() || '';
  const consumoPorArea = toNumber(document.getElementById('stock-area-consumption')?.value);
  const observacoes = document.getElementById('stock-notes')?.value?.trim() || '';

  if (!nome || custoTotal <= 0 || qtd <= 0) {
    showToast('Preencha corretamente nome, custo e quantidade.', false);
    return;
  }

  const payload = {
    nome,
    tipo,
    categoria,
    custoTotal,
    qtd,
    unid,
    unit: custoTotal / qtd,
    gramatura,
    peso,
    acabamento,
    fornecedor,
    consumoPorArea,
    observacoes,
  };

  const previousStock = Store.listStock().map((item) => ({ ...item }));

  try {
    let savedItem = null;

    if (editingId && editingScope === 'stock') {
      savedItem = Store.updateStock(editingId, payload);
      if (!savedItem) throw new Error('Material não encontrado para edição.');
      await persistStockItem(savedItem, saveState);
      Store.clearEditing();
      showToast('Material atualizado com sucesso!');
    } else {
      if (!canCreateResource('materials')) {
        openResourceLimitModal('materials');
        return;
      }
      savedItem = Store.addStock(payload);
      await persistStockItem(savedItem, saveState);
      showToast('Material adicionado ao estoque!');
    }

    rerender();
  } catch (error) {
    Store.getState().stock = previousStock;
    console.error('Falha ao persistir material:', error);
    showToast('Não foi possível salvar este material no Firebase.', false);
    rerender();
  }
}

function bindEvents(container, rerender, saveState) {
  const form = container.querySelector('#stock-form');
  if (form) {
    form.addEventListener('submit', (event) => {
      handleSubmit(event, rerender, saveState);
    });
  }

  const cancelButton = container.querySelector('#stock-cancel-btn');
  if (cancelButton) {
    cancelButton.addEventListener('click', () => {
      Store.clearEditing();
      rerender();
    });
  }

  const searchFilter = container.querySelector('#stock-search-filter');
  if (searchFilter) {
    searchFilter.addEventListener('input', () => {
      stockFilters.search = searchFilter.value || '';
      rerender();
    });
  }

  const categoryFilter = container.querySelector('#stock-category-filter');
  if (categoryFilter) {
    categoryFilter.addEventListener('change', () => {
      stockFilters.category = categoryFilter.value || 'all';
      rerender();
    });
  }

  const typeFilter = container.querySelector('#stock-type-filter');
  if (typeFilter) {
    typeFilter.addEventListener('change', () => {
      stockFilters.type = typeFilter.value || 'all';
      rerender();
    });
  }

  container.querySelectorAll('[data-clear-stock-filters]').forEach((button) => {
    button.addEventListener('click', () => {
      stockFilters = { search: '', category: 'all', type: 'all' };
      rerender();
    });
  });

  container.querySelectorAll('[data-stock-edit]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.getAttribute('data-stock-edit');
      stockModal = { mode: 'edit', id };
      Store.clearEditing();
      rerender();
    });
  });

  container.querySelectorAll('[data-stock-duplicate]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.getAttribute('data-stock-duplicate');
      const item = Store.getState().stock.find((stockItem) => String(stockItem.id) === String(id));
      stockModal = {
        mode: 'duplicate',
        id,
        prefilledName: item?.nome ? `${item.nome} (cópia)` : 'Material duplicado',
      };
      Store.clearEditing();
      rerender();
    });
  });

  const modalForm = container.querySelector('#stock-modal-form');
  if (modalForm) {
    modalForm.addEventListener('submit', (event) => {
      handleStockModalSubmit(event, rerender, saveState);
    });
  }

  container.querySelectorAll('[data-stock-modal-close]').forEach((button) => {
    button.addEventListener('click', () => {
      stockModal = null;
      rerender();
    });
  });

  container.querySelectorAll('[data-stock-delete]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.getAttribute('data-stock-delete');
      const ok = window.confirm('Excluir este material do estoque? Essa ação não poderá ser desfeita.');
      if (!ok) return;
      const previousStock = Store.listStock().map((item) => ({ ...item }));
      try {
        Store.removeStock(id);
        await removeStockItemFromFirebase(id);
        if (Store.getState().ui.editingId === id) {
          Store.clearEditing();
        }
        showToast('Material removido do estoque.');
        rerender();
      } catch (error) {
        Store.getState().stock = previousStock;
        console.error('Falha ao excluir material:', error);
        showToast('Não foi possível excluir este material no Firebase.', false);
        rerender();
      }
    });
  });
}

export function renderStock(container, { saveState } = {}) {
  const rerender = () => renderStock(container, { saveState });

  container.innerHTML = `
    <div class="grid" style="grid-template-columns: minmax(340px, 430px) minmax(0, 1fr); align-items: start;">
      ${renderForm()}
      ${renderTable()}
    </div>
    ${renderStockModal()}
  `;

  bindEvents(container, rerender, saveState);
}