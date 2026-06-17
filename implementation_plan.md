# Implementation Plan - Advanced Python Formula Engine

This plan covers implementing the requested formula functions in the FastAPI Python backend and optimizing the evaluation performance.

## Design Goals
1. **High Performance**: Evaluate the entire sheet's formulas in a single batch pass on the Python backend rather than making round-trip cell-by-cell requests.
2. **Formula Dependency Resolution**: Build a dependency graph on the backend to evaluate cells in topological order (resolving references like A1 -> B1 -> C1).
3. **Python Mappings (Pandas, NumPy, SciPy)**:
   - **Math/Stat**: `SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `COUNTA` (mapped to Pandas/NumPy vector operations).
   - **Logical**: `IF` (NumPy `where`), `AND` (NumPy `all`), `OR` (NumPy `any`).
   - **Conditionals**: `SUMIF`, `COUNTIF`, `AVERAGEIF` (Pandas masking).
   - **Lookups**: `VLOOKUP`, `XLOOKUP`, `INDEX`, `MATCH` (Pandas searchsorted, indexing, index matching).
   - **Text**: `LEFT`, `RIGHT`, `MID`, `LEN`, `TRIM` (Pandas string vector actions).
   - **Date/Time**: `TODAY`, `NOW`, `YEAR`, `MONTH` (Pandas DateTimeIndex / standard datetime).
   - **Error Handling**: `IFERROR` (Pandas `fillna` or try/except wrapper).

## Proposed Changes

### Backend Component

#### [MODIFY] [main.py](file:///d:/gpt/backend/main.py)
We will implement an optimized formula evaluator engine in Python:
1. Parse cells containing formulas (e.g. starting with `=`).
2. Construct a directed dependency graph of cells (which cell references which cell).
3. Sort the cells topologically to resolve values in the correct order.
4. Add a batch endpoint `/api/evaluate-sheet` which takes the entire grid data and returns the evaluated cell values to the frontend in a single batch.
5. Implement pythonic evaluation functions mapping to pandas, numpy, and scipy:
   - For ranges, e.g., `=SUM(A1:B3)`, parse the column and row ranges, slice the Pandas DataFrame, and calculate.
   - For lookups, e.g., `=VLOOKUP(10, A1:B10, 2, FALSE)`, perform pandas filtering.
   - For text operations, use pandas series string accessor (`.str`).

---

### Frontend Component

#### [MODIFY] [WorkbookContext.jsx](file:///d:/gpt/frontend/src/context/WorkbookContext.jsx)
- Update how data changes trigger formula evaluation. Instead of requesting single cells on-demand, whenever rowData changes, we make a single batch request to `/api/evaluate-sheet` with the raw grid data.
- The backend returns an `evaluatedCache` containing the calculated results for all cells.
- The grid uses the calculated results from this cache synchronously, ensuring zero-latency rendering.

#### [MODIFY] [Spreadsheet.jsx](file:///d:/gpt/frontend/src/components/Spreadsheet.jsx)
- Bind the `valueFormatter` to display values from the batch `evaluatedCache`.
- Double-clicking to edit cells will still show the raw formula, but rendering will display the calculated result instantly.

---

## Verification Plan

### Automated/Manual Steps
1. Create a test sheet with formula patterns:
   - `=SUM(A1:A3)`
   - `=IF(A1>15, "Yes", "No")`
   - `=VLOOKUP(20, A1:B3, 2, FALSE)`
   - `=LEN(C1)`
   - `=TODAY()`
2. Verify that they calculate correctly, handle circular references, and evaluate in <50ms for a standard sheet.
