export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function formatINRNoSymbol(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return safe.toLocaleString('en-IN');
}

export function sanitizeId(raw: string, fallback = 'item'): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 100);
  return cleaned || fallback;
}

export function formatDisplayDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (cell: string | number) => {
    const text = String(cell ?? '');
    if (/[",\n]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function recomputeBillLine(
  item: {
    category: string;
    billed: number;
    nonPayableDeduction: number;
    exemptFromRatio: boolean;
  },
  roomRatio: number,
): { deducted: number; admissible: number; reason: string } {
  const billed = Math.max(0, Number(item.billed) || 0);
  const nonPayable = Math.min(billed, Math.max(0, Number(item.nonPayableDeduction) || 0));

  if (item.category === 'Room') {
    const roomDed = roomRatio < 1 ? Math.round(billed * (1 - roomRatio)) : 0;
    const totalDed = Math.min(billed, Math.max(roomDed, nonPayable));
    return {
      deducted: totalDed,
      admissible: Math.max(0, billed - totalDed),
      reason: roomRatio < 1 ? `Room rent above daily limit (${roomRatio.toFixed(4)})` : 'Within eligible room limit',
    };
  }

  if (item.exemptFromRatio) {
    return {
      deducted: nonPayable,
      admissible: Math.max(0, billed - nonPayable),
      reason: nonPayable > 0 ? 'Non-Payable List (#14, #28)' : 'Exempt from room ratio',
    };
  }

  const ratioDed = roomRatio < 1 ? Math.round((billed - nonPayable) * (1 - roomRatio)) : 0;
  const totalDed = Math.min(billed, nonPayable + ratioDed);
  return {
    deducted: totalDed,
    admissible: Math.max(0, billed - totalDed),
    reason:
      roomRatio < 1
        ? `Proportionate (${roomRatio.toFixed(4)})${nonPayable > 0 ? ' + Non-Payable' : ''}`
        : nonPayable > 0
          ? 'Non-Payable deduction'
          : '100% admissible',
  };
}
