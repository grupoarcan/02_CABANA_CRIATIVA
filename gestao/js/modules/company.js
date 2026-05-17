import { Store } from '../store.js';
import { APP_CONFIG } from '../config/app-config.js';
import { getHelp } from '../config/help-content.js';
import { calculateHourlyRate } from '../services/pricingservice.js';
import { formatCurrency, toNumber } from '../ui/formatters.js';
import { createInlineHelp } from '../ui/tooltip.js';
import { createInfoCard } from '../ui/infocard.js';
import { showToast } from '../ui/toast.js';
import { getQuoteStatusOptions, setQuoteStatusSettings } from '../services/quoteservice.js';
import { saveGlobalGestaoQuoteSettings } from '../services/firebaseservice.js';
import { isFeatureEnabled, openFeatureUpgradeModal, getCurrentPlanDetails } from '../services/accessservice.js';

let companyEditing = {
  scope: null,
  id: null,
};

function createLocalId(prefix = 'item') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function setCompanyEditing(scope, id) {
  companyEditing = { scope, id };
}

function clearCompanyEditing() {
  companyEditing = { scope: null, id: null };
}

function getCompanyEditingItem(scope) {
  const state = Store.getState();
  if (companyEditing.scope !== scope || !companyEditing.id) return null;
  const list = Array.isArray(state[scope]) ? state[scope] : [];
  return list.find((item) => String(item.id) === String(companyEditing.id)) || null;
}

function updateCompanyListItem(scope, id, payload) {
  const state = Store.getState();
  const list = Array.isArray(state[scope]) ? state[scope] : [];
  state[scope] = list.map((item) => {
    if (String(item.id) !== String(id)) return item;
    return { ...item, ...payload, id: item.id };
  });
}

function duplicateCompanyListItem(scope, id, addCallback) {
  const state = Store.getState();
  const source = (Array.isArray(state[scope]) ? state[scope] : []).find((item) => String(item.id) === String(id));
  if (!source) return false;

  const copy = {
    ...source,
    id: createLocalId(scope),
    nome: `${source.nome || 'Item'} (cópia)`,
  };

  addCallback(copy);
  return true;
}

function parseFrequencyFromText(value = '') {
  const match = String(value || '').match(/(\d+(?:[,.]\d+)?)/);
  return match ? toNumber(match[1].replace(',', '.')) : 1;
}

function getTeamBaseValues(item = null) {
  if (!item) return { valorBase: '', qtdMes: '', periodicidade: 'mensal' };

  const tipo = item.tipo || 'mensal';
  const qtdMes = tipo === 'mensal' ? 1 : Math.max(toNumber(item.qtdMes), parseFrequencyFromText(item.periodicidade), 1);
  const valorBase = toNumber(item.valorBase) || (tipo === 'mensal' ? toNumber(item.valor) : toNumber(item.valor) / qtdMes);

  return {
    valorBase: valorBase || '',
    qtdMes: tipo === 'mensal' ? '' : qtdMes,
    periodicidade: item.periodicidade || 'mensal',
  };
}

function renderProfiles() {
  const { config } = Store.getState();

  return `
    <div class="grid grid-3">
      ${Object.values(APP_CONFIG.businessProfiles).map((profile) => `
        <button
          type="button"
          class="card"
          data-profile="${profile.key}"
          style="
            text-align:left;
            cursor:pointer;
            border:${config.profile === profile.key ? '2px solid var(--brand-primary)' : '1px solid var(--border-soft)'};
            background:${config.profile === profile.key ? 'rgba(205,104,57,0.05)' : 'var(--white)'};
          "
        >
          <div class="card__body">
            <p class="metric-card__eyebrow">${profile.label}</p>
            <p class="table__title">${profile.description}</p>
          </div>
        </button>
      `).join('')}
    </div>
  `;
}

function renderWorkingDays() {
  const days = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  const { config } = Store.getState();
  const help = getHelp('company', 'workingDays');

  return `
    <div>
      <label class="field-label">
        ${createInlineHelp({
          label: 'Dias de trabalho',
          help,
        })}
      </label>
      <div style="display:flex;gap:.55rem;flex-wrap:wrap;">
        ${days.map((day, index) => `
          <button
            type="button"
            class="day-pill ${config.workingDays.includes(index) ? 'active' : ''}"
            data-day="${index}"
          >
            ${day}
          </button>
        `).join('')}
      </div>
    </div>
  `;
}




function getCompanyIdentityValues() {
  const config = Store.getState().config || {};
  return {
    companyName: config.companyName || config.businessName || '',
    pdfSubtitle: config.pdfSubtitle || 'Ateliê de Papelaria Personalizada',
    pdfFooter: config.pdfFooter || 'Obrigada por confiar no nosso trabalho artesanal. Cada detalhe é pensado com carinho para tornar seu momento ainda mais especial.',
    pdfAccentColor: config.pdfAccentColor || '#CD6839',
    pdfTerms: config.pdfTerms || '',
    pdfAdvancedFooter: config.pdfAdvancedFooter || '',
  };
}

function renderPdfVariableChips(target = 'company-pdf-footer-input') {
  const variables = [
    ['{{cliente}}', 'cliente'],
    ['{{titulo}}', 'título'],
    ['{{itens}}', 'itens'],
    ['{{total}}', 'total'],
    ['{{prazo}}', 'prazo'],
    ['{{campanha}}', 'campanha'],
    ['{{empresa}}', 'empresa'],
    ['{{whatsapp}}', 'WhatsApp'],
    ['{{data}}', 'data'],
  ];

  return `
    <div class="pdf-variable-box">
      <div class="pdf-variable-box__head">
        <strong><i class="fas fa-wand-magic-sparkles"></i> Variáveis automáticas</strong>
        <small>Toque para inserir no texto ativo do PDF.</small>
      </div>
      <div class="status-variable-grid pdf-variable-grid">
        ${variables.map(([token, label]) => `
          <button type="button" class="status-variable-chip" data-company-insert-pdf-variable="${token}" data-pdf-variable-target="${target}">
            <strong>${token}</strong><span>${label}</span>
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

function renderPlanLockCard({ title, text, planLabel = 'plano Profissional', featureKey = 'quotePdf' }) {
  return `
    <div class="plan-lock-card upgrade-soft-card">
      <div class="plan-lock-card__icon"><i class="fas fa-sparkles"></i></div>
      <div>
        <strong>${title}</strong>
        <p>${text}</p>
        <small class="upgrade-soft-card__hint">Você pode continuar usando o sistema normalmente. Este recurso fica visível para mostrar o que o upgrade libera.</small>
        <button class="btn-secondary" type="button" data-upgrade-feature="${featureKey}">Ver valor do ${planLabel}</button>
      </div>
    </div>
  `;
}

function renderCompanyIdentitySection() {
  const identity = getCompanyIdentityValues();
  const plan = getCurrentPlanDetails();
  const canEditBasicPdf = isFeatureEnabled('pdfBasicCustomization') || isFeatureEnabled('quotePdf');
  const canEditAdvancedPdf = isFeatureEnabled('pdfAdvancedCustomization') || isFeatureEnabled('pdfIdentity');
  const canEditPdfFooter = canEditBasicPdf || canEditAdvancedPdf;

  return `
    <div class="card company-pdf-card ${!canEditBasicPdf ? 'company-pdf-card--locked' : ''}">
      <div class="card__body">
        <div class="company-section-head">
          <div>
            <p class="metric-card__eyebrow">Identidade e PDF</p>
            <h3 class="section-title" style="font-size:1.35rem;margin-bottom:.25rem;">Personalização do orçamento profissional</h3>
            <p class="section-subtitle" style="margin-bottom:0;">Configure como o PDF se apresenta ao cliente, respeitando o plano ativo da conta.</p>
          </div>
          <span class="plan-chip"><i class="fas fa-crown"></i> ${plan.label}</span>
        </div>

        ${!canEditBasicPdf ? renderPlanLockCard({
          title: 'PDF profissional disponível no plano Profissional',
          text: 'Seu orçamento continua funcionando no modelo padrão. Ao subir para o Profissional, você libera título, subtítulo, cor principal e mensagem final do PDF.',
          planLabel: 'plano Profissional',
          featureKey: 'quotePdf',
        }) : ''}

        <div class="field-group ${!canEditBasicPdf ? 'is-disabled-section' : ''}">
          <div class="company-subsection-title">
            <strong>PDF básico</strong>
            <span>Disponível no Profissional</span>
          </div>
          <div class="field-row">
            <div>
              <label class="field-label">Título do PDF</label>
              <input id="company-name-input" class="input-field" type="text" value="${identity.companyName}" ${!canEditBasicPdf ? 'disabled' : ''} placeholder="Ex: Cabana Criativa" />
            </div>
            <div>
              <label class="field-label">Subtítulo do PDF</label>
              <input id="company-pdf-subtitle-input" class="input-field" type="text" value="${identity.pdfSubtitle}" ${!canEditBasicPdf ? 'disabled' : ''} placeholder="Ex: Ateliê de Papelaria Personalizada" />
            </div>
          </div>

          <div class="field-row">
            <div>
              <label class="field-label">Cor principal do PDF</label>
              <input id="company-pdf-color-input" class="input-field" type="color" value="${identity.pdfAccentColor}" ${!canEditBasicPdf ? 'disabled' : ''} />
              <p class="calc-helper-text">Usada em detalhes visuais do PDF.</p>
            </div>
            <div>
              <label class="field-label">Mensagem final simples</label>
              <input id="company-pdf-footer-input" class="input-field" type="text" value="${identity.pdfFooter}" ${!canEditPdfFooter ? 'disabled' : ''} placeholder="Mensagem de fechamento do orçamento" />
            </div>
          </div>
        </div>

        ${canEditBasicPdf ? renderPdfVariableChips('company-pdf-footer-input') : ''}

        <div class="field-group ${!canEditAdvancedPdf ? 'is-disabled-section' : ''}">
          <div class="company-subsection-title">
            <strong>PDF avançado</strong>
            <span>Disponível no Premium</span>
          </div>
          ${!canEditAdvancedPdf ? renderPlanLockCard({
            title: 'Identidade completa liberada no Premium',
            text: 'Logo, rodapé avançado, condições comerciais, termos, políticas e blocos dinâmicos ficam preparados para o plano Premium.',
            planLabel: 'plano Premium',
            featureKey: 'pdfAdvancedCustomization',
          }) : `
            <div class="field-row">
              <div>
                <label class="field-label">Condições comerciais</label>
                <textarea id="company-pdf-terms-input" class="textarea-field" rows="3" placeholder="Ex: validade da proposta, sinal, entrega e observações comerciais">${identity.pdfTerms || ''}</textarea>
              </div>
              <div>
                <label class="field-label">Rodapé avançado</label>
                <textarea id="company-pdf-advanced-footer-input" class="textarea-field" rows="3" placeholder="Ex: redes sociais, endereço, agradecimento e CTA">${identity.pdfAdvancedFooter || ''}</textarea>
              </div>
            </div>
            ${renderPdfVariableChips('company-pdf-terms-input')}
          `}
        </div>
      </div>
    </div>
  `;
}

function renderCompanyGuideHeader() {
  return `
    <section class="card company-guide-hero">
      <div class="card__body company-guide-hero__body">
        <div class="company-guide-hero__icon"><i class="fas fa-route"></i></div>
        <div class="company-guide-hero__content">
          <p class="metric-card__eyebrow">Configuração guiada</p>
          <h2>Configure sua empresa com calma e venda com preço real.</h2>
          <p>
            Esta área prepara a base do Cabana Gestão. Jornada, custos, equipamentos, equipe, PDF, WhatsApp e status influenciam diretamente sua hora técnica, seus orçamentos e a leitura do dashboard financeiro.
          </p>
          <div class="company-guide-hero__tips">
            <span><i class="fas fa-check-circle"></i> Preencha por etapas</span>
            <span><i class="fas fa-check-circle"></i> Revise quando seus custos mudarem</span>
            <span><i class="fas fa-check-circle"></i> Quanto mais completo, mais fiel será o preço</span>
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderCompanySetupSteps() {
  const steps = [
    { number: '1', title: 'Escolha o modo', text: 'Defina se o cálculo será simples ou profissional. Isso muda como a hora técnica interpreta o negócio.' },
    { number: '2', title: 'Defina a jornada', text: 'Informe dias e horas focadas para o sistema entender sua capacidade real de produção.' },
    { number: '3', title: 'Cadastre a estrutura', text: 'Inclua custos fixos, equipamentos e equipe para aproximar o preço da realidade.' },
    { number: '4', title: 'Configure PDF/WhatsApp', text: 'Libere personalizações conforme o plano: mensagens no Essencial, PDF no Profissional e avançado no Premium.' },
    { number: '5', title: 'Ajuste status', text: 'Organize o fluxo comercial e as mensagens que guiam o atendimento ao cliente.' },
    { number: '6', title: 'Leia o resultado', text: 'A hora técnica mostra quanto sua operação precisa gerar para se sustentar.' },
  ];

  return `
    <section class="card company-onboarding-card">
      <div class="card__body">
        <div class="onboarding-explain-card">
          <div class="onboarding-explain-card__icon"><i class="fas fa-compass"></i></div>
          <div>
            <p class="metric-card__eyebrow">Guia da configuração</p>
            <h3 class="section-title" style="font-size:1.35rem;margin-bottom:.35rem;">Configure bem para precificar melhor</h3>
            <p style="margin:0;font-size:.9rem;line-height:1.7;color:rgba(51,51,51,.72);">
              Esta etapa define a base do sistema: jornada, custos, equipe, equipamentos, PDF, WhatsApp e status. Quanto melhor esses blocos forem preenchidos, mais fiel será o preço, o orçamento e o dashboard financeiro.
            </p>
          </div>
        </div>

        <div class="grid grid-3 company-guide-steps">
          ${steps.map((step) => `
            <div class="card card--dashed company-step-card" style="box-shadow:none;background:#fff;">
              <div class="card__body" style="padding:1rem;">
                <span class="company-step-card__number">${step.number}</span>
                <p class="list-item__title" style="margin-bottom:.35rem;">${step.title}</p>
                <p style="margin:0;font-size:.78rem;line-height:1.6;color:rgba(51,51,51,.62);">${step.text}</p>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
  `;
}

function renderModeExplanation() {
  const pricingMode = Store.getState().config.pricingMode === 'pro' ? 'pro' : 'basic';

  return `
    <div class="info-box company-mode-teacher" style="margin-top:1rem;">
      <strong>${pricingMode === 'pro' ? 'Modo profissional ativo' : 'Modo básico ativo'}</strong>
      <span>
        ${pricingMode === 'pro'
          ? 'Neste modo, equipe/pró-labore e depreciação entram na leitura da hora técnica. É indicado quando você quer saber se o negócio se paga de verdade.'
          : 'Neste modo, a configuração fica mais leve para quem está começando. Você pode cadastrar equipe e equipamentos, mas o cálculo fica menos exigente.'}
      </span>
    </div>
  `;
}


function renderPricingModeCards() {
  const { config } = Store.getState();
  const pricingMode = config.pricingMode === 'pro' ? 'pro' : 'basic';
  const options = [
    { key: 'basic', label: 'Modo básico', title: 'Simples para começar', text: 'Calcula insumos, perdas, tinta, estrutura fixa e margem. Pró-labore/equipe e depreciação ficam cadastrados, mas não entram como custo obrigatório.' },
    { key: 'pro', label: 'Modo profissional', title: 'Negócio separado da pessoa', text: 'Inclui pró-labore/equipe e depreciação dentro da hora técnica. Ideal para saber se o negócio realmente se paga.' },
  ];
  return `
    <div class="grid grid-2">
      ${options.map((option) => `
        <button type="button" class="card" data-pricing-mode="${option.key}" style="text-align:left;cursor:pointer;border:${pricingMode === option.key ? '2px solid var(--brand-primary)' : '1px solid var(--border-soft)'};background:${pricingMode === option.key ? 'rgba(205,104,57,0.06)' : 'var(--white)'};">
          <div class="card__body"><p class="metric-card__eyebrow">${option.label}</p><p class="table__title">${option.title}</p><p style="margin:.55rem 0 0;font-size:.82rem;line-height:1.6;color:rgba(51,51,51,.68);">${option.text}</p></div>
        </button>`).join('')}
    </div>`;
}

function renderPricingModeSection() {
  return `
    <div class="card">
      <div class="card__body">
        <h3 class="section-title">Modo de precificação</h3>
        <p class="section-subtitle">Escolha o nível de controle do cálculo. O modo escolhido não muda seus cadastros, apenas a forma como a hora técnica é interpretada.</p>
        ${renderPricingModeCards()}
        ${renderModeExplanation()}
      </div>
    </div>
  `;
}

function renderCompanyItemActions({ scope, id, deleteAttr }) {
  return `
    <div class="item-actions">
      <button class="btn-ghost item-action-btn" type="button" data-edit-${deleteAttr}="${id}" title="Editar">
        <i class="fas fa-edit"></i>
        <span>Editar</span>
      </button>
      <button class="btn-ghost item-action-btn" type="button" data-duplicate-${deleteAttr}="${id}" title="Duplicar">
        <i class="fas fa-copy"></i>
        <span>Duplicar</span>
      </button>
      <button class="btn-ghost item-action-btn item-action-btn--danger" type="button" data-del-${deleteAttr}="${id}" title="Excluir">
        <i class="fas fa-trash"></i>
      </button>
    </div>
  `;
}

function renderCostsList() {
  const state = Store.getState();

  return `
    <div class="list-stack">
      ${state.fixedCosts.map((item) => `
        <div class="list-item">
          <div>
            <p class="list-item__title">${item.nome}</p>
            <p class="list-item__meta">Custo fixo mensal</p>
          </div>
          <div class="company-list-side">
            <strong>${formatCurrency(item.valor)}</strong>
            ${renderCompanyItemActions({ scope: 'fixedCosts', id: item.id, deleteAttr: 'cost' })}
          </div>
        </div>
      `).join('')}

      ${state.fixedCosts.length === 0 ? `
        <div class="empty-state" style="padding:1rem;">
          Nenhum custo fixo cadastrado ainda.
        </div>
      ` : ''}
    </div>
  `;
}

function getEquipmentMonthlyDep(item) {
  const valor = toNumber(item.valor);
  const vidaUtilMeses = Math.max(toNumber(item.vidaUtilMeses), 1);
  return valor / vidaUtilMeses;
}

function renderEquipmentList() {
  const state = Store.getState();

  return `
    <div class="list-stack">
      ${state.equipment.map((item) => `
        <div class="list-item" style="align-items:flex-start;">
          <div style="flex:1;">
            <p class="list-item__title">${item.nome}</p>
            <p class="list-item__meta">
              ${item.categoria || 'Equipamento'}
              • ${toNumber(item.vidaUtilMeses)} meses
            </p>
            ${item.observacoes ? `
              <p style="margin:.5rem 0 0;font-size:.78rem;line-height:1.5;color:rgba(51,51,51,.72);">
                ${item.observacoes}
              </p>
            ` : ''}
          </div>

          <div class="company-list-side">
            <strong>${formatCurrency(item.valor)}</strong>
            <span style="font-size:.75rem;color:var(--brand-green);font-weight:700;">
              ${formatCurrency(getEquipmentMonthlyDep(item))}/mês
            </span>
            ${renderCompanyItemActions({ scope: 'equipment', id: item.id, deleteAttr: 'equipment' })}
          </div>
        </div>
      `).join('')}

      ${state.equipment.length === 0 ? `
        <div class="empty-state" style="padding:1rem;">
          Nenhum equipamento cadastrado ainda.
        </div>
      ` : ''}
    </div>
  `;
}

function getTeamMonthlyEquivalent(item) {
  return toNumber(item.valor);
}

function renderTeamList() {
  const state = Store.getState();

  return `
    <div class="list-stack">
      ${state.team.map((item) => `
        <div class="list-item" style="align-items:flex-start;">
          <div style="flex:1;">
            <p class="list-item__title">${item.nome}</p>
            <p class="list-item__meta">
              ${item.tipo || 'mensal'}
              ${item.periodicidade ? `• ${item.periodicidade}` : ''}
            </p>
            ${item.observacoes ? `
              <p style="margin:.5rem 0 0;font-size:.78rem;line-height:1.5;color:rgba(51,51,51,.72);">
                ${item.observacoes}
              </p>
            ` : ''}
          </div>

          <div class="company-list-side">
            <strong>${formatCurrency(getTeamMonthlyEquivalent(item))}</strong>
            <span style="font-size:.75rem;color:rgba(51,51,51,.58);font-weight:700;">
              impacto mensal
            </span>
            ${renderCompanyItemActions({ scope: 'team', id: item.id, deleteAttr: 'team' })}
          </div>
        </div>
      `).join('')}

      ${state.team.length === 0 ? `
        <div class="empty-state" style="padding:1rem;">
          Nenhum membro de equipe cadastrado ainda.
        </div>
      ` : ''}
    </div>
  `;
}

function renderSummaryPanel() {
  const state = Store.getState();
  const hourly = calculateHourlyRate({
    fixedCosts: state.fixedCosts,
    equipment: state.equipment,
    team: state.team,
    config: state.config,
  });

  const fixedCount = Array.isArray(state.fixedCosts) ? state.fixedCosts.length : 0;
  const equipmentCount = Array.isArray(state.equipment) ? state.equipment.length : 0;
  const teamCount = Array.isArray(state.team) ? state.team.length : 0;
  const modeLabel = hourly.pricingMode === 'pro' ? 'Profissional' : 'Básico';
  const hasStructure = fixedCount || equipmentCount || teamCount;

  return `
    <div class="result-panel">
      <div class="result-box">
        <div class="result-box__content">
          <p class="metric-card__eyebrow" style="color:rgba(255,255,255,.45);">Resultado base</p>
          <h3 class="section-title" style="color:white;font-size:1.8rem;margin-bottom:.35rem;">Sua hora técnica explicada</h3>
          <p style="margin:0 0 1.25rem;color:rgba(255,255,255,.68);font-size:.84rem;line-height:1.65;">
            Este painel mostra quanto custa manter sua operação por hora produtiva. Ele serve como referência para a precificação.
          </p>

          <div class="result-line"><span class="result-line__label">Modo ativo</span><span class="result-line__value">${modeLabel}</span></div>

          <div class="result-line">
            <span class="result-line__label">Horas mensais</span>
            <span class="result-line__value">${hourly.totalHours}h</span>
          </div>

          <div class="result-line">
            <span class="result-line__label">Custos fixos</span>
            <span class="result-line__value">${formatCurrency(hourly.totalFixed)}</span>
          </div>

          <div class="result-line">
            <span class="result-line__label">Equipe / pró-labore</span>
            <span class="result-line__value">${formatCurrency(hourly.totalTeam)}</span>
          </div>

          <div class="result-line">
            <span class="result-line__label">Depreciação</span>
            <span class="result-line__value">${formatCurrency(hourly.totalDepreciation)}</span>
          </div>

          <div class="result-divider"></div>

          <div class="result-highlight">
            <p class="result-highlight__label">Valor real da hora</p>
            <p class="result-highlight__value">${formatCurrency(hourly.rate)}</p>
          </div>

          <div class="company-result-explainer">
            <div>
              <strong>${fixedCount}</strong>
              <span>custo(s) fixo(s)</span>
            </div>
            <div>
              <strong>${equipmentCount}</strong>
              <span>equipamento(s)</span>
            </div>
            <div>
              <strong>${teamCount}</strong>
              <span>equipe/pró-labore</span>
            </div>
          </div>

          <div class="info-box" style="background:rgba(255,255,255,.08);border-left-color:var(--brand-green);color:rgba(255,255,255,.8);">
            ${hasStructure
              ? 'Quanto mais completa for essa configuração, mais fiel fica o preço final. Revise sempre que sua rotina ou seus custos mudarem.'
              : 'Comece cadastrando pelo menos um custo fixo. Isso já torna a precificação mais próxima da realidade do seu ateliê.'}
          </div>
        </div>
      </div>
    </div>
  `;
}



function escapeConfigText(value = '') {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeCompanyStatusList(statuses = []) {
  const source = Array.isArray(statuses) && statuses.length ? statuses : DEFAULT_CONFIG_STATUSES;
  const seen = new Set();
  return source.map((status, index) => {
    const base = status && typeof status === 'object' ? status : { label: String(status || '') };
    const label = String(base.label || base.title || base.value || `Status ${index + 1}`).trim();
    const value = slugStatusConfigValue(base.value || label || `status_${index + 1}`);
    const group = base.analyticsGroup || base.group || 'open';
    const uniqueValue = seen.has(value) ? `${value}_${index + 1}` : value;
    seen.add(uniqueValue);
    return {
      ...base,
      value: uniqueValue,
      label: label || uniqueValue,
      title: base.title || label || uniqueValue,
      text: base.text || '',
      button: base.button || 'Enviar mensagem',
      message: base.message || '',
      analyticsGroup: group,
    };
  });
}

const DEFAULT_CONFIG_STATUSES = [
  { value: 'created', label: 'Criado', text: 'Pedido recebido', button: 'Avisar recebimento', analyticsGroup: 'open', paymentPercent: 0, countsAsRevenue: false, countsAsReceived: false, internalAlert: false, message: '{{saudacao}} Recebemos sua solicitação/orçamento *{{titulo}}*. Vamos organizar as informações e retornamos com os próximos passos. Total previsto: {{total}}.' },
  { value: 'sent', label: 'Enviado', text: 'Proposta enviada ao cliente', button: 'Confirmar envio', analyticsGroup: 'sent', paymentPercent: 0, countsAsRevenue: false, countsAsReceived: false, internalAlert: false, message: '{{saudacao}} Seu orçamento *{{titulo}}* foi enviado para análise. Confira os itens, prazo e valor total: {{total}}. Se quiser ajustar algum detalhe, é só nos chamar.' },
  { value: 'approved', label: 'Autorizado', text: 'Cliente aprovou, mas ainda não pagou.', button: 'Orientar pagamento', analyticsGroup: 'approved', paymentPercent: 0, countsAsRevenue: false, countsAsReceived: false, internalAlert: true, alertLevel: 'attention', message: '{{saudacao}} Orçamento *{{titulo}}* autorizado com sucesso. Para iniciarmos a produção com segurança, você pode enviar 50% de sinal ou realizar o pagamento integral. Assim que identificarmos o pagamento, confirmamos o início da produção. Total do pedido: {{total}}.' },
  { value: 'not_approved', label: 'Não autorizado', text: 'Cliente não aprovou a proposta.', button: 'Registrar não autorização', analyticsGroup: 'lost', paymentPercent: 0, countsAsRevenue: false, countsAsReceived: false, internalAlert: false, message: '{{saudacao}} Tudo bem, registramos que o orçamento *{{titulo}}* não seguirá neste momento. Se quiser ajustar tema, quantidade, prazo ou valor depois, será um prazer preparar uma nova proposta. Conheça também outros trabalhos em {{linkCatalogo}}.' },
  { value: 'cancelled', label: 'Cancelado', text: 'Pedido cancelado.', button: 'Confirmar cancelamento', analyticsGroup: 'lost', paymentPercent: 0, countsAsRevenue: false, countsAsReceived: false, internalAlert: false, message: '{{saudacao}} Confirmamos o cancelamento do pedido/orçamento *{{titulo}}*. Caso queira retomar futuramente ou solicitar uma nova versão, estamos à disposição. Você também pode ver outras opções em {{linkCatalogo}}.' },
  { value: 'paid_50', label: 'Pago 50%', text: 'Entrada recebida. Falta pagamento integral.', button: 'Confirmar sinal', analyticsGroup: 'partial_paid', paymentPercent: 50, countsAsRevenue: true, countsAsReceived: true, internalAlert: true, alertLevel: 'partial', message: '{{saudacao}} Confirmamos o recebimento de 50% do pedido *{{titulo}}*. Com esse sinal, seguimos para iniciar a produção conforme combinado. Observação importante: em caso de desistência após o início da produção, parte ou todo o valor do sinal poderá ser usado para cobrir insumos, personalização e custos iniciais já realizados. Total do pedido: {{total}}.' },
  { value: 'paid_100', label: 'Pago 100%', text: 'Pagamento integral recebido.', button: 'Confirmar pagamento total', analyticsGroup: 'paid', paymentPercent: 100, countsAsRevenue: true, countsAsReceived: true, countsAsCompleted: false, countsAsLost: false, countsAsOpen: false, internalAlert: false, message: '{{saudacao}} Confirmamos o pagamento integral do pedido *{{titulo}}*. Obrigado pela confiança! A produção seguirá conforme combinado e avisaremos assim que houver atualização. Total confirmado: {{total}}.' },
  { value: 'produced_unpaid', label: 'Produzido Não Pago', text: 'Pedido pronto, mas ainda aguardando pagamento integral.', button: 'Avisar pendência de pagamento', analyticsGroup: 'produced_unpaid', paymentPercent: 0, countsAsRevenue: false, countsAsReceived: false, countsAsCompleted: false, countsAsLost: false, countsAsOpen: false, internalAlert: true, alertLevel: 'strong', message: '{{saudacao}} Seu pedido *{{titulo}}* já está pronto. Para liberar retirada, entrega ou envio, ainda precisamos confirmar o pagamento restante/integral. Assim que o pagamento for identificado, combinamos a melhor forma de resgate. Total do pedido: {{total}}.' },
  { value: 'produced_paid', label: 'Produzido Pago', text: 'Pedido pronto e pago, faltando retirada/entrega.', button: 'Avisar pedido pronto', analyticsGroup: 'produced_paid', paymentPercent: 100, countsAsRevenue: true, countsAsReceived: true, countsAsCompleted: false, countsAsLost: false, countsAsOpen: false, internalAlert: false, message: '{{saudacao}} Seu pedido *{{titulo}}* está pronto e com pagamento confirmado. Agora só falta alinharmos a melhor forma de retirada, entrega ou envio. Fale conosco para combinarmos os detalhes.' },
  { value: 'completed', label: 'Concluído', text: 'Pedido finalizado ou entregue.', button: 'Agradecer cliente', analyticsGroup: 'completed', paymentPercent: 100, countsAsRevenue: true, countsAsReceived: true, countsAsCompleted: true, countsAsLost: false, countsAsOpen: false, internalAlert: false, message: '{{saudacao}} Pedido *{{titulo}}* concluído com sucesso. Muito obrigado pela confiança no nosso trabalho! Será um prazer atender você novamente. Conheça outros trabalhos e novidades em {{linkCatalogo}}.' },
];

function slugStatusConfigValue(value = '') {
  const clean = String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || `status_${Date.now()}`;
}

function renderStatusAnalyticsOptionsConfig(current = 'open') {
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

function renderStatusVariablesHelpConfig() {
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
    <details class="status-config-help status-config-help--compact">
      <summary class="status-config-help__summary">
        <span><i class="fas fa-wand-magic-sparkles"></i> Variáveis automáticas</span>
        <small>Toque para abrir a lista de atalhos.</small>
      </summary>
      <div class="status-variable-grid">
        ${variables.map(([token, label]) => `
          <button type="button" class="status-variable-chip" data-company-insert-status-variable="${token}">
            <strong>${token}</strong><span>${label}</span>
          </button>
        `).join('')}
      </div>
    </details>`;
}

function renderCompanyStatusConfigRow(status = {}, index = 0) {
  const safeStatus = normalizeCompanyStatusList([status])[0] || normalizeCompanyStatusList([DEFAULT_CONFIG_STATUSES[index] || {}])[0];
  const value = safeStatus.value || slugStatusConfigValue(safeStatus.label || `status_${index + 1}`);
  const label = safeStatus.label || safeStatus.title || value;
  const group = safeStatus.analyticsGroup || safeStatus.group || 'open';
  const groupLabelMap = {
    open: 'Aberto',
    sent: 'Enviado',
    approved: 'Autorizado',
    partial_paid: 'Pago 50%',
    paid: 'Pago 100%',
    produced_unpaid: 'Produzido não pago',
    produced_paid: 'Produzido pago',
    completed: 'Concluído',
    lost: 'Perdido',
  };
  return `
    <details class="status-config-row status-config-row--accordion status-config-row--visible" data-company-status-row ${index === 0 ? 'open' : ''}>
      <summary class="status-config-row__summary">
        <span class="status-config-row__badge">${index + 1}</span>
        <span class="status-config-row__summary-main">
          <strong>${escapeConfigText(label)}</strong>
          <small>${escapeConfigText(value)} • ${escapeConfigText(groupLabelMap[group] || group || 'Aberto')}</small>
        </span>
        <span class="status-config-row__summary-actions">
          <span class="status-config-row__pill">${escapeConfigText(groupLabelMap[group] || group || 'Aberto')}</span>
          <i class="fas fa-chevron-down status-config-row__chevron"></i>
        </span>
      </summary>
      <div class="status-config-row__body">
        <div class="status-config-row__top">
          <div class="field-group">
            <label class="field-label">Nome do status</label>
            <input class="input-field" data-company-status-label value="${escapeConfigText(label)}" placeholder="Ex: Em produção">
            <input type="hidden" data-company-status-value value="${escapeConfigText(value)}">
            <p class="calc-helper-text">O código interno é gerado automaticamente pelo sistema para evitar erro de configuração.</p>
          </div>
        </div>
        <div class="status-config-row__top">
          <div class="field-group">
            <label class="field-label">Grupo analítico</label>
            <select class="select-field" data-company-status-group>${renderStatusAnalyticsOptionsConfig(group)}</select>
          </div>
          <div class="field-group">
            <label class="field-label">Texto do botão</label>
            <input class="input-field" data-company-status-button value="${escapeConfigText(safeStatus.button || 'Enviar mensagem')}" placeholder="Ex: Avisar cliente">
          </div>
        </div>
        <div class="status-finance-grid">
          <label class="status-toggle-card"><input type="checkbox" data-company-status-dashboard ${safeStatus.countsAsRevenue ? 'checked' : ''}> <span>Conta no dashboard financeiro</span></label>
          <div class="field-group">
            <label class="field-label">Percentual financeiro</label>
            <input class="input-field" type="number" min="0" max="100" data-company-status-payment-percent value="${Number.isFinite(Number(safeStatus.paymentPercent)) ? Number(safeStatus.paymentPercent) : (safeStatus.value === 'paid_50' || group === 'partial_paid' ? 50 : (safeStatus.countsAsRevenue ? 100 : 0))}" placeholder="0, 50 ou 100">
          </div>
          <label class="status-toggle-card"><input type="checkbox" data-company-status-alert ${safeStatus.internalAlert ? 'checked' : ''}> <span>Gerar alerta interno</span></label>
        </div>
        <div class="field-group">
          <label class="field-label">Resumo exibido no painel</label>
          <input class="input-field" data-company-status-text value="${escapeConfigText(safeStatus.text || '')}" placeholder="Ex: Pedido autorizado e aguardando pagamento">
        </div>
        <div class="field-group">
          <label class="field-label">Mensagem padrão WhatsApp</label>
          <textarea class="textarea-field" data-company-status-message rows="4" placeholder="{{saudacao}} Seu pedido mudou para *{{status}}*. Total: {{total}}.">${escapeConfigText(safeStatus.message || '')}</textarea>
        </div>
        <div class="status-config-row__tools">
          <button class="btn-secondary btn-compact-danger" type="button" data-company-remove-status-row>
            <i class="fas fa-trash"></i><span>Remover este status</span>
          </button>
        </div>
      </div>
    </details>`;
}


function renderStatusMessagesSection() {
  const statuses = normalizeCompanyStatusList(getQuoteStatusOptions());
  return `
    <details class="card config-accordion-card" open>
      <summary class="config-accordion-summary">
        <span><i class="fas fa-gears"></i> Status & mensagens</span>
        <small>Fluxo comercial global usado em Precificação, Orçamentos, filtros, dashboards e WhatsApp.</small>
      </summary>
      <div class="card__body status-config-panel status-config-panel--company">
        <div class="status-config-headline">
          <div>
            <p class="metric-card__eyebrow">Status globais</p>
            <h4>Controle os botões, a análise e a mensagem padrão</h4>
          </div>
          <button class="btn-secondary" type="button" data-company-add-status-row>
            <i class="fas fa-plus"></i><span>Novo status</span>
          </button>
        </div>
        ${renderStatusVariablesHelpConfig()}
        <div class="status-config-list" data-company-status-list>
          ${normalizeCompanyStatusList(statuses).map((status, index) => renderCompanyStatusConfigRow(status, index)).join('')}
        </div>
        <div class="status-config-footer">
          <button class="btn-secondary" type="button" data-company-reset-status-config>
            <i class="fas fa-rotate-left"></i><span>Restaurar padrão</span>
          </button>
          <button class="btn-main" type="button" data-company-save-status-config>
            <i class="fas fa-save"></i><span>Salvar status globais</span>
          </button>
        </div>
      </div>
    </details>`;
}

function collectCompanyStatusConfig(container) {
  const rows = [...container.querySelectorAll('[data-company-status-row]')];
  const statuses = rows.map((row) => {
    const label = row.querySelector('[data-company-status-label]')?.value?.trim() || '';
    const value = slugStatusConfigValue(label);
    return {
      value,
      label: label || value,
      title: label || value,
      text: row.querySelector('[data-company-status-text]')?.value?.trim() || '',
      button: row.querySelector('[data-company-status-button]')?.value?.trim() || 'Enviar mensagem',
      message: row.querySelector('[data-company-status-message]')?.value || '',
      analyticsGroup: row.querySelector('[data-company-status-group]')?.value || 'open',
      paymentPercent: Math.max(0, Math.min(100, toNumber(row.querySelector('[data-company-status-payment-percent]')?.value))),
      internalAlert: Boolean(row.querySelector('[data-company-status-alert]')?.checked),
      alertLevel: (row.querySelector('[data-company-status-group]')?.value || 'open') === 'produced_unpaid' ? 'strong' : ((row.querySelector('[data-company-status-group]')?.value || 'open') === 'partial_paid' ? 'partial' : ((row.querySelector('[data-company-status-alert]')?.checked) ? 'attention' : 'none')),
      countsAsRevenue: Math.max(0, Math.min(100, toNumber(row.querySelector('[data-company-status-payment-percent]')?.value))) > 0,
      countsAsReceived: Math.max(0, Math.min(100, toNumber(row.querySelector('[data-company-status-payment-percent]')?.value))) > 0,
      countsAsCompleted: (row.querySelector('[data-company-status-group]')?.value || 'open') === 'completed',
      countsAsLost: (row.querySelector('[data-company-status-group]')?.value || 'open') === 'lost',
      countsAsOpen: ['open', 'sent'].includes(row.querySelector('[data-company-status-group]')?.value || 'open'),
    };
  }).filter((status) => status.value && status.label);
  return statuses.length ? statuses : DEFAULT_CONFIG_STATUSES;
}

async function saveCompanyStatusConfig(container, rerender) {
  const statuses = collectCompanyStatusConfig(container);
  const settings = { statuses, templates: {} };
  setQuoteStatusSettings(settings);
  await saveGlobalGestaoQuoteSettings(settings);
  showToast('Status e mensagens atualizados globalmente!');
  rerender();
}


function applyCompanyAccordionLayout(container) {
  const root = container.querySelector('[data-config-hub-root]');
  if (!root || root.dataset.accordionReady === 'true') return;

  const makeDetails = (meta) => {
    const details = document.createElement('details');
    details.className = 'config-accordion-card config-accordion-card--auto';
    if (meta.open) details.open = true;
    details.innerHTML = `
      <summary class="config-accordion-summary">
        <span><i class="fas ${meta.icon}"></i> ${meta.title}</span>
        <small>${meta.subtitle}</small>
      </summary>
      <div class="config-accordion-content"></div>
    `;
    return details;
  };

  const wrapOne = (child, meta) => {
    if (!child || child.dataset?.configAccordionWrapped === 'true') return;
    if (child.classList?.contains('config-accordion-card')) return;
    const details = makeDetails(meta);
    child.dataset.configAccordionWrapped = 'true';
    child.parentNode.insertBefore(details, child);
    details.querySelector('.config-accordion-content').appendChild(child);
  };

  const wrapMany = (children, meta) => {
    const valid = children.filter(Boolean).filter((child) => child.dataset?.configAccordionWrapped !== 'true');
    if (!valid.length) return;
    const details = makeDetails(meta);
    valid[0].parentNode.insertBefore(details, valid[0]);
    const content = details.querySelector('.config-accordion-content');
    valid.forEach((child) => {
      child.dataset.configAccordionWrapped = 'true';
      content.appendChild(child);
    });
  };

  const children = Array.from(root.children);

  // Ordem real do renderForms:
  // 0 guia, 1 passo a passo, 2 identidade, 3 modo, 4 status, 5 jornada, 6 custos/equipamentos, 7 equipe/lucro.
  // A versão anterior usava índice cego e por isso o título de uma sanfona abria conteúdo de outra.
  wrapMany([children[0], children[1]], {
    icon: 'fa-map',
    title: 'Guia da configuração e passo a passo',
    subtitle: 'Fluxo recomendado para preparar o negócio sem confusão.',
    open: true,
  });

  wrapOne(children[2], {
    icon: 'fa-palette',
    title: 'Identidade e PDF',
    subtitle: 'Nome, subtítulo, cor e mensagem final.',
    open: false,
  });

  wrapOne(children[3], {
    icon: 'fa-sliders',
    title: 'Modo de precificação',
    subtitle: 'Básico ou profissional.',
    open: false,
  });

  // Status & mensagens já nasce como sanfona própria para manter a gestão global intacta.
  if (children[4]?.classList?.contains('config-accordion-card')) {
    children[4].open = false;
  }

  wrapOne(children[5], {
    icon: 'fa-calendar-days',
    title: 'Perfil de jornada',
    subtitle: 'Rotina de trabalho e horas focadas.',
    open: false,
  });

  wrapOne(children[6], {
    icon: 'fa-coins',
    title: 'Custos e equipamentos',
    subtitle: 'Custos fixos, estrutura e depreciação.',
    open: false,
  });

  wrapOne(children[7], {
    icon: 'fa-user-group',
    title: 'Equipe e lucro',
    subtitle: 'Pró-labore, mão de obra e margem desejada.',
    open: false,
  });

  Array.from(root.children).forEach((child) => {
    if (child.dataset?.configAccordionWrapped === 'true') return;
    if (child.classList?.contains('config-accordion-card')) return;
    wrapOne(child, {
      icon: 'fa-gear',
      title: 'Configuração',
      subtitle: 'Ajustes complementares do sistema.',
      open: false,
    });
  });

  root.dataset.accordionReady = 'true';
}

function renderForms() {
  const state = Store.getState();
  const editingCost = getCompanyEditingItem('fixedCosts');
  const editingEquipment = getCompanyEditingItem('equipment');
  const editingTeam = getCompanyEditingItem('team');
  const teamBaseValues = getTeamBaseValues(editingTeam);
  const profileHelp = getHelp('company', 'profile');
  const hoursHelp = getHelp('company', 'hoursPerDay');
  const fixedHelp = getHelp('company', 'fixedCosts');
  const teamHelp = getHelp('company', 'team');
  const profitHelp = getHelp('company', 'profitTarget');

  return `
    <div class="grid config-hub-root" data-config-hub-root="true" style="gap:1rem;">
      ${renderCompanyGuideHeader()}
      ${renderCompanySetupSteps()}
      ${renderCompanyIdentitySection()}
      ${renderPricingModeSection()}
      ${renderStatusMessagesSection()}

      <div class="card">
        <div class="card__body">
          <h3 class="section-title">Perfil de jornada</h3>
          <p class="section-subtitle">
            ${createInlineHelp({
              label: 'Escolha um perfil próximo da sua rotina',
              help: profileHelp,
            })}
          </p>

          ${renderProfiles()}

          <div class="field-group" style="margin-top:1.5rem;">
            ${renderWorkingDays()}

            <div>
              <label class="field-label">
                ${createInlineHelp({
                  label: 'Horas focadas por dia',
                  help: hoursHelp,
                })}
              </label>
              <input
                id="company-hours"
                class="input-field"
                type="number"
                min="1"
                max="16"
                value="${state.config.hoursPerDay}"
              />
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card__body">
            <h3 class="section-title" style="font-size:1.4rem;">Custos fixos</h3>
            <p class="section-subtitle">
              ${createInlineHelp({
                label: 'Despesas mensais da operação',
                help: fixedHelp,
              })}
            </p>

            <form id="fixed-cost-form" class="field-group" style="margin-bottom:1.5rem;">
              <div>
                <label class="field-label">Descrição</label>
                <input id="fixed-cost-name" class="input-field" type="text" placeholder="Ex: Energia / Internet" value="${editingCost?.nome || ''}" />
              </div>
              <div>
                <label class="field-label">Valor mensal</label>
                <input id="fixed-cost-value" class="input-field" type="number" step="0.01" placeholder="0.00" value="${editingCost?.valor ?? ''}" />
              </div>
              <button class="btn-main" type="submit">${editingCost ? 'Salvar custo' : 'Adicionar custo'}</button>
              ${editingCost ? `<button class="btn-ghost" id="fixed-cost-cancel-btn" type="button">Cancelar edição</button>` : ''}
            </form>

            ${renderCostsList()}
          </div>
        </div>

        <div class="card">
          <div class="card__body">
            <h3 class="section-title" style="font-size:1.4rem;">Equipamentos e depreciação</h3>
            <p class="section-subtitle">
              Cadastre impressora, computador, mesa, plastificadora e outros itens já adquiridos para diluir o custo ao longo do tempo.
            </p>

            <form id="equipment-form" class="field-group" style="margin-bottom:1.5rem;">
              <div>
                <label class="field-label">Nome do item</label>
                <input id="equipment-name" class="input-field" type="text" placeholder="Ex: Impressora Epson" value="${editingEquipment?.nome || ''}" />
              </div>

              <div class="field-row field-row--3">
                <div>
                  <label class="field-label">Valor do item</label>
                  <input id="equipment-value" class="input-field" type="number" step="0.01" placeholder="0.00" value="${editingEquipment?.valor ?? ''}" />
                </div>

                <div>
                  <label class="field-label">Vida útil (meses)</label>
                  <select id="equipment-life" class="select-field">
                    ${[12, 24, 36, 48].map((months) => `
                      <option value="${months}" ${toNumber(editingEquipment?.vidaUtilMeses || 24) === months ? 'selected' : ''}>${months} meses</option>
                    `).join('')}
                  </select>
                </div>

                <div>
                  <label class="field-label">Categoria</label>
                  <input id="equipment-category" class="input-field" type="text" placeholder="Ex: Impressão" value="${editingEquipment?.categoria || ''}" />
                </div>
              </div>

              <div>
                <label class="field-label">Observações</label>
                <textarea id="equipment-notes" class="textarea-field" placeholder="Ex: já pago, usado diariamente, manutenção recorrente">${editingEquipment?.observacoes || ''}</textarea>
              </div>

              <div class="info-box">
                O sistema divide o valor do item pela vida útil em meses para calcular quanto ele representa por mês dentro da sua operação.
              </div>

              <button class="btn-main" type="submit">${editingEquipment ? 'Salvar equipamento' : 'Adicionar equipamento'}</button>
              ${editingEquipment ? `<button class="btn-ghost" id="equipment-cancel-btn" type="button">Cancelar edição</button>` : ''}
            </form>

            ${renderEquipmentList()}
          </div>
        </div>
      </div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card__body">
            <h3 class="section-title" style="font-size:1.4rem;">Equipe e pró-labore</h3>
            <p class="section-subtitle">
              ${createInlineHelp({
                label: 'Quem precisa ser pago nessa operação',
                help: teamHelp,
              })}
            </p>

            <form id="team-form" class="field-group" style="margin-bottom:1.5rem;">
              <div>
                <label class="field-label">Nome</label>
                <input id="team-name" class="input-field" type="text" placeholder="Ex: Pró-labore / ajudante / terceirizado" value="${editingTeam?.nome || ''}" />
              </div>

              <div class="field-row field-row--3">
                <div>
                  <label class="field-label">Tipo de pagamento</label>
                  <select id="team-type" class="select-field">
                    ${[
                      { value: 'mensal', label: 'Mensal' },
                      { value: 'diaria', label: 'Diária' },
                      { value: 'por_servico', label: 'Por serviço' },
                    ].map((option) => `
                      <option value="${option.value}" ${(editingTeam?.tipo || 'mensal') === option.value ? 'selected' : ''}>${option.label}</option>
                    `).join('')}
                  </select>
                </div>

                <div>
                  <label class="field-label">Valor base</label>
                  <input id="team-base-value" class="input-field" type="number" step="0.01" placeholder="0.00" value="${teamBaseValues.valorBase}" />
                </div>

                <div>
                  <label class="field-label">Qtd estimada/mês</label>
                  <input id="team-frequency" class="input-field" type="number" step="1" placeholder="Ex: 8" value="${teamBaseValues.qtdMes}" />
                </div>
              </div>

              <div>
                <label class="field-label">Observações</label>
                <textarea id="team-notes" class="textarea-field" placeholder="Ex: apoio eventual para montagem, diarista 2x por semana, freelance por pedido">${editingTeam?.observacoes || ''}</textarea>
              </div>

              <div class="info-box">
                Para manter a precificação justa, o sistema transforma esse pagamento em impacto mensal estimado.  
                Exemplo: diária de R$ 100 usada 8 vezes no mês = R$ 800/mês.  
                Serviço de R$ 30 repetido 20 vezes no mês = R$ 600/mês.
              </div>

              <button class="btn-main" type="submit">${editingTeam ? 'Salvar equipe' : 'Adicionar equipe'}</button>
              ${editingTeam ? `<button class="btn-ghost" id="team-cancel-btn" type="button">Cancelar edição</button>` : ''}
            </form>

            ${renderTeamList()}
          </div>
        </div>

        <div class="grid" style="gap:1rem;">
          ${createInfoCard({
            eyebrow: 'ENTENDA',
            title: 'Sua hora muda conforme sua rotina',
            text: 'Se você trabalha poucas horas por semana, sua hora fica mais cara porque precisa sustentar a mesma estrutura em menos tempo disponível.',
            variant: 'highlight',
          })}

          ${createInfoCard({
            eyebrow: 'DEPRECIAÇÃO',
            title: 'Equipamento também entra no custo',
            text: 'Mesmo já pago, um equipamento se desgasta, pode exigir manutenção e um dia precisará ser substituído. Por isso ele precisa entrar na conta.',
            variant: 'default',
          })}

          <div class="card">
            <div class="card__body">
              <h3 class="section-title" style="font-size:1.4rem;">Meta de lucro</h3>
              <p class="section-subtitle">
                ${createInlineHelp({
                  label: 'Margem desejada para crescer',
                  help: profitHelp,
                })}
              </p>

              <div class="field-group">
                <div>
                  <label class="field-label">Margem de lucro (%)</label>
                  <input
                    id="profit-target"
                    class="input-field"
                    type="number"
                    min="0"
                    step="1"
                    value="${state.config.profitTarget}"
                  />
                </div>

                <div class="info-box">
                  Lucro não é sobra aleatória. Ele entra depois do custo total para permitir crescimento, reinvestimento e saúde financeira.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

async function applyProfile(profileKey, rerender, saveState, container = null) {
  const profile = APP_CONFIG.businessProfiles[profileKey];
  if (!profile) return;

  Store.updateConfig({
    profile: profile.key,
    workingDays: [...profile.workingDays],
    hoursPerDay: profile.hoursPerDay,
  });

  if (container) {
    container.querySelectorAll('[data-profile]').forEach((card) => {
      const active = card.getAttribute('data-profile') === profile.key;
      card.style.border = active ? '2px solid var(--brand-primary)' : '1px solid var(--border-soft)';
      card.style.background = active ? 'rgba(205,104,57,0.05)' : 'var(--white)';
    });

    container.querySelectorAll('[data-day]').forEach((button) => {
      const index = Number(button.getAttribute('data-day'));
      button.classList.toggle('active', profile.workingDays.includes(index));
    });

    const hoursInput = container.querySelector('#company-hours');
    if (hoursInput) hoursInput.value = profile.hoursPerDay;
  }

  await saveState?.(true);
  showToast('Perfil de jornada atualizado. Continue configurando esta etapa.');
}


function closeCompanyEditModal() {
  document.querySelector('.company-edit-modal')?.remove();
}

function getCompanyListItem(scope, id) {
  const state = Store.getState();
  const list = Array.isArray(state[scope]) ? state[scope] : [];
  return list.find((item) => String(item.id) === String(id)) || null;
}

function getCompanyEditModalTitle(scope) {
  const titles = {
    fixedCosts: 'Editar custo fixo',
    equipment: 'Editar equipamento',
    team: 'Editar equipe / pró-labore',
  };
  return titles[scope] || 'Editar item';
}

function renderCompanyEditModalFields(scope, item = {}) {
  if (scope === 'fixedCosts') {
    return `
      <div>
        <label class="field-label">Descrição</label>
        <input id="company-modal-name" class="input-field" type="text" value="${item.nome || ''}" placeholder="Ex: Energia / Internet" />
      </div>
      <div>
        <label class="field-label">Valor mensal</label>
        <input id="company-modal-value" class="input-field" type="number" step="0.01" value="${item.valor ?? ''}" placeholder="0.00" />
      </div>
    `;
  }

  if (scope === 'equipment') {
    return `
      <div>
        <label class="field-label">Nome do item</label>
        <input id="company-modal-name" class="input-field" type="text" value="${item.nome || ''}" placeholder="Ex: Impressora Epson" />
      </div>
      <div class="field-row field-row--3">
        <div>
          <label class="field-label">Valor do item</label>
          <input id="company-modal-value" class="input-field" type="number" step="0.01" value="${item.valor ?? ''}" placeholder="0.00" />
        </div>
        <div>
          <label class="field-label">Vida útil (meses)</label>
          <select id="company-modal-life" class="select-field">
            ${[12, 24, 36, 48].map((months) => `
              <option value="${months}" ${toNumber(item.vidaUtilMeses || 24) === months ? 'selected' : ''}>${months} meses</option>
            `).join('')}
          </select>
        </div>
        <div>
          <label class="field-label">Categoria</label>
          <input id="company-modal-category" class="input-field" type="text" value="${item.categoria || ''}" placeholder="Ex: Impressão" />
        </div>
      </div>
      <div>
        <label class="field-label">Observações</label>
        <textarea id="company-modal-notes" class="textarea-field" rows="3" placeholder="Ex: já pago, usado diariamente, manutenção recorrente">${item.observacoes || ''}</textarea>
      </div>
    `;
  }

  const teamBaseValues = getTeamBaseValues(item);
  return `
    <div>
      <label class="field-label">Descrição</label>
      <input id="company-modal-name" class="input-field" type="text" value="${item.nome || ''}" placeholder="Ex: Pró-labore / ajudante / terceirizado" />
    </div>
    <div class="field-row field-row--3">
      <div>
        <label class="field-label">Tipo</label>
        <select id="company-modal-team-type" class="select-field">
          ${[
            { value: 'mensal', label: 'Mensal / fixo' },
            { value: 'diaria', label: 'Diária' },
            { value: 'por_servico', label: 'Por serviço' },
          ].map((option) => `
            <option value="${option.value}" ${(item.tipo || 'mensal') === option.value ? 'selected' : ''}>${option.label}</option>
          `).join('')}
        </select>
      </div>
      <div>
        <label class="field-label">Valor base</label>
        <input id="company-modal-team-base" class="input-field" type="number" step="0.01" value="${teamBaseValues.valorBase}" placeholder="0.00" />
      </div>
      <div>
        <label class="field-label">Qtd/mês</label>
        <input id="company-modal-team-frequency" class="input-field" type="number" step="1" min="1" value="${teamBaseValues.qtdMes || ''}" placeholder="1" />
      </div>
    </div>
    <div>
      <label class="field-label">Observações</label>
      <textarea id="company-modal-notes" class="textarea-field" rows="3" placeholder="Ex: apoio eventual, freelance por pedido">${item.observacoes || ''}</textarea>
    </div>
  `;
}

function buildCompanyEditPayload(scope, overlay) {
  const nome = overlay.querySelector('#company-modal-name')?.value?.trim() || '';

  if (scope === 'fixedCosts') {
    const valor = toNumber(overlay.querySelector('#company-modal-value')?.value);
    if (!nome || valor <= 0) return null;
    return { nome, valor };
  }

  if (scope === 'equipment') {
    const valor = toNumber(overlay.querySelector('#company-modal-value')?.value);
    const vidaUtilMeses = toNumber(overlay.querySelector('#company-modal-life')?.value) || 24;
    const categoria = overlay.querySelector('#company-modal-category')?.value?.trim() || '';
    const observacoes = overlay.querySelector('#company-modal-notes')?.value?.trim() || '';

    if (!nome || valor <= 0 || vidaUtilMeses <= 0) return null;
    return { nome, valor, vidaUtilMeses, categoria, observacoes };
  }

  const tipo = overlay.querySelector('#company-modal-team-type')?.value || 'mensal';
  const valorBase = toNumber(overlay.querySelector('#company-modal-team-base')?.value);
  const qtdMes = toNumber(overlay.querySelector('#company-modal-team-frequency')?.value);
  const observacoes = overlay.querySelector('#company-modal-notes')?.value?.trim() || '';

  if (!nome || valorBase <= 0) return null;

  let valorMensal = valorBase;
  let periodicidade = 'mensal';

  if (tipo === 'diaria') {
    valorMensal = valorBase * Math.max(qtdMes, 1);
    periodicidade = `${Math.max(qtdMes, 1)} diária(s)/mês`;
  } else if (tipo === 'por_servico') {
    valorMensal = valorBase * Math.max(qtdMes, 1);
    periodicidade = `${Math.max(qtdMes, 1)} serviço(s)/mês`;
  }

  return {
    nome,
    tipo,
    valor: valorMensal,
    valorBase,
    qtdMes: tipo === 'mensal' ? 1 : Math.max(qtdMes, 1),
    periodicidade,
    observacoes,
  };
}

function openCompanyEditModal({ scope, id, rerender, saveState }) {
  const item = getCompanyListItem(scope, id);
  if (!item) return;

  closeCompanyEditModal();

  const overlay = document.createElement('div');
  overlay.className = 'company-edit-modal';
  overlay.innerHTML = `
    <div class="company-edit-modal__backdrop" data-close-company-edit></div>
    <div class="company-edit-modal__dialog" role="dialog" aria-modal="true" aria-label="${getCompanyEditModalTitle(scope)}">
      <div class="company-edit-modal__head">
        <div>
          <p class="metric-card__eyebrow">Configuração</p>
          <h3 class="section-title" style="font-size:1.45rem;">${getCompanyEditModalTitle(scope)}</h3>
          <p class="section-subtitle" style="margin-bottom:0;">Atualize este item sem sair do fluxo principal da configuração.</p>
        </div>
        <button class="icon-btn" type="button" data-close-company-edit aria-label="Fechar"><i class="fas fa-times"></i></button>
      </div>

      <div class="company-edit-modal__body field-group">
        ${renderCompanyEditModalFields(scope, item)}
      </div>

      <div class="company-edit-modal__actions">
        <button class="btn-secondary" type="button" data-close-company-edit>Cancelar</button>
        <button class="btn-main" type="button" data-save-company-edit>
          <i class="fas fa-save"></i>
          <span>Salvar alterações</span>
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const close = () => closeCompanyEditModal();
  overlay.querySelectorAll('[data-close-company-edit]').forEach((el) => el.addEventListener('click', close));

  overlay.querySelector('[data-save-company-edit]')?.addEventListener('click', async () => {
    const payload = buildCompanyEditPayload(scope, overlay);

    if (!payload) {
      showToast('Preencha corretamente os dados antes de salvar.', false);
      return;
    }

    updateCompanyListItem(scope, id, payload);
    await saveState?.(true);
    close();
    showToast('Item atualizado com sucesso!');
    rerender?.();
  });
}


function bindCompanyEvents(container, rerender, saveState) {

  container.querySelector('[data-company-add-status-row]')?.addEventListener('click', () => {
    const list = container.querySelector('[data-company-status-list]');
    if (!list) return;
    list.insertAdjacentHTML('beforeend', renderCompanyStatusConfigRow({ label: 'Novo status', value: `novo_status_${Date.now()}`, analyticsGroup: 'open' }, list.querySelectorAll('[data-company-status-row]').length));
    list.querySelector('[data-company-status-row]:last-child')?.setAttribute('open', '');
  });

  container.querySelectorAll('[data-company-remove-status-row]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const row = button.closest('[data-company-status-row]');
      row?.remove();
    });
  });

  container.querySelector('[data-company-reset-status-config]')?.addEventListener('click', async () => {
    setQuoteStatusSettings({ statuses: DEFAULT_CONFIG_STATUSES, templates: {} });
    await saveGlobalGestaoQuoteSettings({ statuses: DEFAULT_CONFIG_STATUSES, templates: {} });
    showToast('Status padrão restaurados!');
    rerender();
  });

  container.querySelector('[data-company-save-status-config]')?.addEventListener('click', async () => {
    try {
      await saveCompanyStatusConfig(container, rerender);
    } catch (error) {
      console.error(error);
      showToast('Não foi possível salvar os status globais.', false);
    }
  });

  container.querySelectorAll('[data-company-insert-status-variable]').forEach((button) => {
    button.addEventListener('click', () => {
      const token = button.getAttribute('data-company-insert-status-variable') || '';
      const openRow = button.closest('.status-config-panel')?.querySelector('[data-company-status-message]:focus')
        || button.closest('.status-config-panel')?.querySelector('[data-company-status-message]');
      if (!openRow) return;
      const start = openRow.selectionStart ?? openRow.value.length;
      const end = openRow.selectionEnd ?? openRow.value.length;
      openRow.value = `${openRow.value.slice(0, start)}${token}${openRow.value.slice(end)}`;
      openRow.focus();
      openRow.selectionStart = openRow.selectionEnd = start + token.length;
    });
  });

  container.querySelectorAll('[data-pricing-mode]').forEach((button) => {
    button.addEventListener('click', async () => {
      const mode = button.getAttribute('data-pricing-mode') === 'pro' ? 'pro' : 'basic';
      Store.updateConfig({ pricingMode: mode });
      container.querySelectorAll('[data-pricing-mode]').forEach((card) => {
        const active = card.getAttribute('data-pricing-mode') === mode;
        card.style.border = active ? '2px solid var(--brand-primary)' : '1px solid var(--border-soft)';
        card.style.background = active ? 'rgba(205,104,57,0.06)' : 'var(--white)';
      });
      const teacher = container.querySelector('.company-mode-teacher');
      if (teacher) {
        teacher.innerHTML = `<strong>${mode === 'pro' ? 'Modo profissional ativo' : 'Modo básico ativo'}</strong><span>${mode === 'pro' ? 'Neste modo, equipe/pró-labore e depreciação entram na leitura da hora técnica. É indicado quando você quer saber se o negócio se paga de verdade.' : 'Neste modo, a configuração fica mais leve para quem está começando. Você pode cadastrar equipe e equipamentos, mas o cálculo fica menos exigente.'}</span>`;
      }
      await saveState?.(true);
      showToast(mode === 'pro' ? 'Modo profissional ativado.' : 'Modo básico ativado.');
    });
  });

  container.querySelectorAll('[data-profile]').forEach((button) => {
    button.addEventListener('click', () => {
      applyProfile(button.getAttribute('data-profile'), rerender, saveState, container);
    });
  });

  container.querySelectorAll('[data-day]').forEach((button) => {
    button.addEventListener('click', async () => {
      const day = Number(button.getAttribute('data-day'));
      const workingDays = [...Store.getState().config.workingDays];
      const exists = workingDays.includes(day);

      Store.updateConfig({
        workingDays: exists
          ? workingDays.filter((item) => item !== day)
          : [...workingDays, day].sort((a, b) => a - b),
      });

      button.classList.toggle('active', !exists);
      await saveState?.(true);
      showToast('Dias de trabalho atualizados.');
    });
  });

  const hoursInput = container.querySelector('#company-hours');
  if (hoursInput) {
    hoursInput.addEventListener('change', async () => {
      Store.updateConfig({
        hoursPerDay: Math.max(toNumber(hoursInput.value), 1),
      });
      await saveState?.(true);
      showToast('Horas focadas atualizadas.');
    });
  }

  const profitInput = container.querySelector('#profit-target');
  if (profitInput) {
    profitInput.addEventListener('change', async () => {
      Store.updateConfig({
        profitTarget: Math.max(toNumber(profitInput.value), 0),
      });
      await saveState?.(true);
      showToast('Margem de lucro atualizada.');
    });
  }

  const identityFields = [
    ['#company-name-input', 'companyName', 'pdfBasicCustomization'],
    ['#company-pdf-subtitle-input', 'pdfSubtitle', 'pdfBasicCustomization'],
    ['#company-pdf-footer-input', 'pdfFooter', 'pdfBasicCustomization'],
    ['#company-pdf-color-input', 'pdfAccentColor', 'pdfBasicCustomization'],
    ['#company-pdf-terms-input', 'pdfTerms', 'pdfAdvancedCustomization'],
    ['#company-pdf-advanced-footer-input', 'pdfAdvancedFooter', 'pdfAdvancedCustomization'],
  ];

  identityFields.forEach(([selector, key, feature]) => {
    const input = container.querySelector(selector);
    if (!input) return;

    input.addEventListener('change', async () => {
      if (!isFeatureEnabled(feature)) {
        openFeatureUpgradeModal(feature);
        return;
      }

      Store.updateConfig({ [key]: input.value || '' });
      await saveState?.(true);
      showToast(key === 'pdfFooter' ? 'Texto final do PDF atualizado!' : 'Identidade do PDF atualizada!');
    });
  });

  container.querySelectorAll('[data-upgrade-feature]').forEach((button) => {
    button.addEventListener('click', () => openFeatureUpgradeModal(button.getAttribute('data-upgrade-feature') || 'quotePdf'));
  });

  container.querySelectorAll('[data-company-insert-pdf-variable]').forEach((button) => {
    button.addEventListener('click', () => {
      const token = button.getAttribute('data-company-insert-pdf-variable') || '';
      const targetId = button.getAttribute('data-pdf-variable-target') || 'company-pdf-footer-input';
      const input = container.querySelector(`#${targetId}`) || container.querySelector('#company-pdf-footer-input');
      if (!input || input.disabled) return;
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? input.value.length;
      input.value = `${input.value.slice(0, start)}${token}${input.value.slice(end)}`;
      input.focus();
      input.selectionStart = input.selectionEnd = start + token.length;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  });

  const pdfFooterInput = container.querySelector('#company-pdf-footer-input');
  if (pdfFooterInput && !pdfFooterInput.disabled) {
    let pdfFooterSaveTimer = null;
    pdfFooterInput.addEventListener('input', () => {
      clearTimeout(pdfFooterSaveTimer);
      pdfFooterSaveTimer = setTimeout(async () => {
        if (!isFeatureEnabled('pdfBasicCustomization')) return;
        Store.updateConfig({ pdfFooter: pdfFooterInput.value || '' });
        await saveState?.(true);
      }, 500);
    });
  }


  const fixedForm = container.querySelector('#fixed-cost-form');
  if (fixedForm) {
    fixedForm.addEventListener('submit', async (event) => {
      event.preventDefault();

      const nome = container.querySelector('#fixed-cost-name')?.value?.trim() || '';
      const valor = toNumber(container.querySelector('#fixed-cost-value')?.value);

      if (!nome || valor <= 0) {
        showToast('Preencha corretamente o custo fixo.', false);
        return;
      }

      if (companyEditing.scope === 'fixedCosts' && companyEditing.id) {
        updateCompanyListItem('fixedCosts', companyEditing.id, { nome, valor });
        clearCompanyEditing();
        showToast('Custo fixo atualizado!');
      } else {
        Store.addFixedCost({ nome, valor });
        showToast('Custo fixo adicionado!');
      }
      await saveState?.(true);
      rerender();
    });
  }

  const equipmentForm = container.querySelector('#equipment-form');
  if (equipmentForm) {
    equipmentForm.addEventListener('submit', async (event) => {
      event.preventDefault();

      const nome = container.querySelector('#equipment-name')?.value?.trim() || '';
      const valor = toNumber(container.querySelector('#equipment-value')?.value);
      const vidaUtilMeses = toNumber(container.querySelector('#equipment-life')?.value) || 24;
      const categoria = container.querySelector('#equipment-category')?.value?.trim() || '';
      const observacoes = container.querySelector('#equipment-notes')?.value?.trim() || '';

      if (!nome || valor <= 0 || vidaUtilMeses <= 0) {
        showToast('Preencha corretamente o equipamento.', false);
        return;
      }

      const payload = {
        nome,
        valor,
        vidaUtilMeses,
        categoria,
        observacoes,
      };

      if (companyEditing.scope === 'equipment' && companyEditing.id) {
        updateCompanyListItem('equipment', companyEditing.id, payload);
        clearCompanyEditing();
        showToast('Equipamento atualizado!');
      } else {
        Store.addEquipment(payload);
        showToast('Equipamento adicionado!');
      }
      await saveState?.(true);
      rerender();
    });
  }

  const teamForm = container.querySelector('#team-form');
  if (teamForm) {
    teamForm.addEventListener('submit', async (event) => {
      event.preventDefault();

      const nome = container.querySelector('#team-name')?.value?.trim() || '';
      const tipo = container.querySelector('#team-type')?.value || 'mensal';
      const valorBase = toNumber(container.querySelector('#team-base-value')?.value);
      const qtdMes = toNumber(container.querySelector('#team-frequency')?.value);
      const observacoes = container.querySelector('#team-notes')?.value?.trim() || '';

      if (!nome || valorBase <= 0) {
        showToast('Preencha corretamente os dados da equipe.', false);
        return;
      }

      let valorMensal = valorBase;
      let periodicidade = 'mensal';

      if (tipo === 'diaria') {
        valorMensal = valorBase * Math.max(qtdMes, 1);
        periodicidade = `${Math.max(qtdMes, 1)} diária(s)/mês`;
      } else if (tipo === 'por_servico') {
        valorMensal = valorBase * Math.max(qtdMes, 1);
        periodicidade = `${Math.max(qtdMes, 1)} serviço(s)/mês`;
      }

      const payload = {
        nome,
        tipo,
        valor: valorMensal,
        valorBase,
        qtdMes: tipo === 'mensal' ? 1 : Math.max(qtdMes, 1),
        periodicidade,
        observacoes,
      };

      if (companyEditing.scope === 'team' && companyEditing.id) {
        updateCompanyListItem('team', companyEditing.id, payload);
        clearCompanyEditing();
        showToast('Equipe atualizada!');
      } else {
        Store.addTeamMember(payload);
        showToast('Equipe adicionada!');
      }
      await saveState?.(true);
      rerender();
    });
  }

  ['fixed-cost-cancel-btn', 'equipment-cancel-btn', 'team-cancel-btn'].forEach((id) => {
    const button = container.querySelector(`#${id}`);
    if (!button) return;
    button.addEventListener('click', () => {
      clearCompanyEditing();
      rerender();
    });
  });

  container.querySelectorAll('[data-edit-cost]').forEach((button) => {
    button.addEventListener('click', () => {
      openCompanyEditModal({
        scope: 'fixedCosts',
        id: button.getAttribute('data-edit-cost'),
        rerender,
        saveState,
      });
    });
  });

  container.querySelectorAll('[data-edit-equipment]').forEach((button) => {
    button.addEventListener('click', () => {
      openCompanyEditModal({
        scope: 'equipment',
        id: button.getAttribute('data-edit-equipment'),
        rerender,
        saveState,
      });
    });
  });

  container.querySelectorAll('[data-edit-team]').forEach((button) => {
    button.addEventListener('click', () => {
      openCompanyEditModal({
        scope: 'team',
        id: button.getAttribute('data-edit-team'),
        rerender,
        saveState,
      });
    });
  });

  container.querySelectorAll('[data-duplicate-cost]').forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = duplicateCompanyListItem('fixedCosts', button.getAttribute('data-duplicate-cost'), (copy) => {
        Store.addFixedCost({ nome: copy.nome, valor: copy.valor });
      });
      if (ok) {
        showToast('Custo fixo duplicado!');
        await saveState?.(true);
        rerender();
      }
    });
  });

  container.querySelectorAll('[data-duplicate-equipment]').forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = duplicateCompanyListItem('equipment', button.getAttribute('data-duplicate-equipment'), (copy) => {
        Store.addEquipment({
          nome: copy.nome,
          valor: copy.valor,
          vidaUtilMeses: copy.vidaUtilMeses,
          categoria: copy.categoria,
          observacoes: copy.observacoes,
        });
      });
      if (ok) {
        showToast('Equipamento duplicado!');
        await saveState?.(true);
        rerender();
      }
    });
  });

  container.querySelectorAll('[data-duplicate-team]').forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = duplicateCompanyListItem('team', button.getAttribute('data-duplicate-team'), (copy) => {
        Store.addTeamMember({
          nome: copy.nome,
          tipo: copy.tipo,
          valor: copy.valor,
          valorBase: copy.valorBase,
          qtdMes: copy.qtdMes,
          periodicidade: copy.periodicidade,
          observacoes: copy.observacoes,
        });
      });
      if (ok) {
        showToast('Equipe duplicada!');
        await saveState?.(true);
        rerender();
      }
    });
  });

  container.querySelectorAll('[data-del-cost]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.getAttribute('data-del-cost');
      Store.removeFixedCost(id);
      if (companyEditing.scope === 'fixedCosts' && String(companyEditing.id) === String(id)) clearCompanyEditing();
      showToast('Custo fixo removido.');
      await saveState?.(true);
      rerender();
    });
  });

  container.querySelectorAll('[data-del-equipment]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.getAttribute('data-del-equipment');
      Store.removeEquipment(id);
      if (companyEditing.scope === 'equipment' && String(companyEditing.id) === String(id)) clearCompanyEditing();
      showToast('Equipamento removido.');
      await saveState?.(true);
      rerender();
    });
  });

  container.querySelectorAll('[data-del-team]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.getAttribute('data-del-team');
      Store.removeTeamMember(id);
      if (companyEditing.scope === 'team' && String(companyEditing.id) === String(id)) clearCompanyEditing();
      showToast('Membro da equipe removido.');
      await saveState?.(true);
      rerender();
    });
  });
}

export function renderCompany(container, { saveState } = {}) {
  const rerender = () => renderCompany(container, { saveState });

  container.innerHTML = `
    <div class="grid" style="grid-template-columns:minmax(0,1fr) 420px;align-items:start;">
      ${renderForms()}
      ${renderSummaryPanel()}
    </div>
  `;

  applyCompanyAccordionLayout(container);
  bindCompanyEvents(container, rerender, saveState);
}
