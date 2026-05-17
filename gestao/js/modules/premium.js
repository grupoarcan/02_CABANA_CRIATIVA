import { APP_CONFIG } from '../config/app-config.js';
import { getCurrentPlan, getPlansList } from '../services/accessservice.js';
import { createLockBadge, createLockedOverlay } from '../ui/lockbadge.js';
import { createInfoCard } from '../ui/infocard.js';

const PLAN_VISUALS = {
  free: {
    accent: '#8C9F80',
    soft: 'rgba(140,159,128,.10)',
    border: 'rgba(140,159,128,.26)',
    icon: 'fa-seedling',
    promise: 'Testar sem compromisso',
    cta: 'Plano atual',
    role: 'entrada',
    bestFor: 'Para validar se a ferramenta faz sentido antes de investir.',
    unlocks: [
      'Entender custo real',
      'Organizar primeiros cadastros',
      'Sentir a dor que os planos pagos resolvem',
    ],
    locked: [
      'WhatsApp profissional',
      'PDF profissional',
      'Histórico ampliado',
    ],
  },
  essencial: {
    accent: '#CD6839',
    soft: 'rgba(205,104,57,.10)',
    border: 'rgba(205,104,57,.24)',
    icon: 'fa-paper-plane',
    promise: 'Atendimento mais rápido',
    cta: 'Quero o Essencial fundador',
    role: 'agilidade',
    bestFor: 'Para quem já atende clientes e quer parar de escrever orçamento do zero.',
    unlocks: [
      'Mensagem profissional no WhatsApp',
      'Mais materiais, produtos e orçamentos',
      'Campanhas simples e organização comercial',
    ],
    locked: [
      'Controle comercial avançado',
      'Dashboard com insights',
      'Personalização avançada',
    ],
  },
  profissional: {
    accent: '#333333',
    soft: 'rgba(51,51,51,.08)',
    border: 'rgba(205,104,57,.55)',
    icon: 'fa-crown',
    promise: 'Vender com aparência profissional',
    cta: 'Quero o Profissional fundador',
    role: 'mais escolhido',
    bestFor: 'Para quem precisa de proposta forte, desconto estratégico e controle de margem.',
    unlocks: [
      'PDF profissional com itens detalhados',
      'Cupom de desconto para campanhas',
      'Margem interna para negociação',
      'Histórico comercial ampliado',
    ],
    locked: [
      'Relatórios avançados',
      'Exportações externas',
      'Personalização visual completa',
    ],
  },
  premium: {
    accent: '#111827',
    soft: 'rgba(17,24,39,.08)',
    border: 'rgba(17,24,39,.18)',
    icon: 'fa-chart-line',
    promise: 'Gestão e crescimento',
    cta: 'Entrar na lista Premium',
    role: 'em breve',
    bestFor: 'Para quem quer gestão avançada, relatórios, identidade completa e leitura estratégica quando o Premium for liberado.',
    unlocks: [
      'Base para relatórios e exportações',
      'PDF com identidade visual avançada',
      'Dashboard avançado para decisão',
      'Visão de crescimento do negócio',
    ],
    locked: [],
  },
};

function getPlanVisual(planKey = 'free') {
  return PLAN_VISUALS[planKey] || PLAN_VISUALS.free;
}

function renderFeatureList(features = []) {
  return `
    <div style="display:grid;gap:.55rem;margin-top:1rem;">
      ${features.map((feature) => `
        <div style="display:flex;gap:.55rem;align-items:flex-start;font-size:.82rem;line-height:1.55;color:rgba(51,51,51,.74);">
          <span style="color:var(--brand-green);font-weight:900;line-height:1.45;">✓</span>
          <span>${feature}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function renderMiniList(title, items = [], accent = 'var(--brand-primary)', type = 'positive') {
  if (!items.length) return '';

  const symbol = type === 'locked' ? '•' : '✓';
  const color = type === 'locked' ? 'rgba(51,51,51,.42)' : accent;

  return `
    <div style="margin-top:1rem;padding:.95rem;border-radius:1.15rem;background:rgba(253,248,243,.68);border:1px solid rgba(0,0,0,.045);">
      <p style="margin:0 0 .6rem;font-size:.64rem;font-weight:900;text-transform:uppercase;letter-spacing:.18em;color:rgba(51,51,51,.48);">${title}</p>
      <div style="display:grid;gap:.48rem;">
        ${items.map((item) => `
          <div style="display:flex;gap:.5rem;align-items:flex-start;font-size:.78rem;line-height:1.45;color:rgba(51,51,51,.70);">
            <strong style="color:${color};font-size:.8rem;">${symbol}</strong>
            <span>${item}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderLimitLine(label, value) {
  const normalized = Number(value || 0);
  const text = normalized >= 9999 ? 'Ilimitado' : normalized;

  return `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.55rem .7rem;border-radius:.85rem;background:rgba(253,248,243,.72);">
      <span style="font-size:.72rem;color:rgba(51,51,51,.62);font-weight:700;">${label}</span>
      <strong style="font-size:.78rem;">${text}</strong>
    </div>
  `;
}

function renderPlanCard(plan, isCurrent = false) {
  const visual = getPlanVisual(plan.key);
  const isComingSoon = Boolean(plan.comingSoon);
  const isHighlighted = Boolean(plan.highlight);
  const cardShadow = isHighlighted
    ? '0 24px 60px rgba(205,104,57,.18)'
    : '0 14px 42px rgba(0,0,0,.045)';
  const border = isCurrent
    ? '2px solid var(--brand-primary)'
    : isHighlighted
      ? '2px solid rgba(205,104,57,.62)'
      : `1px solid ${visual.border}`;

  return `
    <div
      class="card"
      style="
        position:relative;
        overflow:hidden;
        border:${border};
        background:linear-gradient(180deg,#fff 0%,rgba(253,248,243,.62) 100%);
        box-shadow:${cardShadow};
      "
    >
      ${isHighlighted ? `
        <div style="position:absolute;top:1rem;right:1rem;padding:.42rem .7rem;border-radius:999px;background:var(--brand-primary);color:#fff;font-size:.62rem;font-weight:900;text-transform:uppercase;letter-spacing:.14em;">
          Mais escolhido
        </div>
      ` : ''}
      ${isComingSoon ? `
        <div style="position:absolute;top:1rem;right:1rem;padding:.42rem .7rem;border-radius:999px;background:#111827;color:#fff;font-size:.62rem;font-weight:900;text-transform:uppercase;letter-spacing:.14em;">
          Em breve
        </div>
      ` : ''}

      <div class="card__body" style="display:flex;flex-direction:column;height:100%;padding:1.25rem;">
        <div style="display:flex;align-items:flex-start;gap:.8rem;margin-bottom:1rem;">
          <div style="width:2.65rem;height:2.65rem;border-radius:1rem;background:${visual.soft};color:${visual.accent};display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <i class="fas ${visual.icon}"></i>
          </div>
          <div style="min-width:0;">
            <p class="metric-card__eyebrow" style="margin-bottom:.25rem;">${plan.recommendedFor || visual.role}</p>
            <h3 class="section-title" style="font-size:1.42rem;margin:0 0 .15rem;">${plan.name}</h3>
            <p style="margin:0;font-size:.74rem;line-height:1.45;color:rgba(51,51,51,.58);">${visual.promise}</p>
          </div>
        </div>

        ${isCurrent ? `
          <div style="margin-bottom:1rem;">
            ${createLockBadge({ label: 'Plano atual', icon: 'fa-check-circle' })}
          </div>
        ` : ''}

        <p style="margin:0 0 .35rem;font-size:1.42rem;font-weight:950;color:${visual.accent};">${plan.priceLabel}</p>
        <p style="margin:0;font-size:.82rem;line-height:1.68;color:rgba(51,51,51,.72);">${plan.description}</p>

        <div style="margin-top:1rem;padding:.85rem;border-radius:1rem;background:#fff;border:1px solid rgba(0,0,0,.045);">
          <p style="margin:0;font-size:.75rem;line-height:1.55;color:rgba(51,51,51,.70);">
            <strong style="color:${visual.accent};">Ideal para:</strong> ${visual.bestFor}
          </p>
        </div>

        ${renderFeatureList(plan.features)}
        ${renderMiniList('Libera na prática', visual.unlocks, visual.accent, 'positive')}
        ${renderMiniList('Próximo motivo de upgrade', visual.locked, visual.accent, 'locked')}

        <div style="display:grid;gap:.45rem;margin-top:1rem;">
          ${renderLimitLine('Materiais', plan.limits?.materials)}
          ${renderLimitLine('Produtos cadastrados', plan.limits?.presets)}
          ${renderLimitLine('Orçamentos', plan.limits?.quotes)}
        </div>

        <div style="margin-top:auto;padding-top:1rem;">
          ${isCurrent ? `
            <button class="btn-secondary" type="button" disabled style="width:100%;opacity:.75;cursor:not-allowed;">Plano ativo</button>
          ` : isComingSoon ? `
            <button class="btn-secondary" type="button" data-plan-interest="${plan.key}" style="width:100%;border-color:#111827;color:#111827;">${visual.cta}</button>
          ` : `
            <button class="btn-main" type="button" data-plan-interest="${plan.key}" style="width:100%;background:${visual.accent};box-shadow:0 12px 26px rgba(0,0,0,.08);">${visual.cta}</button>
          `}
        </div>
      </div>
    </div>
  `;
}

function renderPlanJourney(plans = [], currentPlan = 'free') {
  return `
    <div class="card" style="border:1px solid rgba(205,104,57,.14);background:linear-gradient(135deg,#fff 0%,rgba(253,248,243,.9) 100%);">
      <div class="card__body" style="padding:1.25rem;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:1rem;">
          <div>
            <p class="metric-card__eyebrow">Escada de valor</p>
            <h3 class="section-title" style="font-size:1.35rem;margin-bottom:.25rem;">Cada plano resolve uma dor diferente</h3>
            <p class="section-subtitle" style="margin-bottom:0;">A pessoa começa testando custo, depois ganha velocidade, depois profissionaliza a venda e por fim acompanha crescimento.</p>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:.85rem;">
          ${plans.map((plan, index) => {
            const visual = getPlanVisual(plan.key);
            const active = currentPlan === plan.key;
            return `
              <div style="position:relative;border-radius:1.2rem;padding:.95rem;background:${active ? visual.soft : '#fff'};border:${active ? `2px solid ${visual.accent}` : '1px solid rgba(0,0,0,.055)'};">
                <span style="display:inline-flex;width:1.7rem;height:1.7rem;border-radius:.7rem;background:${visual.soft};color:${visual.accent};align-items:center;justify-content:center;font-weight:900;margin-bottom:.55rem;">${index + 1}</span>
                <strong style="display:block;font-size:.9rem;color:#333;">${plan.name}</strong>
                <span style="display:block;margin-top:.25rem;font-size:.72rem;line-height:1.45;color:rgba(51,51,51,.58);">${visual.promise}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;
}

function bindPlanInterest(container) {
  container.querySelectorAll('[data-plan-interest]').forEach((button) => {
    button.addEventListener('click', () => {
      const planKey = button.getAttribute('data-plan-interest');
      const plan = getPlansList().find((item) => item.key === planKey);
      const text = encodeURIComponent(`Olá! Tenho interesse no ${plan?.label || 'plano da Gestão de Personalizados'} (${plan?.priceLabel || ''}). Pode me passar os detalhes?`);
      window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
    });
  });
}

export function renderPremium(container) {
  const currentPlan = getCurrentPlan();
  const plans = getPlansList();

  container.innerHTML = `
    <div class="grid" style="gap:2rem;">
      <section
        class="card"
        style="
          overflow:hidden;
          border:none;
          background:
            radial-gradient(circle at top right, rgba(205,104,57,.16), transparent 36%),
            linear-gradient(135deg,#333 0%,#4a342b 46%,#CD6839 125%);
          color:#fff;
          box-shadow:0 24px 70px rgba(51,51,51,.22);
        "
      >
        <div class="card__body" style="padding:clamp(1.3rem,3vw,2.4rem);">
          <div style="max-width:760px;">
            <p style="margin:0 0 .8rem;font-size:.68rem;font-weight:900;text-transform:uppercase;letter-spacing:.22em;color:rgba(255,255,255,.72);">Planos da Gestão de Personalizados</p>
            <h2 style="margin:0;font-family:'Playfair Display',serif;font-size:clamp(2rem,4vw,3.5rem);line-height:1.02;">Escolha o plano ideal para o momento do seu ateliê</h2>
            <p style="margin:1rem 0 0;font-size:.96rem;line-height:1.75;color:rgba(255,255,255,.78);">
              Free testa a ferramenta. Essencial libera WhatsApp personalizado por R$ 4,90. Profissional libera PDF básico e controle comercial por R$ 9,90. Premium fica reservado para lançamento avançado em breve.
            </p>
          </div>
        </div>
      </section>

      ${createLockedOverlay({
        title: APP_CONFIG.premiumCallouts.title,
        description: 'Compare os planos pela dor que cada um resolve: testar, atender melhor, vender com mais profissionalismo ou acompanhar crescimento.',
        ctaLabel: 'Ver planos disponíveis',
      })}

      ${renderPlanJourney(plans, currentPlan)}

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(245px,1fr));gap:1rem;align-items:stretch;">
        ${plans.map((plan) => renderPlanCard(plan, currentPlan === plan.key)).join('')}
      </div>

      <div class="grid grid-2">
        ${createInfoCard({
          eyebrow: 'COERÊNCIA DOS PLANOS',
          title: 'A escada agora tem motivo claro',
          text: 'Free testa. Essencial destrava atendimento por WhatsApp. Profissional fortalece a venda com PDF básico, campanhas, margem e histórico. Premium ficará reservado para recursos avançados quando for lançado.',
          variant: 'highlight',
        })}

        ${createInfoCard({
          eyebrow: 'SEM ALTERAR REGRAS CRÍTICAS',
          title: 'Visual primeiro, lógica depois',
          text: 'Esta camada preserva cálculo, orçamento, PDF, WhatsApp, Firebase e autenticação. As travas aparecem como convite de upgrade, sem punir o usuário nem quebrar o fluxo validado.',
          variant: 'default',
        })}
      </div>
    </div>
  `;

  bindPlanInterest(container);
}
