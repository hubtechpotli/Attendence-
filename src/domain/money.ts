/** Money is integer paise everywhere. These are the only places it becomes text or is read from text. */
export function formatPaise(paise: number, opts: { decimals?: boolean } = {}): string {
  const showDecimals = opts.decimals ?? paise % 100 !== 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(paise / 100);
}

export function rupeesToPaise(rupees: number | string): number {
  return Math.round(Number(rupees) * 100);
}
