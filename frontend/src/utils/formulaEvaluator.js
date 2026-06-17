/**
 * DataSheet Formula Evaluator
 * Supports simple formulas starting with '=':
 * - Cell references: =A1
 * - Range functions: =SUM(A1:B3), =AVERAGE(A1:B3), =COUNT(A1:B3), =MIN(A1:B3), =MAX(A1:B3)
 * - Basic arithmetic: =A1+B2, =A1*10, =A1-B2, =A1/2
 */

// Helper to convert column letter to index (A -> 0, B -> 1, Z -> 25, AA -> 26)
export function colLetterToIndex(letter) {
  let index = 0;
  for (let i = 0; i < letter.length; i++) {
    index = index * 26 + (letter.charCodeAt(i) - 64);
  }
  return index - 1;
}

// Helper to convert column index to letter (0 -> A, 1 -> B)
export function colIndexToLetter(index) {
  let letter = '';
  while (index >= 0) {
    letter = String.fromCharCode((index % 26) + 65) + letter;
    index = Math.floor(index / 26) - 1;
  }
  return letter;
}

// Parse a single cell ref like "A1" into { col: "A", rowIdx: 0 }
export function parseCellRef(ref) {
  const match = ref.toUpperCase().match(/^([A-Z]+)(\d+)$/);
  if (!match) return null;
  return {
    col: match[1],
    rowIdx: parseInt(match[2], 10) - 1,
  };
}

// Get all cell coordinates in a range (e.g., "A1:B3")
export function getRangeCells(rangeStr) {
  const parts = rangeStr.split(':');
  if (parts.length !== 2) return [];

  const start = parseCellRef(parts[0]);
  const end = parseCellRef(parts[1]);
  if (!start || !end) return [];

  const startColIdx = colLetterToIndex(start.col);
  const endColIdx = colLetterToIndex(end.col);
  const minColIdx = Math.min(startColIdx, endColIdx);
  const maxColIdx = Math.max(startColIdx, endColIdx);

  const minRowIdx = Math.min(start.rowIdx, end.rowIdx);
  const maxRowIdx = Math.max(start.rowIdx, end.rowIdx);

  const cells = [];
  for (let c = minColIdx; c <= maxColIdx; c++) {
    const colLetter = colIndexToLetter(c);
    for (let r = minRowIdx; r <= maxRowIdx; r++) {
      cells.push({ col: colLetter, rowIdx: r });
    }
  }
  return cells;
}

// Safe evaluation of basic math expressions containing numbers and operators (+, -, *, /, (, ))
function safeEvalMath(expr) {
  // Sanitize: allow only numbers, operators, decimals, and spaces
  const sanitized = expr.replace(/[^0-9+\-*/().\s]/g, '');
  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function(`return (${sanitized});`);
    const val = fn();
    return typeof val === 'number' && !isNaN(val) ? val : '#VALUE!';
  } catch {
    return '#ERROR!';
  }
}

/**
 * Main evaluation function
 * @param {string} valRaw The cell's raw formula or plain value
 * @param {Array} rowData The full grid row data
 * @param {Set} visiting Tracks visited cells to prevent infinite circular reference loops
 */
export function evaluateCell(valRaw, rowData, visiting = new Set()) {
  if (typeof valRaw !== 'string' || !valRaw.startsWith('=')) {
    return valRaw; // Return plain values directly
  }

  const formula = valRaw.substring(1).trim();
  if (!formula) return '';

  // 1. Function evaluation (e.g. SUM(A1:B3))
  const funcMatch = formula.match(/^([A-Z]+)\((.+)\)$/i);
  if (funcMatch) {
    const funcName = funcMatch[1].toUpperCase();
    const argStr = funcMatch[2].trim();

    let cellCoords = [];
    if (argStr.includes(':')) {
      // Range: A1:B3
      cellCoords = getRangeCells(argStr);
    } else {
      // Comma-separated list: A1,B2,C3
      const refs = argStr.split(',');
      refs.forEach((ref) => {
        const coord = parseCellRef(ref.trim());
        if (coord) cellCoords.push(coord);
      });
    }

    // Resolve values for each coordinate
    const values = cellCoords.map((coord) => {
      // Generate cell key to detect circular reference
      const key = `${coord.col}${coord.rowIdx}`;
      if (visiting.has(key)) return 0; // Prevent circular evaluation

      const row = rowData[coord.rowIdx];
      const rawVal = row ? row[coord.col] : '';

      visiting.add(key);
      const evaluated = evaluateCell(rawVal, rowData, visiting);
      visiting.delete(key);

      const num = Number(evaluated);
      return isNaN(num) ? 0 : num;
    });

    switch (funcName) {
      case 'SUM':
        return values.reduce((sum, v) => sum + v, 0);
      case 'AVERAGE':
        return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;
      case 'COUNT':
        return values.length;
      case 'MIN':
        return values.length ? Math.min(...values) : 0;
      case 'MAX':
        return values.length ? Math.max(...values) : 0;
      default:
        return '#NAME?';
    }
  }

  // 2. Arithmetic and Cell reference replacement (e.g., A1+B2, A1*10)
  // Regex to find all cell references (e.g., A1, B12, AB34)
  const cellRefRegex = /\b([A-Z]+)(\d+)\b/gi;
  let hasReferences = false;
  let resolvedExpr = formula;
  let match;

  // We find matches manually to resolve them
  const matches = [...formula.matchAll(cellRefRegex)];
  
  // Sort matches from right-to-left to safely replace characters without shifting offsets
  matches.reverse().forEach((m) => {
    hasReferences = true;
    const ref = m[0];
    const col = m[1].toUpperCase();
    const rowIdx = parseInt(m[2], 10) - 1;

    const key = `${col}${rowIdx}`;
    let cellValNum = 0;

    if (!visiting.has(key)) {
      const row = rowData[rowIdx];
      const rawVal = row ? row[col] : '';

      visiting.add(key);
      const evaluated = evaluateCell(rawVal, rowData, visiting);
      visiting.delete(key);

      const num = Number(evaluated);
      cellValNum = isNaN(num) ? 0 : num;
    }

    // Replace the reference with the numerical value
    const startIdx = m.index;
    const endIdx = startIdx + ref.length;
    resolvedExpr = resolvedExpr.substring(0, startIdx) + cellValNum + resolvedExpr.substring(endIdx);
  });

  // Evaluate the arithmetic expression
  return safeEvalMath(resolvedExpr);
}
