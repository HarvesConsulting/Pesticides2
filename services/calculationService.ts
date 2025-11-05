function formatAmount(value: number, unit: string): string {
    if (unit.toLowerCase() === 'г' && value >= 1000) {
        return `${(value / 1000).toFixed(2)} кг`;
    }
    if (unit.toLowerCase() === 'мл' && value >= 1000) {
        return `${(value / 1000).toFixed(2)} л`;
    }
    return `${value.toFixed(1)} ${unit}`;
}

export function calculateAmountForArea(rateString: string, area: number, plotType: 'home' | 'field'): string {
    if (!rateString || !area || area <= 0) return '-';

    // Normalize comma to dot for decimal conversion
    const normalizedRate = rateString.replace(',', '.');

    // Case 1: Field calculations (per hectare)
    if (plotType === 'field') {
        const match = normalizedRate.match(/([\d.]+)\s*(л|кг|г)\/га/i);
        if (match) {
            const value = parseFloat(match[1]);
            const unit = match[2];
            const total = value * area;
            // Use formatAmount to handle potential unit conversion (e.g., g to kg)
            return formatAmount(total, unit);
        }
        return 'Н/Д'; // Not available/parsable
    }

    // Case 2: Home calculations (per sotka)
    // Assumption: 1 sotka (100m^2) requires 10L of water solution for spraying.
    const waterPerSotka = 10; 

    // Match format: "X unit / Y L" (e.g., "5 г/10л", "15 мл/1л")
    let match = normalizedRate.match(/([\d.]+)\s*(мл|г)\/([\d.]+)\s*л/i);
    if (match) {
        const value = parseFloat(match[1]);
        const unit = match[2];
        const perLiters = parseFloat(match[3]);
        if (perLiters === 0) return 'Н/Д';
        const total = (value / perLiters) * waterPerSotka * area;
        return formatAmount(total, unit);
    }
    
    // Match format: "X unit / sotka" (e.g., "15 мл/сотку")
    match = normalizedRate.match(/([\d.]+)\s*(мл|г)\/сотку/i);
    if (match) {
        const value = parseFloat(match[1]);
        const unit = match[2];
        const total = value * area;
        return formatAmount(total, unit);
    }
    
    // Match format: "X ml / 1L" (e.g., "4мл/1л")
    match = normalizedRate.match(/([\d.]+)\s*(мл|г)\/1л/i);
    if (match) {
        const value = parseFloat(match[1]);
        const unit = match[2];
        const total = value * waterPerSotka * area;
        return formatAmount(total, unit);
    }

    return 'Н/Д'; // Not available/parsable
}
