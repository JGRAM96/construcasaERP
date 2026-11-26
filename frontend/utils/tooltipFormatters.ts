export function tooltipCurrency(value: unknown) {
  if (typeof value === "number") {
    return `$${value.toLocaleString()}`;
  }
  return value ?? "";
}

export function tooltipDays(value: unknown) {
  if (typeof value === "number") {
    return `${value} días`;
  }
  return value ?? "";
}
