export type PriceLabel = 'BELOW MARKET' | 'FAIR PRICE' | 'ABOVE AVERAGE' | 'NOT ENOUGH DATA';

export function priceAssessment(rent: number, comparableRents: number[]): { label: PriceLabel; averageRent: number | null; ratio: number | null; disclaimer: string } {
  const disclaimer = 'An estimate based on Betoch listings, not an official market price.';
  if (comparableRents.length < 3) return { label: 'NOT ENOUGH DATA', averageRent: null, ratio: null, disclaimer };
  const averageRent = comparableRents.reduce((sum, value) => sum + value, 0) / comparableRents.length;
  const ratio = rent / averageRent;
  const label: PriceLabel = ratio < 0.9 ? 'BELOW MARKET' : ratio <= 1.1 ? 'FAIR PRICE' : 'ABOVE AVERAGE';
  return { label, averageRent: Math.round(averageRent), ratio: Number(ratio.toFixed(2)), disclaimer };
}
