function formatAmount(value: number, unit: string, lang: 'uk' | 'en'): string {
    const units = {
        uk: { g: 'г', kg: 'кг', ml: 'мл', l: 'л' },
        en: { g: 'g', kg: 'kg', ml: 'ml', l: 'l' }
    };
    const currentUnits = units[lang];

    if (unit.toLowerCase() === 'г' && value >= 1000) {
        return `${(value / 1000).toFixed(2)} ${currentUnits.kg}`;
    }
    if (unit.toLowerCase() === 'мл' && value >= 1000) {
        return `${(value / 1000).toFixed(2)} ${currentUnits.l}`;
    }
    const displayUnit = unit.toLowerCase() === 'г' ? currentUnits.g : unit.toLowerCase() === 'мл' ? currentUnits.ml : unit;
    return `${value.toFixed(1)} ${displayUnit}`;
}

export function calculateAmountForArea(rateString: string, area: number, plotType: 'home' | 'field', lang: 'uk' | 'en'): string {
    if (!rateString || !area || area <= 0) return '-';
    const notAvailable = lang === 'en' ? 'N/A' : 'Н/Д';

    const normalizedRate = rateString.replace(',', '.');

    if (plotType === 'field') {
        const match = normalizedRate.match(/([\d.]+)\s*(л|кг|г)\/га/i);
        if (match) {
            const value = parseFloat(match[1]);
            const unit = match[2];
            const total = value * area;
            const displayUnit = unit.toLowerCase() === 'л' ? (lang === 'en' ? 'l' : 'л') : (lang === 'en' ? 'kg' : 'кг');
            return formatAmount(total, displayUnit, lang);
        }
        return notAvailable;
    }

    const waterPerSotka = 10; 
    
    let match = normalizedRate.match(/([\d.]+)\s*(мл|г)\/([\d.]+)\s*л/i);
    if (match) {
        const value = parseFloat(match[1]);
        const unit = match[2];
        const perLiters = parseFloat(match[3]);
        if (perLiters === 0) return notAvailable;
        const total = (value / perLiters) * waterPerSotka * area;
        return formatAmount(total, unit, lang);
    }
    
    match = normalizedRate.match(/([\d.]+)\s*(мл|г)\/сотку/i);
    if (match) {
        const value = parseFloat(match[1]);
        const unit = match[2];
        const total = value * area;
        return formatAmount(total, unit, lang);
    }
    
    match = normalizedRate.match(/([\d.]+)\s*(мл|г)\/1л/i);
    if (match) {
        const value = parseFloat(match[1]);
        const unit = match[2];
        const total = value * waterPerSotka * area;
        return formatAmount(total, unit, lang);
    }

    return notAvailable;
}
