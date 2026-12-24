export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

/** "March 2026" */
export const monthName = (period: { month: number; year: number }) => `${MONTHS[period.month - 1]} ${period.year}`;
