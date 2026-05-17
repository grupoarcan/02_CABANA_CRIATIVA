import { Store } from '../store.js';
import {
  getNextPlan,
  getPlan,
  getPlanLevel,
  getPlanModules,
  getResourceLabel,
  getResourceLimit,
  getPlansList,
  getUpgradeTrigger,
  normalizePlanKey,
} from '../config/plans-config.js';

const PLAN_HIERARCHY = {
  free: 0,
  essencial: 1,
  starter: 1,
  standard: 2,
  pro: 2,
  profissional: 2,
  plus: 3,
  premium: 3,
  admin: 99,
};

const FEATURE_RULES = {
  dashboard: { minPlan: 'free', moduleKey: 'dashboard' },
  stock: { minPlan: 'free', moduleKey: 'stock' },
  company: { minPlan: 'free', moduleKey: 'company' },
  calc: { minPlan: 'free', moduleKey: 'calc' },
  quotes: { minPlan: 'free', moduleKey: 'quotes' },
  premium: { minPlan: 'free', moduleKey: 'premium' },

  customers: { minPlan: 'profissional', moduleKey: 'customers' },
  orders: { minPlan: 'profissional', moduleKey: 'orders' },
  reports: { minPlan: 'profissional', moduleKey: 'reports' },
  pdfBranding: { minPlan: 'premium', moduleKey: 'pdfBranding' },
  advancedInsights: { minPlan: 'profissional', moduleKey: 'advancedInsights' },
  crm: { minPlan: 'premium', moduleKey: 'crm' },

  quoteWhatsapp: { minPlan: 'essencial', moduleKey: 'whatsappCustomization' },
  whatsappCustomization: { minPlan: 'essencial', moduleKey: 'whatsappCustomization' },
  quotePdf: { minPlan: 'profissional', moduleKey: 'pdfBasicCustomization' },
  pdfBasicCustomization: { minPlan: 'profissional', moduleKey: 'pdfBasicCustomization' },
  pdfAdvancedCustomization: { minPlan: 'premium', moduleKey: 'pdfAdvancedCustomization' },
  quoteDiscount: { minPlan: 'profissional', moduleKey: 'quotes' },
  quoteMargin: { minPlan: 'profissional', moduleKey: 'quotes' },
  pdfIdentity: { minPlan: 'premium', moduleKey: 'pdfAdvancedCustomization' },
  advancedHistory: { minPlan: 'profissional', moduleKey: 'advancedInsights' },
};

function getHierarchyLevel(planName) {
  const normalized = normalizePlanKey(planName);
  return PLAN_HIERARCHY[normalized] ?? getPlanLevel(normalized);
}

export function isSuperAdmin() {
  const user = Store.getUser?.() || {};
  const plan = normalizePlanKey(user.plan || 'free');
  return Boolean(
    user.superAdmin ||
    user.isSuperAdmin ||
    user.role === 'admin' ||
    user.role === 'super_admin' ||
    plan === 'admin'
  );
}

function getModuleMapForCurrentUser() {
  const user = Store.getUser?.() || {};
  const planModules = getPlanModules(getCurrentPlan());
  return {
    ...(user.modules || {}),
    ...planModules,
  };
}

export function getCurrentPlan() {
  return normalizePlanKey(Store.getUser?.()?.plan || 'free');
}

export function getCurrentPlanDetails() {
  if (isSuperAdmin()) {
    return {
      ...getPlan('premium'),
      key: 'admin',
      name: 'Admin',
      label: 'Super Admin',
      priceLabel: 'Acesso total',
    };
  }

  return getPlan(getCurrentPlan());
}

export function hasMinimumPlan(requiredPlan = 'free') {
  if (isSuperAdmin()) return true;
  const current = getCurrentPlan();
  return getHierarchyLevel(current) >= getHierarchyLevel(requiredPlan);
}

export function isFeatureEnabled(featureKey) {
  if (isSuperAdmin()) return true;

  const rule = FEATURE_RULES[featureKey];
  if (!rule) return true;

  const hasPlan = hasMinimumPlan(rule.minPlan);
  const moduleMap = getModuleMapForCurrentUser();
  const hasModule = rule.moduleKey ? Boolean(moduleMap[rule.moduleKey]) : true;

  return hasPlan && hasModule;
}

export function getFeatureLock(featureKey) {
  const rule = FEATURE_RULES[featureKey];

  if (!rule || isSuperAdmin()) {
    return {
      locked: false,
      reason: '',
      minPlan: rule?.minPlan || 'free',
      moduleKey: rule?.moduleKey || null,
      currentPlan: getCurrentPlan(),
    };
  }

  const currentPlan = getCurrentPlan();
  const hasPlan = hasMinimumPlan(rule.minPlan);
  const moduleMap = getModuleMapForCurrentUser();
  const hasModule = rule.moduleKey ? Boolean(moduleMap[rule.moduleKey]) : true;

  if (hasPlan && hasModule) {
    return {
      locked: false,
      reason: '',
      minPlan: rule.minPlan,
      moduleKey: rule.moduleKey,
      currentPlan,
    };
  }

  const requiredPlan = getPlan(rule.minPlan);
  let reason = '';

  if (!hasPlan) {
    reason = `Disponível a partir do ${requiredPlan.label}.`;
  } else if (!hasModule) {
    reason = 'Este módulo ainda não está liberado para esta conta.';
  }

  return {
    locked: true,
    reason,
    minPlan: rule.minPlan,
    moduleKey: rule.moduleKey,
    currentPlan,
  };
}

export function canAccessView(viewKey) {
  return isFeatureEnabled(viewKey);
}

export function listLockedFeatures(featureKeys = []) {
  return featureKeys
    .map((key) => ({ key, ...getFeatureLock(key) }))
    .filter((item) => item.locked);
}

export function getUpgradeCallout(featureKey) {
  const lock = getFeatureLock(featureKey);

  if (!lock.locked) return null;

  const trigger = getUpgradeTrigger(featureKey);
  const targetPlanKey = trigger?.minPlan || lock.minPlan;
  const plan = getPlan(targetPlanKey);

  return {
    title: trigger?.title || `Disponível no ${plan.label}`,
    description: trigger?.description || lock.reason || 'Este recurso está disponível em um plano superior.',
    value: trigger?.value || 'Você pode visualizar o recurso agora e desbloquear quando fizer sentido para sua rotina.',
    ctaLabel: plan.comingSoon ? 'Entrar na lista do Premium' : `Conhecer ${plan.label}`,
    featureKey,
    minPlan: targetPlanKey,
    plan,
  };
}

export function getResourceCount(type) {
  const state = Store.getState();

  const resourceMap = {
    materials: state.stock,
    presets: state.productPresets,
    quotes: state.quotes,
    customers: state.customers,
    orders: state.orders,
  };

  const value = resourceMap[type];
  return Array.isArray(value) ? value.length : 0;
}

export function getResourceQuota(type) {
  const currentPlan = getCurrentPlan();
  const used = getResourceCount(type);
  const limit = getResourceLimit(currentPlan, type);
  const unlimited = isSuperAdmin() || !Number.isFinite(limit) || limit >= 9999;
  const remaining = unlimited ? Infinity : Math.max(0, limit - used);

  return {
    type,
    label: getResourceLabel(type),
    plan: getCurrentPlanDetails(),
    used,
    limit,
    remaining,
    unlimited,
    reached: !unlimited && used >= limit,
    nextPlan: getNextPlan(currentPlan),
  };
}

export function canCreateResource(type) {
  if (isSuperAdmin()) return true;
  return !getResourceQuota(type).reached;
}

export function getResourceLimitMessage(type) {
  const quota = getResourceQuota(type);

  if (!quota.reached) {
    if (quota.unlimited) return '';
    return `Você está usando ${quota.used} de ${quota.limit} ${quota.label} no ${quota.plan.label}.`;
  }

  return `Você atingiu o limite de ${quota.limit} ${quota.label} do ${quota.plan.label}. Para continuar criando, faça upgrade para o ${quota.nextPlan.label} (${quota.nextPlan.priceLabel}).`;
}

export function getUpgradeTargetForResource(type) {
  const quota = getResourceQuota(type);
  return quota.nextPlan || getPlan('essencial');
}

export function openUpgradeModal({
  title = 'Recurso bloqueado pelo plano',
  description = 'Faça upgrade para continuar usando este recurso.',
  planKey = null,
  resourceType = null,
  ctaLabel = 'Ver planos',
  secondaryLabel = 'Agora não',
  value = '',
} = {}) {
  const existing = document.querySelector('[data-upgrade-modal="true"]');
  if (existing) existing.remove();

  const quota = resourceType ? getResourceQuota(resourceType) : null;
  const plan = planKey ? getPlan(planKey) : (quota?.nextPlan || getPlan('essencial'));
  const current = getCurrentPlanDetails();
  const reason = resourceType ? getResourceLimitMessage(resourceType) : description;
  const softValue = value || (!resourceType && plan?.description ? plan.description : '');
  const features = (plan.features || []).slice(0, 5).map((feature) => `
    <div style="display:flex;gap:.5rem;align-items:flex-start;">
      <span style="color:var(--brand-primary,#CD6839);font-weight:900;">✓</span>
      <span>${feature}</span>
    </div>
  `).join('');

  const overlay = document.createElement('div');
  overlay.setAttribute('data-upgrade-modal', 'true');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:1rem;background:rgba(20,20,20,.48);backdrop-filter:blur(8px);';
  overlay.innerHTML = `
    <div role="dialog" aria-modal="true" aria-label="Upgrade de plano" style="width:min(560px,100%);max-height:92vh;overflow:auto;background:#fff;border-radius:2rem;box-shadow:0 30px 90px rgba(0,0,0,.24);border:1px solid rgba(255,255,255,.7);">
      <div style="padding:1.35rem 1.35rem 1rem;background:linear-gradient(135deg,#FDF8F3 0%,#fff 65%,#F7ECE4 100%);border-bottom:1px solid rgba(0,0,0,.06);display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;">
        <div>
          <p style="margin:0 0 .45rem;font-size:.58rem;font-weight:900;text-transform:uppercase;letter-spacing:.22em;color:var(--brand-green,#8C9F80);">Upgrade natural</p>
          <h2 style="margin:0;font-family:'Playfair Display',serif;font-size:1.75rem;line-height:1.05;color:var(--brand-dark,#333);">${title}</h2>
        </div>
        <button type="button" data-close-upgrade-modal style="width:2.55rem;height:2.55rem;border-radius:1rem;border:1px solid rgba(0,0,0,.08);background:#fff;cursor:pointer;font-weight:900;font-size:1.2rem;">×</button>
      </div>
      <div style="padding:1.35rem;display:grid;gap:1rem;">
        <div style="border-radius:1.35rem;background:rgba(205,104,57,.07);border:1px solid rgba(205,104,57,.16);padding:1rem;">
          <p style="margin:0 0 ${softValue ? '.55rem' : '0'};font-size:.9rem;line-height:1.65;color:rgba(51,51,51,.78);">${reason}</p>
          ${softValue ? `<p style="margin:0;font-size:.82rem;line-height:1.55;color:rgba(51,51,51,.62);"><strong style="color:#333;">Por que isso importa:</strong> ${softValue}</p>` : ''}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem;">
          <div style="border-radius:1.2rem;background:#FDF8F3;border:1px solid rgba(0,0,0,.06);padding:.9rem;">
            <p style="margin:0 0 .25rem;font-size:.58rem;font-weight:900;text-transform:uppercase;letter-spacing:.16em;color:rgba(51,51,51,.42);">Plano atual</p>
            <strong style="font-size:1rem;color:#333;">${current.label}</strong>
          </div>
          <div style="border-radius:1.2rem;background:#333;color:#fff;border:1px solid #333;padding:.9rem;">
            <p style="margin:0 0 .25rem;font-size:.58rem;font-weight:900;text-transform:uppercase;letter-spacing:.16em;color:rgba(255,255,255,.5);">Recomendado</p>
            <strong style="font-size:1rem;">${plan.name} • ${plan.priceLabel}</strong>
          </div>
        </div>
        <div style="border-radius:1.35rem;border:1px solid rgba(0,0,0,.06);padding:1rem;">
          <p style="margin:0 0 .65rem;font-weight:900;color:#333;">Ao fazer upgrade você destrava:</p>
          <div style="display:grid;gap:.45rem;font-size:.83rem;line-height:1.5;color:rgba(51,51,51,.72);">${features}</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem;">
          <button type="button" data-close-upgrade-modal style="border-radius:1rem;border:1px solid rgba(0,0,0,.1);background:#fff;padding:.9rem 1rem;font-weight:900;color:#333;cursor:pointer;">${secondaryLabel}</button>
          <button type="button" data-open-premium style="border-radius:1rem;border:none;background:var(--brand-primary,#CD6839);padding:.9rem 1rem;font-weight:900;color:#fff;cursor:pointer;box-shadow:0 12px 24px rgba(205,104,57,.22);">${ctaLabel}</button>
        </div>
      </div>
    </div>
  `;

  const close = () => overlay.remove();
  overlay.querySelectorAll('[data-close-upgrade-modal]').forEach((button) => button.addEventListener('click', close));
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });
  overlay.querySelector('[data-open-premium]')?.addEventListener('click', () => {
    close();
    Store.setCurrentView?.('premium');
    window.GestaoApp?.renderCurrentView?.();
  });
  document.body.appendChild(overlay);
  return overlay;
}

export function openResourceLimitModal(type) {
  const quota = getResourceQuota(type);
  return openUpgradeModal({
    title: `Limite de ${quota.label} atingido`,
    description: getResourceLimitMessage(type),
    planKey: quota.nextPlan?.key || 'essencial',
    resourceType: type,
    ctaLabel: `Ver ${quota.nextPlan?.name || 'planos'}`,
  });
}

export function openFeatureUpgradeModal(featureKey) {
  const callout = getUpgradeCallout(featureKey);
  return openUpgradeModal({
    title: callout?.title || 'Recurso disponível em plano superior',
    description: callout?.description || 'Este recurso aparece aqui para você entender o valor antes de fazer upgrade.',
    value: callout?.value || '',
    planKey: callout?.minPlan || 'profissional',
    ctaLabel: callout?.ctaLabel || 'Ver planos',
  });
}

export function setUserPlan(plan, modules = null) {
  const normalized = normalizePlanKey(plan);
  const planModules = getPlanModules(normalized);
  Store.setPlan(normalized, modules || planModules);
  return Store.getUser();
}

export { FEATURE_RULES, PLAN_HIERARCHY, getPlansList };
