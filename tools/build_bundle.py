#!/usr/bin/env python3
"""
Bundle THE HUMP // C-87 Liberator Express web game into a single classic
(non-module) script: web/game.bundle.js

WHY:
  1. Works directly when double-clicking web/index.html (file://) without CORS
     failures from <script type="module"> or fetch('assets/c87_interior.tmj').
  2. Works on GitHub Pages with 1 cache-busted script request instead of 34
     separate ES module requests (eliminating stale-cache partial updates).

Keeps all source files in src/, blocks/, and blueprints/ untouched.
"""

import json
import os
import posixpath
import re
import sys

WEB_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ENTRY = "core/main.js"
TMJ_PATH = os.path.join(WEB_ROOT, "core", "assets", "c87_interior.tmj")
OUT_PATH = os.path.join(WEB_ROOT, "game.bundle.js")

IMPORT_RE = re.compile(
    r"^([ \t]*)import[ \t]*\{([^}]+)\}[ \t]*from[ \t]*['\"]([^'\"]+)['\"][ \t]*;?[ \t]*$",
    re.MULTILINE,
)
REEXPORT_RE = re.compile(
    r"^([ \t]*)export[ \t]*\{([^}]+)\}[ \t]*;?[ \t]*$",
    re.MULTILINE,
)
EXPORT_DECL_RE = re.compile(
    r"^([ \t]*)export[ \t]+(const|let|var|function|class)[ \t]+([A-Za-z_$][\w$]*)\b",
    re.MULTILINE,
)


def norm_mod_path(from_mod: str, spec: str) -> str:
    base_dir = posixpath.dirname(from_mod)
    joined = posixpath.normpath(posixpath.join(base_dir, spec))
    return joined


def discover_modules(entry: str):
    order = []
    seen = set()
    visiting = set()

    def visit(mod_id: str):
        if mod_id in seen:
            return
        if mod_id in visiting:
            raise RuntimeError(f"Circular import detected involving {mod_id}")
        visiting.add(mod_id)
        full = os.path.join(WEB_ROOT, mod_id.replace("/", os.sep))
        if not os.path.isfile(full):
            raise FileNotFoundError(f"Missing module file: {mod_id} ({full})")
        with open(full, "r", encoding="utf-8") as f:
            src = f.read()
        for m in IMPORT_RE.finditer(src):
            dep = norm_mod_path(mod_id, m.group(3))
            visit(dep)
        visiting.remove(mod_id)
        seen.add(mod_id)
        order.append(mod_id)

    visit(entry)
    return order


def transform_module(mod_id: str, src: str):
    # Ensure we never silently miss unsupported import/export forms
    if re.search(r"^\s*export\s+default\b", src, re.MULTILINE):
        raise ValueError(f"Unsupported 'export default' in {mod_id}")
    if re.search(r"^\s*export\s+\*", src, re.MULTILINE):
        raise ValueError(f"Unsupported 'export *' in {mod_id}")
    if re.search(r"^\s*import\s+\*", src, re.MULTILINE):
        raise ValueError(f"Unsupported 'import *' in {mod_id}")
    if re.search(r"^\s*import\s+['\"]", src, re.MULTILINE):
        raise ValueError(f"Unsupported side-effect import in {mod_id}")

    deps = []

    def repl_import(m):
        indent, spec_list, raw_path = m.group(1), m.group(2), m.group(3)
        dep = norm_mod_path(mod_id, raw_path)
        deps.append(dep)
        parts = []
        for p in spec_list.split(","):
            p = p.strip()
            if not p:
                continue
            if " as " in p:
                orig, alias = [x.strip() for x in p.split(" as ", 1)]
                parts.append(f"{orig}: {alias}")
            else:
                parts.append(p)
        return f"{indent}const {{ {', '.join(parts)} }} = __req('{dep}');"

    out = IMPORT_RE.sub(repl_import, src)

    def repl_reexport(m):
        indent, spec_list = m.group(1), m.group(2)
        assigns = []
        for p in spec_list.split(","):
            p = p.strip()
            if not p:
                continue
            if " as " in p:
                local, exported = [x.strip() for x in p.split(" as ", 1)]
                assigns.append(f"exports.{exported} = {local};")
            else:
                assigns.append(f"exports.{p} = {p};")
        return f"{indent}{' '.join(assigns)}"

    out = REEXPORT_RE.sub(repl_reexport, out)

    exported_names = []

    def repl_export_decl(m):
        indent, kw, name = m.group(1), m.group(2), m.group(3)
        exported_names.append(name)
        return f"{indent}{kw} {name}"

    out = EXPORT_DECL_RE.sub(repl_export_decl, out)

    if exported_names:
        tail = "\n".join(f"exports.{n} = {n};" for n in exported_names)
        out = out.rstrip() + "\n\n// Auto-generated module exports\n" + tail + "\n"

    return out, deps


def strip_comments_and_strings(src: str) -> str:
    """Return code skeleton with comments and string/template contents stripped."""
    out = []
    i = 0
    n = len(src)
    while i < n:
        c = src[i]
        if c == "/" and i + 1 < n and src[i + 1] == "/":
            while i < n and src[i] != "\n":
                i += 1
        elif c == "/" and i + 1 < n and src[i + 1] == "*":
            i += 2
            while i + 1 < n and not (src[i] == "*" and src[i + 1] == "/"):
                if src[i] == "\n":
                    out.append("\n")
                i += 1
            i += 2
        elif c in ("'", '"'):
            q = c
            i += 1
            while i < n and src[i] != q:
                if src[i] == "\\":
                    i += 2
                    continue
                i += 1
            i += 1
            out.append('""')
        elif c == "`":
            i += 1
            depth = 0
            while i < n:
                if src[i] == "\\":
                    i += 2
                    continue
                if src[i] == "$" and i + 1 < n and src[i + 1] == "{":
                    depth += 1
                    i += 2
                    continue
                if depth > 0 and src[i] == "}":
                    depth -= 1
                    i += 1
                    continue
                if depth == 0 and src[i] == "`":
                    i += 1
                    break
                if src[i] == "\n":
                    out.append("\n")
                i += 1
            out.append('""')
        else:
            out.append(c)
            i += 1
    return "".join(out)


def check_balanced(src: str, label: str):
    stack = []
    i = 0
    n = len(src)
    line = 1
    while i < n:
        c = src[i]
        if c == "\n":
            line += 1
            i += 1
            continue
        if c == "/" and i + 1 < n and src[i + 1] == "/":
            while i < n and src[i] != "\n":
                i += 1
            continue
        if c == "/" and i + 1 < n and src[i + 1] == "*":
            start = line
            i += 2
            while i + 1 < n and not (src[i] == "*" and src[i + 1] == "/"):
                if src[i] == "\n":
                    line += 1
                i += 1
            if i + 1 >= n:
                raise RuntimeError(f"{label}:{start} unterminated block comment")
            i += 2
            continue
        if c in ("'", '"'):
            start = line
            q = c
            i += 1
            while i < n and src[i] != q:
                if src[i] == "\\":
                    if i + 1 < n and src[i + 1] == "\n":
                        line += 1
                    i += 2
                    continue
                if src[i] == "\n":
                    raise RuntimeError(f"{label}:{start} unescaped newline in string")
                i += 1
            if i >= n:
                raise RuntimeError(f"{label}:{start} unterminated string")
            i += 1
            continue
        if c == "`":
            start = line
            i += 1
            depth = 0
            while i < n:
                if src[i] == "\n":
                    line += 1
                if src[i] == "\\":
                    i += 2
                    continue
                if src[i] == "$" and i + 1 < n and src[i + 1] == "{":
                    depth += 1
                    i += 2
                    continue
                if depth > 0 and src[i] == "}":
                    depth -= 1
                    i += 1
                    continue
                if depth == 0 and src[i] == "`":
                    i += 1
                    break
                i += 1
            else:
                raise RuntimeError(f"{label}:{start} unterminated template literal")
            continue
        if c in "({[":
            stack.append((c, line))
        elif c in ")}]":
            if not stack:
                raise RuntimeError(f"{label}:{line} extra closing {c}")
            op, opln = stack.pop()
            if (op, c) not in (("(", ")"), ("{", "}"), ("[", "]")):
                raise RuntimeError(f"{label}:{line} mismatched {op}@{opln} with {c}")
        i += 1
    if stack:
        op, opln = stack[-1]
        raise RuntimeError(f"{label}:{opln} unclosed {op}")


def main():
    modules = discover_modules(ENTRY)
    with open(TMJ_PATH, "r", encoding="utf-8") as f:
        tmj_obj = json.load(f)
    tmj_json = json.dumps(tmj_obj, separators=(",", ":")).replace("</", "<\\/")

    chunks = [
        "// =====================================================================================",
        "// AUTO-GENERATED CLASSIC BUNDLE: web/game.bundle.js",
        "// Built by: python3 web/tools/build_bundle.py",
        "// Works on BOTH file:// (double-click index.html) and HTTPS (GitHub Pages).",
        "// Edit source files under src/, blocks/, or blueprints/ and re-run build_bundle.py.",
        "// =====================================================================================",
        "(function () {",
        "  'use strict';",
        "  window.__C87_BUNDLE_LOADED = true;",
        f"  window.EMBEDDED_TMJ = {tmj_json};",
        "",
        "  var __mods = Object.create(null);",
        "  var __cache = Object.create(null);",
        "  function __req(id) {",
        "    if (__cache[id]) return __cache[id].exports;",
        "    var fn = __mods[id];",
        "    if (!fn) throw new Error('Bundle missing module: ' + id);",
        "    var mod = { exports: {} };",
        "    __cache[id] = mod;",
        "    fn(mod.exports, __req);",
        "    return mod.exports;",
        "  }",
        "",
    ]

    all_deps = []
    for mod_id in modules:
        full = os.path.join(WEB_ROOT, mod_id.replace("/", os.sep))
        with open(full, "r", encoding="utf-8") as f:
            raw = f.read()
        transformed, deps = transform_module(mod_id, raw)
        all_deps.extend((mod_id, d) for d in deps)
        check_balanced(transformed, mod_id)

        skel = strip_comments_and_strings(transformed)
        leftover = re.findall(r"^\s*(?:import|export)\b.*$", skel, re.MULTILINE)
        if leftover:
            raise RuntimeError(f"Leftover import/export in {mod_id}: {leftover[0]}")

        chunks.append(f"  // ---- MODULE: {mod_id} ----")
        chunks.append(f"  __mods['{mod_id}'] = function (exports, __req) {{")
        chunks.append(transformed)
        chunks.append("  };")
        chunks.append("")

    chunks.append(f"  __req('{ENTRY}');")
    chunks.append("})();")
    bundle = "\n".join(chunks) + "\n"

    # Final verification of the assembled bundle
    mod_set = set(modules)
    for src_mod, dep in all_deps:
        if dep not in mod_set:
            raise RuntimeError(f"Unresolved __req('{dep}') from {src_mod}")
    check_balanced(bundle, "game.bundle.js")

    with open(OUT_PATH, "w", encoding="utf-8") as f:
        f.write(bundle)

    print(f"Built {OUT_PATH}")
    print(f"  Modules bundled : {len(modules)}")
    print(f"  Embedded TMJ    : {len(tmj_json):,} bytes")
    print(f"  Total bundle    : {len(bundle.encode('utf-8')):,} bytes")


if __name__ == "__main__":
    main()
