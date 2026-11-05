export const formatReportMonth = (value: string) => {
  if (!/^\d{4}-\d{2}$/.test(value)) return value;
  const [year, month] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, 1))).toUpperCase();
};

export const currentReportMonth = () => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  const year = parts.find(part => part.type === 'year')?.value || String(new Date().getFullYear());
  const month = parts.find(part => part.type === 'month')?.value || '01';
  return `${year}-${month}`;
};

export const reportMonthOptions = (selected?: string) => {
  const [year, month] = currentReportMonth().split('-').map(Number);
  const months = Array.from({ length: 25 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - 12 + index, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  });
  if (selected && !months.includes(selected)) months.push(selected);
  return months.sort().reverse();
};

export const currentReportTheme = () => {
  const surface = document.querySelector<HTMLElement>('[data-theme-surface-level]');
  const target = surface?.closest<HTMLElement>('[data-theme-scope]') || document.documentElement;
  const style = getComputedStyle(target);
  return {
    primary: style.getPropertyValue('--theme-button').trim(),
    accent: style.getPropertyValue('--theme-accent').trim(),
    surface: style.getPropertyValue('--theme-canvas-color').trim(),
    surface2: style.getPropertyValue('--theme-surface-2').trim(),
    surface3: style.getPropertyValue('--theme-surface-3').trim(),
    card: style.getPropertyValue('--theme-surface-1').trim(),
    cardText: style.getPropertyValue('--theme-surface-text-1').trim(),
    text: style.getPropertyValue('--theme-page-text').trim(),
    inverseText: style.getPropertyValue('--theme-button-text').trim()
  };
};
