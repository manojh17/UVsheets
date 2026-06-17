import pandas as pd
import numpy as np
import re
from datetime import datetime

# ── copy evaluator code to debug ──
def parse_cell_ref(ref: str):
    match = re.match(r"^([A-Z]+)(\d+)$", ref.upper())
    if not match:
        return None
    col, row = match.groups()
    return int(row) - 1, col

def get_range_values(range_str: str, df: pd.DataFrame, columns_order: list) -> list:
    parts = range_str.split(":")
    if len(parts) != 2:
        cell = parse_cell_ref(range_str)
        if cell is not None and cell[0] < len(df) and cell[1] in df.columns:
            return [df.at[cell[0], cell[1]]]
        return []

    start_row, start_col = parse_cell_ref(parts[0])
    end_row, end_col = parse_cell_ref(parts[1])

    start_col_idx = columns_order.index(start_col)
    end_col_idx = columns_order.index(end_col)

    min_row, max_row = min(start_row, end_row), max(start_row, end_row)
    min_col_idx, max_col_idx = min(start_col_idx, end_col_idx), max(start_col_idx, end_col_idx)

    selected_cols = columns_order[min_col_idx:max_col_idx + 1]
    sub_df = df.loc[min_row:max_row, selected_cols]
    return sub_df.values.flatten().tolist()

def evaluate_scipy_formula(func_name: str, args_str: str, df: pd.DataFrame, columns_order: list) -> str:
    func_name = func_name.upper()
    args = [a.strip() for a in args_str.split(",")]

    resolved_args = []
    for arg in args:
        if ":" in arg:
            resolved_args.extend(get_range_values(arg, df, columns_order))
        else:
            cell = parse_cell_ref(arg)
            if cell is not None:
                if cell[0] < len(df) and cell[1] in df.columns:
                    resolved_args.append(df.at[cell[0], cell[1]])
                else:
                    resolved_args.append(None)
            else:
                try:
                    resolved_args.append(float(arg))
                except ValueError:
                    resolved_args.append(arg)

    if func_name == "SUM":
        nums = []
        for v in resolved_args:
            try:
                nums.append(float(v))
            except (ValueError, TypeError):
                pass
        return str(sum(nums))
    
    elif func_name == "AVERAGE":
        nums = []
        for v in resolved_args:
            try:
                nums.append(float(v))
            except (ValueError, TypeError):
                pass
        return str(np.mean(nums)) if nums else "0"

    return "#NAME?"

def evaluate_cell_expression(formula_expr: str, df: pd.DataFrame, columns_order: list) -> str:
    if formula_expr.startswith("="):
        formula_expr = formula_expr[1:]
    
    func_pattern = r"\b([A-Z][A-Z0-9_\.]+)\(([^()]+)\)"
    iters = 0
    while re.search(func_pattern, formula_expr, re.IGNORECASE) and iters < 10:
        match = re.search(func_pattern, formula_expr, re.IGNORECASE)
        func_name, args_str = match.groups()
        eval_result = evaluate_scipy_formula(func_name, args_str, df, columns_order)
        start, end = match.span()
        formula_expr = formula_expr[:start] + eval_result + formula_expr[end:]
        iters += 1

    cell_pattern = r"\b([A-Z]+)(\d+)\b"
    matches = list(re.finditer(cell_pattern, formula_expr, re.IGNORECASE))
    for match in reversed(matches):
        ref = match.group(0)
        cell = parse_cell_ref(ref)
        if cell:
            cell_val = df.at[cell[0], cell[1]]
            if cell_val == "" or cell_val is None:
                cell_val = 0
            val_str = str(cell_val)
            formula_expr = formula_expr[:match.start()] + val_str + formula_expr[match.end():]

    try:
        return str(eval(formula_expr))
    except:
        return formula_expr

# Test evaluation
data = [
    {"A": "10", "B": "20", "C": "=SUM(A1:B1)"},
    {"A": "30", "B": "40", "C": "=AVERAGE(A2:B2)"}
]
columns_order = ["A", "B", "C"]
df = pd.DataFrame(data)

c1_val = evaluate_cell_expression(df.at[0, "C"], df, columns_order)
df.at[0, "C"] = c1_val
print("Evaluated C1:", c1_val)

c2_val = evaluate_cell_expression(df.at[1, "C"], df, columns_order)
print("Evaluated C2:", c2_val)
