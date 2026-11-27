import { Language } from '../contexts/LanguageContext';

export function formatAmount(value: number, unit: string, lang: Language): string {
    const units = {
        uk: { g: 'г', kg: 'кг', ml: 'мл', l: 'л' },
        en: { g: 'g', kg: 'kg', ml: 'ml', l: 'l' },
        fr: { g: 'g', kg: 'kg', ml: 'ml', l: 'l' },
        es: { g: 'g', kg: 'kg', ml: 'ml', l: 'l' },
        pt: { g: 'g', kg: 'kg', ml: 'ml', l: 'l' },
        kk: { g: 'г', kg: 'кг', ml: 'мл', l: 'л' },
        sw: { g: 'g', kg: 'kg', ml: 'ml', l: 'l' },
    };
    const currentUnits = units[lang];
    const standardUnit = unit.toLowerCase();

    if (standardUnit === 'g' && value >= 1000) {
        return `${(value / 1000).toLocaleString(lang, { minimumFractionDigits: 2, maximumFractionDigits: 3 })} ${currentUnits.kg}`;
    }
    if (standardUnit === 'ml' && value >= 1000) {
        return `${(value / 1000).toLocaleString(lang, { minimumFractionDigits: 2, maximumFractionDigits: 3 })} ${currentUnits.l}`;
    }
    
    let displayUnit;
    switch(standardUnit) {
        case 'g': displayUnit = currentUnits.g; break;
        case 'kg': displayUnit = currentUnits.kg; break;
        case 'ml': displayUnit = currentUnits.ml; break;
        case 'l': displayUnit = currentUnits.l; break;
        default: displayUnit = unit;
    }

    const formattingOptions: Intl.NumberFormatOptions = {};
    if (value !== 0 && value < 1) {
        // Use enough precision for small numbers. e.g. 0.125
        formattingOptions.minimumFractionDigits = 2;
        formattingOptions.maximumFractionDigits = 3;
    } else {
        // For numbers >= 1, show up to 2 decimal places, but don't force them for integers.
        formattingOptions.minimumFractionDigits = 0;
        formattingOptions.maximumFractionDigits = 2;
    }

    return `${value.toLocaleString(lang, formattingOptions)} ${displayUnit}`;
}

function getNotAvailableMessage(lang: Language): string {
    switch(lang) {
        case 'en': return 'N/A';
        case 'fr': return 'N/D';
        case 'es': return 'N/D';
        case 'pt': return 'N/D';
        case 'kk': return 'Қ/Ж';
        case 'sw': return 'H/P';
        case 'uk':
        default:
            return 'Н/Д';
    }
}

export function getNumericAmountForArea(rateString: string, area: number, plotType: 'home' | 'field'): { value: number; unit: string } | null {
    if (!rateString || !area || area <= 0) return null;

    const normalizedRate = rateString.replace(/,/g, '.');

    if (plotType === 'field') {
        const match = normalizedRate.match(/(\d+(?:\.\d+)?)(?:\s*[-–—]\s*(\d+(?:\.\d+)?))?\s*(л|кг|г|мл)\s*\/\s*(?:га|ga)/i);
        if (match) {
            const low = parseFloat(match[1]);
            const high = match[2] ? parseFloat(match[2]) : low;
            const value = Number.isFinite(high) ? high : low;
            const unitRaw = match[3].toLowerCase();
            const total = value * area;
            
            let unitStandard = '';
            if (unitRaw === 'л') unitStandard = 'l';
            else if (unitRaw === 'мл') unitStandard = 'ml';
            else if (unitRaw === 'кг') unitStandard = 'kg';
            else if (unitRaw === 'г') unitStandard = 'g';

            return { value: total, unit: unitStandard };
        }
        return null;
    }

    const waterPerSotka = 10; 
    
    let match = normalizedRate.match(/([\d.]+)\s*(мл|г)\s*\/\s*([\d.]+)\s*л/i);
    if (match) {
        const value = parseFloat(match[1]);
        const unitRaw = match[2].toLowerCase();
        const perLiters = parseFloat(match[3]);
        if (perLiters === 0) return null;
        const total = (value / perLiters) * waterPerSotka * area;
        const unitStandard = unitRaw === 'мл' ? 'ml' : 'g';
        return { value: total, unit: unitStandard };
    }
    
    match = normalizedRate.match(/([\d.]+)\s*(мл|г)\s*\/\s*сотку/i);
    if (match) {
        const value = parseFloat(match[1]);
        const unitRaw = match[2].toLowerCase();
        const total = value * area;
        const unitStandard = unitRaw === 'мл' ? 'ml' : 'g';
        return { value: total, unit: unitStandard };
    }
    
    match = normalizedRate.match(/([\d.]+)\s*(мл|г)\s*\/\s*1л/i);
    if (match) {
        const value = parseFloat(match[1]);
        const unitRaw = match[2].toLowerCase();
        const total = value * waterPerSotka * area;
        const unitStandard = unitRaw === 'мл' ? 'ml' : 'g';
        return { value: total, unit: unitStandard };
    }

    return null;
}

export function calculateAmountForArea(rateString: string, area: number, plotType: 'home' | 'field', lang: Language): string {
    const amount = getNumericAmountForArea(rateString, area, plotType);
    if (!amount) {
        if (!rateString || !area || area <= 0) return '-';
        return getNotAvailableMessage(lang);
    }
    return formatAmount(amount.value, amount.unit, lang);
}


export function localizeRate(rateString: string | null | undefined, lang: Language): string {
    if (!rateString) return '';
    if (lang === 'uk') {
        return rateString;
    }

    return rateString
        .replace(/,/g, '.')
        .replace(/л\/га/gi, 'l/ha')
        .replace(/кг\/га/gi, 'kg/ha')
        .replace(/г\/га/gi, 'g/ha')
        .replace(/мл\/сотку/gi, 'ml/are')
        .replace(/г\/сотку/gi, 'g/are')
        .replace(/мл\/10л/gi, 'ml/10l')
        .replace(/г\/10л/gi, 'g/10l')
        .replace(/мл\/1л/gi, 'ml/1l')
        .replace(/г\/1л/gi, 'g/1l');
}