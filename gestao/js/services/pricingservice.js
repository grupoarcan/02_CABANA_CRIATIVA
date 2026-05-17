import { toNumber } from '../ui/formatters.js';

export function calculateMonthlyHours(config = {}) {
  const workingDays = Array.isArray(config.workingDays) ? config.workingDays.length : 0;
  const hoursPerDay = Math.max(toNumber(config.hoursPerDay), 0);
  const daysInMonth = workingDays * 4.34;

  return Math.max(Math.round(daysInMonth * hoursPerDay), 1);
}

export function getPricingMode(config = {}) {
  return config.pricingMode === 'pro' ? 'pro' : 'basic';
}

export function isProfessionalPricing(config = {}) {
  return getPricingMode(config) === 'pro';
}

export function calculateHourlyRate({
  fixedCosts = [],
  equipment = [],
  team = [],
  config = {},
} = {}) {
  const totalHours = calculateMonthlyHours(config);
  const pricingMode = getPricingMode(config);
  const isPro = isProfessionalPricing(config);

  const totalFixed = fixedCosts.reduce((sum, item) => {
    return sum + toNumber(item.valor);
  }, 0);

  const rawTeam = team.reduce((sum, item) => {
    return sum + toNumber(item.valor);
  }, 0);

  const rawDepreciation = equipment.reduce((sum, item) => {
    const valor = toNumber(item.valor);
    const vidaUtilMeses = Math.max(toNumber(item.vidaUtilMeses), 1);
    return sum + valor / vidaUtilMeses;
  }, 0);

  const totalTeam = isPro ? rawTeam : 0;
  const totalDepreciation = isPro ? rawDepreciation : 0;
  const ignoredTeam = isPro ? 0 : rawTeam;
  const ignoredDepreciation = isPro ? 0 : rawDepreciation;

  const totalExpenses = totalFixed + totalTeam + totalDepreciation;
  const rate = totalExpenses / totalHours;

  return {
    rate,
    totalHours,
    pricingMode,
    isPro,
    totalFixed,
    totalTeam,
    totalDepreciation,
    totalExpenses,
    rawTeam,
    rawDepreciation,
    ignoredTeam,
    ignoredDepreciation,
  };
}

export function calculateOperationalCost(hourlyData, timeMinutes) {
  const totalFixedOperational =
    toNumber(hourlyData.totalFixed) + toNumber(hourlyData.totalDepreciation);

  const totalHours = Math.max(toNumber(hourlyData.totalHours), 1);
  const hourDecimal = Math.max(toNumber(timeMinutes), 0) / 60;

  return (totalFixedOperational / totalHours) * hourDecimal;
}

export function calculateLaborCost(hourlyData, timeMinutes) {
  const totalTeam = toNumber(hourlyData.totalTeam);
  const totalHours = Math.max(toNumber(hourlyData.totalHours), 1);
  const hourDecimal = Math.max(toNumber(timeMinutes), 0) / 60;

  return (totalTeam / totalHours) * hourDecimal;
}

function calculateRecipeMaterialCosts(recipeItems = [], printAreaPercent = 100) {
  const areaFactor = Math.max(toNumber(printAreaPercent), 0) / 100;

  let regularMaterialCost = 0;
  let inkMaterialCost = 0;

  for (const item of recipeItems) {
    const qty = Math.max(toNumber(item.qty), 0);
    const unitPrice = Math.max(toNumber(item.unitPrice), 0);
    const type = item.type || 'outro';
    const consumoPorArea = Math.max(toNumber(item.consumoPorArea), 0);

    if (type === 'tinta' && consumoPorArea > 0) {
      const tintaCost = unitPrice * consumoPorArea * areaFactor * Math.max(qty, 1);
      inkMaterialCost += tintaCost;
    } else {
      regularMaterialCost += unitPrice * qty;
    }
  }

  return {
    regularMaterialCost,
    inkMaterialCost,
    baseRecipeCost: regularMaterialCost + inkMaterialCost,
  };
}

export function applyWasteFactor(cost, wasteFactor = 1) {
  return toNumber(cost) * Math.max(toNumber(wasteFactor), 0);
}

export function calculateProfit(totalCost, profitPercent) {
  const percent = Math.max(toNumber(profitPercent), 0) / 100;
  return toNumber(totalCost) * percent;
}

export function calculateUnitPrice(finalPrice, batchSize) {
  const safeBatch = Math.max(toNumber(batchSize), 1);
  return toNumber(finalPrice) / safeBatch;
}

export function analyzePricingBreakdown(breakdown = {}) {
  const totalCost = Math.max(toNumber(breakdown.totalCost), 0);
  const materialCost = Math.max(toNumber(breakdown.materialCost), 0);
  const laborCost = Math.max(toNumber(breakdown.laborCost), 0);
  const operationalCost = Math.max(toNumber(breakdown.operationalCost), 0);
  const profitValue = Math.max(toNumber(breakdown.profitValue), 0);
  const batchSize = Math.max(toNumber(breakdown.batchSize), 1);
  const timeMinutes = Math.max(toNumber(breakdown.timeMinutes), 0);
  const pricingMode = breakdown.pricingMode || breakdown.hourlyData?.pricingMode || 'basic';
  const isPro = pricingMode === 'pro';

  const hourlyProfit = timeMinutes > 0 ? profitValue / (timeMinutes / 60) : 0;
  const marginOnCost = totalCost > 0 ? (profitValue / totalCost) * 100 : 0;

  const materialShare = totalCost > 0 ? (materialCost / totalCost) * 100 : 0;
  const laborShare = totalCost > 0 ? (laborCost / totalCost) * 100 : 0;
  const operationalShare = totalCost > 0 ? (operationalCost / totalCost) * 100 : 0;

  let dominantFactor = 'equilibrado';
  let dominantShare = materialShare;

  if (laborShare >= materialShare && laborShare >= operationalShare) {
    dominantFactor = 'tempo';
    dominantShare = laborShare;
  } else if (operationalShare >= materialShare && operationalShare >= laborShare) {
    dominantFactor = 'estrutura';
    dominantShare = operationalShare;
  } else {
    dominantFactor = 'materiais';
    dominantShare = materialShare;
  }

  let health = 'boa';
  let severity = 'success';
  let headline = 'Produto saudável.';
  let reason = 'A composição do preço está equilibrada.';
  let recommendation = 'Mantenha esse tipo de análise como referência para novos produtos.';

  if (marginOnCost < 30) {
    health = 'baixa';
    severity = 'danger';
    headline = 'A margem está baixa para sustentar o produto.';

    if (dominantFactor === 'tempo') {
      reason = 'O tempo de produção está consumindo uma parte grande do valor do produto.';
      recommendation = 'Aumente o preço, reduza etapas manuais ou teste um lote maior para diluir melhor o esforço.';
    } else if (dominantFactor === 'estrutura') {
      reason = 'O peso da estrutura do negócio está alto para esse cálculo.';
      recommendation = 'Simule uma quantidade maior ou revise se esse produto precisa de um preço mínimo de pedido.';
    } else {
      reason = 'Os materiais estão pesando muito dentro do custo total.';
      recommendation = 'Revise insumos, fornecedores, perdas ou aumente a margem para proteger o lucro.';
    }
  } else if (marginOnCost < 70) {
    health = 'media';
    severity = 'warning';
    headline = 'Lucro moderado.';
    reason = `O produto está viável, mas o fator que mais pesa hoje é ${dominantFactor}.`;
    recommendation = 'Teste pequeno aumento de preço, ganho de produtividade ou lote maior para melhorar o retorno.';
  } else {
    health = 'alta';
    severity = 'success';
    headline = 'Produto altamente lucrativo.';
    reason = 'A margem está forte em relação ao custo real total.';
    recommendation = 'Esse produto pode ser bom para divulgar, criar combos ou usar como referência de rentabilidade.';
  }

  if (totalCost <= 0) {
    health = 'baixa';
    severity = 'danger';
    headline = 'Ainda falta informação para precificar com segurança.';
    reason = 'O custo real está zerado ou incompleto.';
    recommendation = 'Adicione ao menos um insumo, tempo de produção e revise a configuração do negócio.';
  }

  if (batchSize <= 1 && operationalShare > 20) {
    recommendation = 'Como o lote está pequeno, tente simular mais unidades para diluir melhor estrutura e tempo.';
  }

  if (hourlyProfit > 0 && hourlyProfit < toNumber(breakdown.hourlyData?.rate || 0)) {
    headline = 'Seu ganho por hora está abaixo do ideal.';
    reason = 'Mesmo com lucro positivo, o retorno por hora ainda não supera bem o custo da sua operação.';
    recommendation = 'Considere aumentar a margem, elevar o lote ou reduzir tempo de execução.';
    health = 'baixa';
    severity = 'danger';
  }

  const warnings = [];

  if (!isPro && (toNumber(breakdown.hourlyData?.ignoredTeam) > 0 || toNumber(breakdown.hourlyData?.ignoredDepreciation) > 0)) {
    warnings.push({
      type: 'pricing-mode',
      title: 'Pró-labore e depreciação não entraram no preço.',
      text: 'No modo básico, esses valores ficam fora do custo obrigatório. Use o modo profissional para separar salário, estrutura e lucro.',
    });
  }

  if (isPro) {
    warnings.push({
      type: 'professional-mode',
      title: 'Modo profissional ativo.',
      text: 'Este preço considera seu trabalho, equipe e desgaste dos equipamentos como custo real do negócio.',
    });
  }

  if (timeMinutes >= 60 && marginOnCost < 70) {
    warnings.push({
      type: 'time',
      title: 'Produto com tempo alto.',
      text: 'Produtos demorados precisam de preço mais protegido ou processo mais enxuto para não virar trabalho mal pago.',
    });
  }

  if (materialShare > 65) {
    warnings.push({
      type: 'materials',
      title: 'Materiais pesando muito.',
      text: 'Quando insumos dominam o custo, pequenas perdas ou aumentos de fornecedor derrubam o lucro rapidamente.',
    });
  }

  return {
    health,
    severity,
    headline,
    reason,
    recommendation,
    dominantFactor,
    dominantShare,
    marginOnCost,
    hourlyProfit,
    materialShare,
    laborShare,
    operationalShare,
    pricingMode,
    isPro,
    warnings,
  };
}

export function buildPricingBreakdown({
  recipeItems = [],
  fixedCosts = [],
  equipment = [],
  team = [],
  config = {},
  timeMinutes = 0,
  batchSize = 1,
  profitPercent = 0,
  printAreaPercent = 100,
} = {}) {
  const hourlyData = calculateHourlyRate({
    fixedCosts,
    equipment,
    team,
    config,
  });

  const wasteFactor = toNumber(config.wasteFactor || 1);

  const recipeCosts = calculateRecipeMaterialCosts(recipeItems, printAreaPercent);
  const regularMaterialCostWithWaste = applyWasteFactor(recipeCosts.regularMaterialCost, wasteFactor);
  const inkMaterialCost = recipeCosts.inkMaterialCost;

  const materialCost = regularMaterialCostWithWaste + inkMaterialCost;
  const laborCost = calculateLaborCost(hourlyData, timeMinutes);
  const operationalCost = calculateOperationalCost(hourlyData, timeMinutes);

  const totalCost = materialCost + laborCost + operationalCost;
  const profitValue = calculateProfit(totalCost, profitPercent);
  const finalPrice = totalCost + profitValue;
  const unitPrice = calculateUnitPrice(finalPrice, batchSize);

  const breakdown = {
    recipeItems,
    hourlyData,
    pricingMode: hourlyData.pricingMode,
    isProfessionalMode: hourlyData.isPro,
    wasteFactor,
    printAreaPercent: Math.max(toNumber(printAreaPercent), 0),
    baseRecipeCost: recipeCosts.baseRecipeCost,
    regularMaterialCost: recipeCosts.regularMaterialCost,
    regularMaterialCostWithWaste,
    inkMaterialCost,
    materialCost,
    laborCost,
    operationalCost,
    totalCost,
    profitPercent: toNumber(profitPercent),
    profitValue,
    finalPrice,
    unitPrice,
    batchSize: Math.max(toNumber(batchSize), 1),
    timeMinutes: Math.max(toNumber(timeMinutes), 0),
  };

  return {
    ...breakdown,
    analysis: analyzePricingBreakdown(breakdown),
  };
}

export function buildPricingModeComparison(params = {}) {
  const config = params.config || {};

  const basic = buildPricingBreakdown({
    ...params,
    config: {
      ...config,
      pricingMode: 'basic',
    },
  });

  const pro = buildPricingBreakdown({
    ...params,
    config: {
      ...config,
      pricingMode: 'pro',
    },
  });

  return {
    basic,
    pro,
    difference: pro.finalPrice - basic.finalPrice,
    percentDifference: basic.finalPrice > 0 ? ((pro.finalPrice - basic.finalPrice) / basic.finalPrice) * 100 : 0,
  };
}
