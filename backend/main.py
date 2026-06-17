from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import pandas as pd
import numpy as np
import scipy.stats as stats
import matplotlib
matplotlib.use('Agg')  # Use non-GUI backend
import matplotlib.pyplot as plt
import io
import base64
import re
from datetime import datetime
from collections import defaultdict

app = FastAPI(title="DataSheet Python Backend")

# Enable CORS for development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class EvaluateRequest(BaseModel):
    formula: str
    data: list  # list of dicts (the active sheet rowData)
    selected_range: dict | None = None  # { startRow, startCol, endRow, endCol }

class AnalyzeRequest(BaseModel):
    columns: list[str]
    data: list  # list of dicts

class VisualizeRequest(BaseModel):
    x_col: str
    y_col: str | None = None
    chart_type: str  # "hist", "scatter", "line", "box"
    data: list  # list of dicts

class EvaluateSheetRequest(BaseModel):
    data: list  # list of dicts (entire active sheet rowData)
    columns: list[str]  # list of column fields in order

# ── helper: Convert column letter to 0-based index and vice-versa ──
def col_letter_to_index(letter: str) -> int:
    index = 0
    for char in letter.upper():
        index = index * 26 + (ord(char) - 64)
    return index - 1

def col_index_to_letter(index: int) -> str:
    letter = ""
    while index >= 0:
        letter = chr((index % 26) + 65) + letter
        index = index // 26 - 1
    return letter

# ── helper: Parse cell reference e.g., "A1" -> (0, "A") ──
def parse_cell_ref(ref: str):
    match = re.match(r"^([A-Z]+)(\d+)$", ref.upper())
    if not match:
        return None
    col, row = match.groups()
    return int(row) - 1, col

# ── helper: Get cell values in a range e.g., "A1:B3" from a DataFrame ──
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

# ── Core Python evaluation mappings (using pandas, numpy, scipy) ──
def evaluate_scipy_formula(func_name: str, args_str: str, df: pd.DataFrame, columns_order: list) -> str:
    func_name = func_name.upper()

    def to_number(v):
        if v is None or str(v).strip() == "":
            return None
        try:
            return float(v)
        except (ValueError, TypeError):
            return None

    # Helper to parse arguments, taking care of colons for ranges
    args = []
    current_arg = ""
    paren_depth = 0
    for char in args_str:
        if char == ',' and paren_depth == 0:
            args.append(current_arg.strip())
            current_arg = ""
        else:
            if char == '(':
                paren_depth += 1
            elif char == ')':
                paren_depth -= 1
            current_arg += char
    if current_arg:
        args.append(current_arg.strip())

    # Resolve values or ranges for simple functions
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
                # Try parsing as float/int or string literal
                try:
                    if (arg.startswith('"') and arg.endswith('"')) or (arg.startswith("'") and arg.endswith("'")):
                        resolved_args.append(arg[1:-1])
                    else:
                        resolved_args.append(float(arg))
                except ValueError:
                    resolved_args.append(arg)

    # 1. Mathematical/Statistical
    if func_name == "SUM":
        nums = [to_number(v) for v in resolved_args]
        nums = [n for n in nums if n is not None]
        return str(sum(nums))
    
    elif func_name == "AVERAGE":
        nums = [to_number(v) for v in resolved_args]
        nums = [n for n in nums if n is not None]
        return str(np.mean(nums)) if nums else "0"

    elif func_name == "MIN":
        nums = [to_number(v) for v in resolved_args]
        nums = [n for n in nums if n is not None]
        return str(min(nums)) if nums else "0"

    elif func_name == "MAX":
        nums = [to_number(v) for v in resolved_args]
        nums = [n for n in nums if n is not None]
        return str(max(nums)) if nums else "0"

    elif func_name == "COUNT":
        nums = [to_number(v) for v in resolved_args]
        nums = [n for n in nums if n is not None]
        return str(len(nums))

    elif func_name == "COUNTA":
        items = [v for v in resolved_args if v is not None and str(v).strip() != ""]
        return str(len(items))

    # 2. Logical
    elif func_name == "IF":
        if len(args) >= 2:
            # We evaluate condition locally or through pandas query evaluation
            cond = args[0]
            true_val = args[1]
            false_val = args[2] if len(args) == 3 else ""

            # Replace cell refs in condition with actual values
            eval_cond = cond
            for ref in re.findall(r"\b[A-Z]+\d+\b", cond.upper()):
                cell = parse_cell_ref(ref)
                if cell:
                    val = df.at[cell[0], cell[1]]
                    val_repr = f"'{val}'" if isinstance(val, str) else str(val)
                    eval_cond = eval_cond.replace(ref, val_repr)

            # Sanitize and evaluate condition
            eval_cond = eval_cond.replace("=", "==").replace("<>", "!=")
            try:
                result = eval(eval_cond)
                return str(true_val) if result else str(false_val)
            except:
                return "#VALUE!"
        return "#VALUE!"

    elif func_name in ("AND", "OR"):
        conds = []
        for arg in args:
            eval_cond = arg
            for ref in re.findall(r"\b[A-Z]+\d+\b", arg.upper()):
                cell = parse_cell_ref(ref)
                if cell:
                    val = df.at[cell[0], cell[1]]
                    val_repr = f"'{val}'" if isinstance(val, str) else str(val)
                    eval_cond = eval_cond.replace(ref, val_repr)
            eval_cond = eval_cond.replace("=", "==").replace("<>", "!=")
            try:
                conds.append(bool(eval(eval_cond)))
            except:
                conds.append(False)
        if func_name == "AND":
            return str(all(conds)).upper()
        return str(any(conds)).upper()

    # 3. Conditional Math/Stat
    elif func_name == "COUNTIF":
        if len(args) == 2:
            range_str = args[0]
            criteria = args[1].replace('"', '').replace("'", "")
            vals = get_range_values(range_str, df, columns_order)
            
            # Formulate criteria comparison
            if any(op in criteria for op in ('>', '<', '=')):
                match = re.match(r"^([><=]+)(.+)$", criteria)
                if match:
                    op, crit_val = match.groups()
                    crit_num = float(crit_val)
                    if op == ">": return str(sum(1 for v in vals if float(v) > crit_num))
                    if op == "<": return str(sum(1 for v in vals if float(v) < crit_num))
                    if op == ">=": return str(sum(1 for v in vals if float(v) >= crit_num))
                    if op == "<=": return str(sum(1 for v in vals if float(v) <= crit_num))
                    if op == "=" or op == "==": return str(sum(1 for v in vals if float(v) == crit_num))
            return str(vals.count(criteria))
        return "0"

    elif func_name in ("SUMIF", "AVERAGEIF"):
        if len(args) >= 2:
            range_str = args[0]
            criteria = args[1].replace('"', '').replace("'", "")
            sum_range_str = args[2] if len(args) == 3 else range_str
            
            vals = get_range_values(range_str, df, columns_order)
            sum_vals = get_range_values(sum_range_str, df, columns_order)
            
            indices = []
            if any(op in criteria for op in ('>', '<', '=')):
                match = re.match(r"^([><=]+)(.+)$", criteria)
                if match:
                    op, crit_val = match.groups()
                    crit_num = float(crit_val)
                    for idx, v in enumerate(vals):
                        try:
                            num_v = float(v)
                            if op == ">" and num_v > crit_num: indices.append(idx)
                            elif op == "<" and num_v < crit_num: indices.append(idx)
                            elif op == ">=" and num_v >= crit_num: indices.append(idx)
                            elif op == "<=" and num_v <= crit_num: indices.append(idx)
                            elif (op == "=" or op == "==") and num_v == crit_num: indices.append(idx)
                        except ValueError:
                            pass
            else:
                indices = [idx for idx, v in enumerate(vals) if str(v) == criteria]
            
            matched_sum_vals = [float(sum_vals[i]) for i in indices if i < len(sum_vals) and str(sum_vals[i]).replace('.', '', 1).isdigit()]
            if func_name == "SUMIF":
                return str(sum(matched_sum_vals))
            return str(np.mean(matched_sum_vals)) if matched_sum_vals else "0"

    # 4. Lookup
    elif func_name == "VLOOKUP":
        if len(args) >= 3:
            lookup_val = resolved_args[0]
            table_range = args[1]
            col_idx = int(resolved_args[2]) - 1

            parts = table_range.split(":")
            if len(parts) == 2:
                start_row, start_col = parse_cell_ref(parts[0])
                end_row, end_col = parse_cell_ref(parts[1])
                start_col_idx = columns_order.index(start_col)
                end_col_idx = columns_order.index(end_col)
                
                min_row, max_row = min(start_row, end_row), max(start_row, end_row)
                selected_cols = columns_order[start_col_idx : end_col_idx + 1]
                sub_df = df.loc[min_row:max_row, selected_cols].copy()
                
                first_col = sub_df.columns[0]
                # Try finding exact lookup
                matched = sub_df[sub_df[first_col].astype(str) == str(lookup_val)]
                if not matched.empty:
                    val = matched.iloc[0].iloc[col_idx]
                    return str(val) if val is not None else ""
            return "#N/A"

    elif func_name == "XLOOKUP":
        if len(args) >= 3:
            lookup_val = resolved_args[0]
            lookup_range = args[1]
            return_range = args[2]
            not_found = args[3] if len(args) >= 4 else "#N/A"

            lookup_vals = get_range_values(lookup_range, df, columns_order)
            return_vals = get_range_values(return_range, df, columns_order)

            try:
                idx = lookup_vals.index(lookup_val)
                return str(return_vals[idx])
            except ValueError:
                # try converting to string representation check
                try:
                    str_vals = [str(x) for x in lookup_vals]
                    idx = str_vals.index(str(lookup_val))
                    return str(return_vals[idx])
                except ValueError:
                    return not_found

    elif func_name == "INDEX":
        if len(args) >= 2:
            range_str = args[0]
            row_num = int(resolved_args[1]) - 1
            col_num = int(resolved_args[2]) - 1 if len(args) == 3 else 0

            parts = range_str.split(":")
            if len(parts) == 2:
                start_row, start_col = parse_cell_ref(parts[0])
                end_row, end_col = parse_cell_ref(parts[1])
                start_col_idx = columns_order.index(start_col)
                end_col_idx = columns_order.index(end_col)
                
                min_row, max_row = min(start_row, end_row), max(start_row, end_row)
                selected_cols = columns_order[start_col_idx : end_col_idx + 1]
                sub_df = df.loc[min_row:max_row, selected_cols]
                
                if row_num < len(sub_df) and col_num < len(sub_df.columns):
                    val = sub_df.iloc[row_num, col_num]
                    return str(val)
            return "#REF!"

    elif func_name == "MATCH":
        if len(args) >= 2:
            lookup_val = resolved_args[0]
            lookup_range = args[1]
            lookup_vals = get_range_values(lookup_range, df, columns_order)
            try:
                return str(lookup_vals.index(lookup_val) + 1)
            except ValueError:
                try:
                    str_vals = [str(x) for x in lookup_vals]
                    return str(str_vals.index(str(lookup_val)) + 1)
                except ValueError:
                    return "#N/A"

    # 5. Text operations
    elif func_name == "LEFT":
        text = str(resolved_args[0])
        num_chars = int(resolved_args[1]) if len(args) == 2 else 1
        return text[:num_chars]

    elif func_name == "RIGHT":
        text = str(resolved_args[0])
        num_chars = int(resolved_args[1]) if len(args) == 2 else 1
        return text[-num_chars:] if num_chars > 0 else ""

    elif func_name == "MID":
        if len(args) == 3:
            text = str(resolved_args[0])
            start_num = int(resolved_args[1]) - 1
            num_chars = int(resolved_args[2])
            return text[start_num:start_num + num_chars]
        return ""

    elif func_name == "LEN":
        return str(len(str(resolved_args[0])))

    elif func_name == "TRIM":
        text = str(resolved_args[0]).strip()
        return " ".join(text.split())

    # 6. Date/Time
    elif func_name == "TODAY":
        return datetime.today().strftime('%Y-%m-%d')

    elif func_name == "NOW":
        return datetime.now().strftime('%Y-%m-%d %H:%M:%S')

    elif func_name == "YEAR":
        try:
            date_str = str(resolved_args[0])
            dt = pd.to_datetime(date_str)
            return str(dt.year)
        except:
            return "#VALUE!"

    elif func_name == "MONTH":
        try:
            date_str = str(resolved_args[0])
            dt = pd.to_datetime(date_str)
            return str(dt.month)
        except:
            return "#VALUE!"

    # 7. Error Handling
    elif func_name == "IFERROR":
        if len(args) == 2:
            val = resolved_args[0]
            fallback = resolved_args[1]
            if val in ("#REF!", "#VALUE!", "#N/A", "#ERROR!", "#NAME?", "NaN"):
                return str(fallback)
            return str(val)

    return "#NAME?"

# ── Dynamic evaluation of formula expressions ──
def evaluate_cell_expression(formula_expr: str, df: pd.DataFrame, columns_order: list) -> str:
    if formula_expr.startswith("="):
        formula_expr = formula_expr[1:]
        
    # Recursively find and process inner function calls e.g. SUM(...) or AVERAGE(...)
    func_pattern = r"\b([A-Z][A-Z0-9_\.]+)\(([^()]+)\)"
    
    iters = 0
    # Keep replacing function calls with their evaluations
    while re.search(func_pattern, formula_expr, re.IGNORECASE) and iters < 10:
        match = re.search(func_pattern, formula_expr, re.IGNORECASE)
        func_name, args_str = match.groups()
        eval_result = evaluate_scipy_formula(func_name, args_str, df, columns_order)
        # Safe replacement
        start, end = match.span()
        formula_expr = formula_expr[:start] + eval_result + formula_expr[end:]
        iters += 1

    # Solve cell references: replace lone reference symbols e.g. A1, B10 with cell values
    cell_pattern = r"\b([A-Z]+)(\d+)\b"
    matches = list(re.finditer(cell_pattern, formula_expr, re.IGNORECASE))
    
    # Replace cell references starting from right to avoid shifting indices
    for match in reversed(matches):
        ref = match.group(0)
        cell = parse_cell_ref(ref)
        if cell:
            cell_val = df.at[cell[0], cell[1]]
            # If the cell is empty, default to 0 for calculations
            if cell_val == "" or cell_val is None:
                cell_val = 0
            
            # Format value depending on its type
            if isinstance(cell_val, str) and not cell_val.replace('.', '', 1).isdigit():
                val_str = f"'{cell_val}'"
            else:
                val_str = str(cell_val)
            
            formula_expr = formula_expr[:match.start()] + val_str + formula_expr[match.end():]

    # Evaluate mathematical arithmetic expressions securely
    sanitized = formula_expr.replace("=", "==").replace("<>", "!=")
    # Remove potentially dangerous characters for safe eval
    sanitized_clean = re.sub(r"[^0-9+\-*/().\s'\"a-zA-Z==!=]", "", sanitized)
    try:
        # If it's a simple numeric formula, calculate it
        result = eval(sanitized_clean)
        return str(result)
    except:
        # Fallback to returning string representation
        return formula_expr

# ── POST /api/evaluate ──
@app.post("/api/evaluate")
def evaluate_formula(req: EvaluateRequest):
    formula = req.formula.strip()
    if not formula.startswith("="):
        return {"result": formula}

    try:
        df = pd.DataFrame(req.data)
        columns_order = list(df.columns)
        result = evaluate_cell_expression(formula, df, columns_order)
        return {"result": result}
    except Exception as e:
        return {"result": f"#ERR: {str(e)}"}

# ── POST /api/evaluate-sheet (Fast Batch Evaluation) ──
@app.post("/api/evaluate-sheet")
def evaluate_sheet(req: EvaluateSheetRequest):
    try:
        df = pd.DataFrame(req.data)
        columns_order = req.columns

        # Ensure all columns are present in dataframe
        for col in columns_order:
            if col not in df.columns:
                df[col] = ""

        # Step 1: Detect formula cells and build dependency graph
        formula_cells = {}  # (row, col) -> formula_string
        dependencies = defaultdict(set)  # (row, col) -> set of (dep_row, dep_col)
        in_degree = defaultdict(int)

        cell_ref_regex = r"\b([A-Z]+)(\d+)\b"

        for row_idx in range(len(df)):
            for col in columns_order:
                val = df.at[row_idx, col]
                if isinstance(val, str) and val.startswith("="):
                    formula_cells[(row_idx, col)] = val
                    
                    # Find dependencies
                    refs = re.findall(cell_ref_regex, val.upper())
                    for dep_col, dep_row_str in refs:
                        dep_row = int(dep_row_str) - 1
                        # Verify column is in sheet columns order
                        if dep_col in columns_order:
                            dependencies[(dep_row, dep_col)].add((row_idx, col))
        
        # Calculate initial in-degrees for formula cells
        for cell, deps in dependencies.items():
            if cell in formula_cells:
                for target in deps:
                    if target in formula_cells:
                        in_degree[target] += 1

        # Step 2: Topological Sort using Kahn's algorithm
        queue = [cell for cell in formula_cells if in_degree[cell] == 0]
        topo_order = []

        while queue:
            curr = queue.pop(0)
            topo_order.append(curr)
            for neighbor in dependencies[curr]:
                if neighbor in formula_cells:
                    in_degree[neighbor] -= 1
                    if in_degree[neighbor] == 0:
                        queue.append(neighbor)

        # Detect circular references (cells with formulas left with in_degree > 0)
        circular_cells = [cell for cell in formula_cells if in_degree[cell] > 0]
        for cell in circular_cells:
            df.at[cell[0], cell[1]] = "#REF!"

        # Step 3: Evaluate in topological order
        cache = {}
        for row_idx, col in topo_order:
            formula = formula_cells[(row_idx, col)]
            try:
                eval_val = evaluate_cell_expression(formula, df, columns_order)
                df.at[row_idx, col] = eval_val
                cache[f"{row_idx}_{col}"] = eval_val
            except Exception as e:
                df.at[row_idx, col] = "#VALUE!"
                cache[f"{row_idx}_{col}"] = "#VALUE!"

        return {"cache": cache}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ── Statistical profiling using Pandas & SciPy ─────────────────
@app.post("/api/analyze")
def analyze_data(req: AnalyzeRequest):
    if not req.data or not req.columns:
        raise HTTPException(status_code=400, detail="Data and columns are required")
    
    try:
        df = pd.DataFrame(req.data)
        # Convert selected columns to numeric
        for col in req.columns:
            if col in df.columns:
                df[col] = pd.to_numeric(df[col], errors='coerce')
        
        summary = {}
        for col in req.columns:
            if col not in df.columns:
                continue
            series = df[col].dropna()
            if series.empty:
                summary[col] = {"error": "No numeric data"}
                continue
            
            # SciPy descriptive stats
            desc = stats.describe(series)
            skew = stats.skew(series)
            kurt = stats.kurtosis(series)
            std_dev = float(series.std())
            median = float(series.median())
            
            summary[col] = {
                "count": int(desc.nobs),
                "min": float(desc.minmax[0]),
                "max": float(desc.minmax[1]),
                "mean": float(desc.mean),
                "median": median,
                "variance": float(desc.variance),
                "std_dev": std_dev,
                "skewness": float(skew) if not pd.isna(skew) else 0.0,
                "kurtosis": float(kurt) if not pd.isna(kurt) else 0.0,
            }
            
        return {"summary": summary}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ── Premium Matplotlib visualizer ─────────────────────────────
@app.post("/api/visualize")
def visualize_data(req: VisualizeRequest):
    if not req.data:
        raise HTTPException(status_code=400, detail="No data provided")
        
    try:
        df = pd.DataFrame(req.data)
        
        # Safe numeric conversion
        x_col = req.x_col
        y_col = req.y_col
        
        df[x_col] = pd.to_numeric(df[x_col], errors='coerce')
        if y_col:
            df[y_col] = pd.to_numeric(df[y_col], errors='coerce')
            
        # Filter NaNs
        plot_df = df[[x_col, y_col]].dropna() if y_col else df[[x_col]].dropna()
        
        if plot_df.empty:
            raise HTTPException(status_code=400, detail="No valid numeric data to plot")

        # Create plot with clean Excel-like light theme
        fig, ax = plt.subplots(figsize=(6, 4), dpi=120)
        fig.patch.set_facecolor('#ffffff')   # pure white background
        ax.set_facecolor('#ffffff')           # white axes background

        # Spine styling — thin grey borders like Excel chart borders
        for spine in ax.spines.values():
            spine.set_color('#d2d2d2')
            spine.set_linewidth(0.8)

        ax.tick_params(colors='#3b3a39', labelsize=9)
        ax.xaxis.label.set_color('#242424')
        ax.yaxis.label.set_color('#242424')
        ax.title.set_color('#201f1e')
        ax.grid(True, color='#edebe9', linestyle='-', linewidth=0.7, alpha=1.0)
        ax.set_axisbelow(True)   # grid behind bars

        chart_type = req.chart_type
        if chart_type == "hist":
            ax.hist(plot_df[x_col], bins=15, color='#107c41', edgecolor='#ffffff', alpha=0.88)
            ax.set_title(f"Histogram of {x_col}", fontsize=11, fontweight='bold', pad=10)
            ax.set_xlabel(x_col, fontsize=9)
            ax.set_ylabel("Frequency", fontsize=9)

        elif chart_type == "scatter" and y_col:
            ax.scatter(plot_df[x_col], plot_df[y_col], color='#2b579a', alpha=0.75, edgecolors='none', s=28)
            ax.set_title(f"{y_col} vs {x_col}", fontsize=11, fontweight='bold', pad=10)
            ax.set_xlabel(x_col, fontsize=9)
            ax.set_ylabel(y_col, fontsize=9)

        elif chart_type == "line":
            ax.plot(plot_df[x_col], color='#107c41', linewidth=2, marker='o',
                    markersize=4, alpha=0.9, markerfacecolor='#0b5930')
            ax.set_title(f"Line Plot of {x_col}", fontsize=11, fontweight='bold', pad=10)
            ax.set_xlabel("Index", fontsize=9)
            ax.set_ylabel(x_col, fontsize=9)

        elif chart_type == "box":
            ax.boxplot(plot_df[x_col], patch_artist=True,
                       boxprops=dict(facecolor='rgba(16,124,65,0.15)', color='#107c41', linewidth=1.5),
                       capprops=dict(color='#107c41', linewidth=1.5),
                       whiskerprops=dict(color='#605e5c', linewidth=1.2, linestyle='--'),
                       flierprops=dict(marker='o', markerfacecolor='#c00000', markersize=5, linestyle='none', alpha=0.7),
                       medianprops=dict(color='#c00000', linewidth=2))
            ax.set_title(f"Box Plot of {x_col}", fontsize=11, fontweight='bold', pad=10)
            ax.set_xticklabels([x_col])
            
        else:
            raise HTTPException(status_code=400, detail="Invalid chart type or missing Y column")

        plt.tight_layout(pad=1.5)

        # Save figure to memory (white background)
        buf = io.BytesIO()
        plt.savefig(buf, format='png', facecolor='#ffffff', edgecolor='none', dpi=130)
        buf.seek(0)
        img_base64 = base64.b64encode(buf.read()).decode('utf-8')
        plt.close(fig)
        
        return {"chart_base64": f"data:image/png;base64,{img_base64}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
