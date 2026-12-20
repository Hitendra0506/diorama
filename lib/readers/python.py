"""Reads shapes out of Python code without running it.

stdin:  {"root": "/repo", "shapes": ["path.py#Class"], "code": {"block": ["path.py#func*"]}, "tables": "path.py" | null}
        "scan": "folder" | null
stdout: {"sets": [...], "shapes": {ref: {fields, table, states, links}}, "touches": {block: {table: ["reads", "creates"]}}}
Understands dataclasses, Pydantic models, TypedDicts and SQLAlchemy tables.
"""
import ast, fnmatch, json, re, sys
from pathlib import Path

ask = json.load(sys.stdin)
root = Path(ask["root"])
trees = {}
walked = {}


def tree(rel):
    if rel not in trees:
        p = root / rel
        trees[rel] = ast.parse(p.read_text(encoding="utf-8")) if p.is_file() and p.suffix == ".py" else None
    return trees[rel]


def walk(node):
    """Everything inside a piece of code. Several questions are asked of the same piece, so it is walked once."""
    if id(node) not in walked:
        walked[id(node)] = list(ast.walk(node))
    return walked[id(node)]


def name_of(node):
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        return node.attr
    if isinstance(node, ast.Call):
        return name_of(node.func)
    return None


def const(node):
    return node.value if isinstance(node, ast.Constant) else None


def short(node):
    """A type, said simply: Mapped[Optional[datetime.date]] -> date, optional."""
    optional = False
    while isinstance(node, (ast.Subscript, ast.BinOp, ast.Constant)):
        if isinstance(node, ast.Constant):
            if not isinstance(node.value, str):
                return "none", True
            node = ast.parse(node.value, mode="eval").body
            continue
        if isinstance(node, ast.BinOp):
            sides = [node.left, node.right]
            real = [s for s in sides if const(s) is not None or not (isinstance(s, ast.Constant) and s.value is None)]
            optional = optional or len(real) < 2
            node = real[0]
            continue
        head = name_of(node.value)
        inner = node.slice
        if head in ("Mapped", "Annotated", "ClassVar"):
            node = inner.elts[0] if isinstance(inner, ast.Tuple) else inner
        elif head == "Optional":
            optional, node = True, inner
        elif head in ("list", "List", "Sequence", "set", "tuple"):
            t, _ = short(inner.elts[0] if isinstance(inner, ast.Tuple) else inner)
            return "list of " + t, optional
        elif head == "Literal":
            vals = inner.elts if isinstance(inner, ast.Tuple) else [inner]
            return "one of " + ", ".join(str(const(v)) for v in vals), optional
        else:
            return (head or "value").lower(), optional
    n = name_of(node) or "value"
    plain = {"str": "text", "int": "number", "float": "number", "Decimal": "money", "bool": "yes or no", "datetime": "date and time", "dict": "object", "Any": "anything"}
    return plain.get(n, n), optional


def quoted(s):
    return re.findall(r"'([A-Z][A-Z0-9_]*)'", s)


def shape(ref):
    rel, _, cls = ref.partition("#")
    t = tree(rel)
    node = next((n for n in (t.body if t else []) if isinstance(n, ast.ClassDef) and n.name == cls), None)
    if node is None:
        return None
    out = {"fields": [], "table": None, "states": {}, "links": {}, "line": node.lineno}
    for base in node.bases:  # fields from a parent in the same file come first
        b = name_of(base)
        if b and b != cls and any(isinstance(n, ast.ClassDef) and n.name == b for n in t.body):
            up = shape(f"{rel}#{b}")
            if up:
                out["fields"] += up["fields"]
    for st in node.body:
        if isinstance(st, ast.Assign) and name_of(st.targets[0]) == "__tablename__":
            out["table"] = const(st.value)
        if isinstance(st, ast.Assign) and name_of(st.targets[0]) == "__table_args__":
            for c in ast.walk(st.value):
                if not isinstance(c, ast.Call) or not c.args:
                    continue
                if name_of(c) == "CheckConstraint" and isinstance(const(c.args[0]), str):
                    m = re.match(r"\W*(\w+)\W*(?:::\w+)?\W*(?:IN|=\s*ANY)\b", const(c.args[0]), re.I)
                    if m and quoted(const(c.args[0])):
                        out["states"][m.group(1)] = quoted(const(c.args[0]))
                if name_of(c) == "ForeignKeyConstraint" and len(c.args) > 1:
                    here = [const(e) for e in getattr(c.args[0], "elts", [])]
                    there = [const(e) for e in getattr(c.args[1], "elts", [])]
                    if here and there and isinstance(there[0], str):
                        out["links"][here[0]] = there[0].split(".")[-2] if "." in there[0] else there[0]
        if isinstance(st, ast.AnnAssign) and isinstance(st.target, ast.Name):
            if st.target.id.startswith("_") or name_of(st.value) == "relationship":
                continue
            typ, opt = short(st.annotation)
            f = {"name": st.target.id, "type": typ}
            if opt:
                f["optional"] = True
            if isinstance(st.value, ast.Call):
                for k in st.value.keywords:
                    if k.arg == "primary_key" and const(k.value):
                        f["key"] = True
                    if k.arg in ("comment", "description") and const(k.value):
                        f["note"] = const(k.value)
                for a in ast.walk(st.value):
                    if isinstance(a, ast.Call) and name_of(a) == "ForeignKey" and a.args and isinstance(const(a.args[0]), str):
                        out["links"][st.target.id] = const(a.args[0]).split(".")[-2]
            if typ.startswith("one of "):
                out["states"][st.target.id] = [v.strip() for v in typ[7:].split(",")]
            out["fields"].append(f)
    for f in out["fields"]:
        if f["name"] in out["links"]:
            f["link"] = out["links"][f["name"]]
        if f["name"] in out["states"]:
            f["oneOf"] = out["states"][f["name"]]
    return out


def tables():
    t = tree(ask["tables"]) if ask.get("tables") else None
    out = {}
    for n in t.body if t else []:
        if isinstance(n, ast.ClassDef):
            for st in n.body:
                if isinstance(st, ast.Assign) and name_of(st.targets[0]) == "__tablename__":
                    out[n.name] = const(st.value)
    return out


def touches(refs, known):
    """Which tables a piece of code names. Building a row creates it; naming it any other way reads it."""
    found = {}
    for ref in refs:
        rel, _, pat = ref.partition("#")
        p = root / rel
        files = [str(f.relative_to(root)) for f in sorted(p.rglob("*.py"))] if p.is_dir() else [rel]
        for f in files:
            t = tree(f)
            if not t:
                continue
            for n in [x for top in t.body for x in ([top] if "." not in pat else [m for m in getattr(top, "body", []) if isinstance(top, ast.ClassDef)])]:
                if pat and "." in pat:
                    pat = pat.split(".", 1)[1]
                if pat and not (isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)) and fnmatch.fnmatchcase(n.name, pat)):
                    continue
                made = {id(c.func) for c in walk(n) if isinstance(c, ast.Call)}
                for x in walk(n):
                    if isinstance(x, (ast.Name, ast.Attribute)):
                        k = name_of(x)
                        if k in known and (isinstance(x, ast.Name) or name_of(x.value) == "models"):
                            found.setdefault(known[k], set()).add("creates" if id(x) in made else "reads")
    return {k: sorted(v) for k, v in sorted(found.items())}


def sets(folder):
    """Every place that moves something to a new state: x.status = "PAID", or Thing(status="PAID")."""
    out = []
    base = root / folder
    for f in sorted(base.rglob("*.py")) if base.is_dir() else [base]:
        rel = str(f.relative_to(root))
        if re.search(r"(^|/)(tests?|migrations|alembic|venv|\.venv)/", rel):
            continue
        t = tree(rel)
        scopes = []
        for top in t.body if t else []:  # name the method, not just the class it is in
            if isinstance(top, ast.ClassDef) and any(isinstance(x, (ast.FunctionDef, ast.AsyncFunctionDef)) for x in top.body):
                scopes += [(f"{top.name}.{x.name}", x) for x in top.body if isinstance(x, (ast.FunctionDef, ast.AsyncFunctionDef))]
            else:
                scopes.append((getattr(top, "name", None), top))
        for fn, top in scopes:
            for n in walk(top):
                pairs = []
                if isinstance(n, ast.Assign):
                    pairs = [(name_of(x.value), x.attr, n.value) for x in n.targets if isinstance(x, ast.Attribute)]
                elif isinstance(n, ast.Call) and name_of(n) and name_of(n)[:1].isupper():
                    pairs = [(name_of(n), k.arg, k.value) for k in n.keywords if k.arg]
                for who, field, val in pairs:
                    vals = [val.body, val.orelse] if isinstance(val, ast.IfExp) else [val]
                    for v in vals:
                        if who and isinstance(const(v), str) and re.fullmatch(r"[A-Z][A-Z0-9_]+", const(v)):
                            out.append({"who": who, "field": field, "to": const(v), "file": rel, "fn": fn, "line": n.lineno, "made": isinstance(n, ast.Call)})
    return out


known = tables()
json.dump({
    "shapes": {r: shape(r) for r in ask.get("shapes", [])},
    "tables": known,
    "sets": sets(ask["scan"]) if ask.get("scan") else [],
    "touches": {b: touches(refs, known) for b, refs in ask.get("code", {}).items()} if known else {},
}, sys.stdout)
