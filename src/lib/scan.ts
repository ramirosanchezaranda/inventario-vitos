/**
 * Scanner = teclado. Acumulamos caracteres y cerramos al Enter.
 * parseScan: placeholder hasta tener 3 lecturas reales del ticket.
 */
export type ParsedScan = {
  raw: string;
  barcode: string;
  weightKg: number | null;
  plu: string | null;
};

export function parseScan(rawInput: string): ParsedScan {
  const raw = rawInput.trim();
  const barcode = raw.replace(/\s+/g, "");

  // Heurística temporal:
  // Muchos tickets de balanza incluyen peso dentro del barcode.
  // Como aún no conocemos el formato real de KRETZ+config, dejamos un guess suave.
  let weightKg: number | null = null;

  // Guess: últimos 4 dígitos = gramos (ej 2545 => 2.545kg)
  if (/^\d{6,}$/.test(barcode)) {
    const last4 = barcode.slice(-4);
    const grams = Number(last4);
    if (!Number.isNaN(grams) && grams > 0 && grams < 9999) {
      const guess = grams / 1000;
      if (guess > 0 && guess < 20) weightKg = guess;
    }
  }

  return { raw, barcode, weightKg, plu: null };
}

export function shouldIgnoreKeyEvent(e: KeyboardEvent) {
  const el = document.activeElement;
  const tag = (el?.tagName || "").toLowerCase();
  return tag === "input" || tag === "textarea";
}
