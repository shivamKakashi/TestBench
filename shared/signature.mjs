/* Function-mode ("HackerRank style") support, shared by the server and both web pages.
 *
 * A problem may define a function signature. Candidates then only write that function;
 * the server appends a hidden driver that reads stdin, calls the function, and prints
 * the returned value. Test cases still store plain stdin / expected stdout text in the
 * line format below, so grading and test snapshots work exactly as in stdin mode.
 *
 * stdin format, one parameter after another:
 *   int, long      one line with the number
 *   bool           one line: true or false
 *   string         one line (the whole line, spaces allowed)
 *   int[], long[]  one line with the length n, then one line with n space-separated numbers
 *   string[]       one line with the length n, then n lines (one string per line)
 *   int[][]        one line "rows cols", then `rows` lines with `cols` numbers each
 * stdout format of the returned value:
 *   scalars on one line; bool as true/false; int[] / long[] space-separated on one line;
 *   string[] one string per line; int[][] one row per line.
 */
/* ES module: imported by the web app (Vite) and required by the server (Node >= 20.19 supports require() of ESM). */

  const TYPES = ['int', 'long', 'bool', 'string', 'int[]', 'long[]', 'string[]', 'int[][]'];
  const TYPE_LABELS = {
    int: 'int (32-bit integer)', long: 'long (64-bit integer)', bool: 'bool', string: 'string (one line)',
    'int[]': 'int[] (array)', 'long[]': 'long[] (array)', 'string[]': 'string[] (array)', 'int[][]': 'int[][] (2-D grid)',
};
  const MAX_PARAMS = 8;
  const RESERVED = new Set(`abstract and arguments as assert async auto await bool boolean break byte case catch char
    class const constexpr continue debugger def default del delete do double elif else enum eval except explicit export
    extends extern false final finally float for friend from function global goto if implements import in inline instanceof
    int interface is lambda let list long main Main module mutable namespace native new nonlocal None not null nullptr
    operator or package pass print private process protected public raise register require restrict result_count
    result_rows result_cols return self short signed sizeof Solution static std str strictfp string String struct super
    switch synchronized template this throw throws transient True False true try typedef typename typeof undefined union
    unsigned using var vector virtual void volatile while with yield console exports input len map range sum min max`
    .split(/\s+/).filter(Boolean));

  const INT_MIN = -2147483648, INT_MAX = 2147483647;
  const LONG_MIN = -(2n ** 63n), LONG_MAX = 2n ** 63n - 1n;
  const isArr = (t) => t.endsWith('[]');

  // ------------------------------------------------------------------ signature
  function checkName(name, what) {
    if (typeof name !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(name)) {
      throw new Error(`${what} "${name ?? ''}" is not a valid name. Use letters, digits and _ (not starting with a digit).`);
    }
    if (RESERVED.has(name) || /^lcdrv/i.test(name) || name.startsWith('__')) {
      throw new Error(`${what} "${name}" is a reserved word in one of the languages. Choose another name.`);
    }
  }
  function normType(t) {
    const s = String(t ?? '').trim().replace(/\s+/g, '')
      .replace(/^(integer|int32|number)$/i, 'int').replace(/^(int64|longlong)$/i, 'long')
      .replace(/^(boolean)$/i, 'bool').replace(/^(str|String)$/, 'string')
      .replace(/^(integer|int32|number)\[\]/i, 'int[]').replace(/^(boolean)/i, 'bool').replace(/^(str|String)\[\]$/, 'string[]');
    if (!TYPES.includes(s)) throw new Error(`Unsupported type "${t}". Allowed: ${TYPES.join(', ')}.`);
    return s;
  }
  /** Validate and canonicalize. Accepts {functionName|name, params:[{name,type}], returnType|returns}. Returns null for none. */
  function normalizeSignature(raw) {
    if (!raw) return null;
    if (typeof raw !== 'object') throw new Error('The function signature must be an object.');
    const functionName = String(raw.functionName ?? raw.name ?? '').trim();
    checkName(functionName, 'Function name');
    const params = Array.isArray(raw.params) ? raw.params : [];
    if (!params.length) throw new Error('The function needs at least one parameter.');
    if (params.length > MAX_PARAMS) throw new Error(`At most ${MAX_PARAMS} parameters.`);
    const seen = new Set([functionName.toLowerCase()]);
    const out = params.map((p, i) => {
      const name = String(p?.name ?? '').trim();
      checkName(name, `Parameter ${i + 1} name`);
      if (seen.has(name.toLowerCase())) throw new Error(`The name "${name}" is used twice.`);
      seen.add(name.toLowerCase());
      return { name, type: normType(p?.type) };
    });
    return { functionName, params: out, returnType: normType(raw.returnType ?? raw.returns) };
  }
  const sameSignature = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);

  // ------------------------------------------------------------------ stdin <-> values
  function lineReader(text) {
    const lines = String(text ?? '').split('\n').map((l) => l.replace(/\r$/, ''));
    let pos = 0;
    return {
      next: () => (pos < lines.length ? lines[pos++] : ''),
      rest: () => lines.slice(pos),
      lineNo: () => pos,
    };
  }
  function parseInt64(tok, type, where) {
    if (!/^[+-]?\d+$/.test(tok)) throw new Error(`${where}: "${tok}" is not an integer.`);
    const v = BigInt(tok);
    if (type === 'int' && (v < INT_MIN || v > INT_MAX)) throw new Error(`${where}: ${tok} does not fit in a 32-bit int (use long).`);
    if (v < LONG_MIN || v > LONG_MAX) throw new Error(`${where}: ${tok} does not fit in a 64-bit long.`);
    return type === 'int' ? Number(v) : (v >= Number.MIN_SAFE_INTEGER && v <= Number.MAX_SAFE_INTEGER ? Number(v) : v);
  }
  const toks = (line) => line.trim().split(/\s+/).filter(Boolean);
  function readCount(line, where) {
    const t = line.trim();
    if (!/^\d+$/.test(t)) throw new Error(`${where}: expected the length on its own line, found "${line}".`);
    return Number(t);
  }
  function readValue(r, type, name) {
    const where = `"${name}" (line ${r.lineNo() + 1})`;
    switch (type) {
      case 'int': case 'long': {
        const t = toks(r.next());
        if (t.length !== 1) throw new Error(`${where}: expected one integer.`);
        return parseInt64(t[0], type, where);
      }
      case 'bool': {
        const t = r.next().trim().toLowerCase();
        if (!['true', 'false', '1', '0'].includes(t)) throw new Error(`${where}: expected true or false.`);
        return t === 'true' || t === '1';
      }
      case 'string': return r.next();
      case 'int[]': case 'long[]': {
        const n = readCount(r.next(), where);
        const w2 = `"${name}" (line ${r.lineNo() + 1})`;
        const t = toks(r.next());
        if (t.length !== n) throw new Error(`${w2}: the length says ${n} but the line has ${t.length} value(s).`);
        return t.map((x) => parseInt64(x, type === 'int[]' ? 'int' : 'long', w2));
      }
      case 'string[]': {
        const n = readCount(r.next(), where);
        const out = [];
        for (let i = 0; i < n; i++) out.push(r.next());
        return out;
      }
      case 'int[][]': {
        const rc = toks(r.next());
        if (rc.length !== 2 || !rc.every((x) => /^\d+$/.test(x))) throw new Error(`${where}: expected "rows cols" on one line.`);
        const [rows, cols] = rc.map(Number);
        const out = [];
        for (let i = 0; i < rows; i++) {
          const w2 = `"${name}" row ${i + 1} (line ${r.lineNo() + 1})`;
          const t = toks(r.next());
          if (t.length !== cols) throw new Error(`${w2}: expected ${cols} value(s), found ${t.length}.`);
          out.push(t.map((x) => parseInt64(x, 'int', w2)));
        }
        return out;
      }
      default: throw new Error(`Unsupported type ${type}`);
    }
  }
  /** Parse a test's stdin into {name: value}. Throws Error with a readable message. */
  function parseInput(sig, text) {
    const r = lineReader(text);
    const values = {};
    for (const p of sig.params) values[p.name] = readValue(r, p.type, p.name);
    if (r.rest().some((l) => l.trim() !== '')) throw new Error(`Extra input after the last parameter (line ${r.lineNo() + 1}).`);
    return values;
  }
  /** Parse expected stdout into the returned value (for validation and display). */
  function parseOutput(sig, text) {
    const t = String(text ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n+$/, '');
    const type = sig.returnType;
    const lines = t === '' ? [] : t.split('\n');
    const where = 'Expected output';
    switch (type) {
      case 'int': case 'long':
        if (lines.length !== 1) throw new Error(`${where}: expected a single integer.`);
        return parseInt64(lines[0].trim(), type, where);
      case 'bool':
        if (lines.length !== 1 || !['true', 'false'].includes(lines[0].trim())) throw new Error(`${where}: expected true or false.`);
        return lines[0].trim() === 'true';
      case 'string':
        if (lines.length > 1) throw new Error(`${where}: a string result must be on one line.`);
        return lines[0] ?? '';
      case 'int[]': case 'long[]':
        if (lines.length > 1) throw new Error(`${where}: an array result is printed on ONE line, space-separated.`);
        return toks(lines[0] ?? '').map((x) => parseInt64(x, type === 'int[]' ? 'int' : 'long', where));
      case 'string[]': return lines;
      case 'int[][]': return lines.map((l) => toks(l).map((x) => parseInt64(x, 'int', where)));
      default: throw new Error(`Unsupported type ${type}`);
    }
  }

  function intText(v, type, where) {
    if (typeof v === 'string' && /^[+-]?\d+$/.test(v.trim())) v = v.trim();
    else if (typeof v === 'bigint') v = v.toString();
    else if (typeof v === 'number' && Number.isInteger(v)) v = String(v);
    else throw new Error(`${where}: expected an integer, got ${JSON.stringify(v)}.`);
    parseInt64(v, type, where);
    return v.replace(/^\+/, '');
  }
  function strText(v, where) {
    if (typeof v !== 'string') throw new Error(`${where}: expected a string, got ${JSON.stringify(v)}.`);
    if (/[\r\n]/.test(v)) throw new Error(`${where}: strings cannot contain line breaks.`);
    return v;
  }
  function boolText(v, where) {
    if (v === true || v === 'true' || v === 1) return 'true';
    if (v === false || v === 'false' || v === 0) return 'false';
    throw new Error(`${where}: expected true or false, got ${JSON.stringify(v)}.`);
  }
  function arrOf(v, where) {
    if (!Array.isArray(v)) throw new Error(`${where}: expected an array, got ${JSON.stringify(v)}.`);
    return v;
  }
  function valueLines(type, v, where) {
    switch (type) {
      case 'int': case 'long': return [intText(v, type, where)];
      case 'bool': return [boolText(v, where)];
      case 'string': return [strText(v, where)];
      case 'int[]': case 'long[]': {
        const a = arrOf(v, where);
        return [String(a.length), a.map((x, i) => intText(x, type === 'int[]' ? 'int' : 'long', `${where}[${i}]`)).join(' ')];
      }
      case 'string[]': {
        const a = arrOf(v, where);
        return [String(a.length), ...a.map((x, i) => strText(x, `${where}[${i}]`))];
      }
      case 'int[][]': {
        const a = arrOf(v, where).map((row, i) => arrOf(row, `${where}[${i}]`));
        const cols = a.length ? a[0].length : 0;
        if (a.some((row) => row.length !== cols)) throw new Error(`${where}: every row must have the same length.`);
        return [`${a.length} ${cols}`, ...a.map((row, i) => row.map((x, j) => intText(x, 'int', `${where}[${i}][${j}]`)).join(' '))];
      }
      default: throw new Error(`Unsupported type ${type}`);
    }
  }
  /** {name: value} or [values...] -> stdin text. */
  function serializeArgs(sig, args) {
    if (args == null || typeof args !== 'object') throw new Error('"args" must be an object like {"nums": [1, 2], "k": 3}.');
    const lines = [];
    sig.params.forEach((p, i) => {
      const v = Array.isArray(args) ? args[i] : args[p.name];
      if (v === undefined) throw new Error(`Missing value for parameter "${p.name}".`);
      lines.push(...valueLines(p.type, v, p.name));
    });
    return `${lines.join('\n')}\n`;
  }
  /** Returned value -> expected stdout text. */
  function serializeReturn(sig, value) {
    const t = sig.returnType;
    const where = 'Return value';
    if (t === 'int[]' || t === 'long[]') return `${arrOf(value, where).map((x, i) => intText(x, t === 'int[]' ? 'int' : 'long', `${where}[${i}]`)).join(' ')}\n`;
    if (t === 'string[]') return `${arrOf(value, where).map((x, i) => strText(x, `${where}[${i}]`)).join('\n')}\n`;
    if (t === 'int[][]') return `${arrOf(value, where).map((row, i) => arrOf(row, `${where}[${i}]`).map((x, j) => intText(x, 'int', `${where}[${i}][${j}]`)).join(' ')).join('\n')}\n`;
    return `${valueLines(t, value, where)[0]}\n`;
  }

  // ------------------------------------------------------------------ display
  function show(v) {
    if (typeof v === 'string') return JSON.stringify(v);
    if (typeof v === 'bigint') return v.toString();
    if (Array.isArray(v)) return `[${v.map(show).join(', ')}]`;
    return String(v);
  }
  function formatArgs(sig, text) {
    const v = parseInput(sig, text);
    return sig.params.map((p) => `${p.name} = ${show(v[p.name])}`).join('\n');
  }
  const formatReturn = (sig, text) => show(parseOutput(sig, text));
  const signatureText = (sig) => `${sig.functionName}(${sig.params.map((p) => `${p.name}: ${p.type}`).join(', ')}) → ${sig.returnType}`;

  function describeInputFormat(sig) {
    const how = {
      int: 'one line with the integer', long: 'one line with the integer', bool: 'one line: true or false',
      string: 'one line with the text', 'int[]': 'a line with the length n, then a line with the n numbers',
      'long[]': 'a line with the length n, then a line with the n numbers', 'string[]': 'a line with the length n, then n lines (one string each)',
      'int[][]': 'a line "rows cols", then one line per row',
    };
    return sig.params.map((p) => `${p.name} (${p.type}): ${how[p.type]}`).join('\n');
  }

  // ------------------------------------------------------------------ starter code
  const TY = {
    c: { int: 'int', long: 'long long', bool: 'bool', string: 'char*', 'int[]': 'int*', 'long[]': 'long long*', 'string[]': 'char**', 'int[][]': 'int**' },
    cpp: { int: 'int', long: 'long long', bool: 'bool', string: 'string', 'int[]': 'vector<int>', 'long[]': 'vector<long long>', 'string[]': 'vector<string>', 'int[][]': 'vector<vector<int>>' },
    java: { int: 'int', long: 'long', bool: 'boolean', string: 'String', 'int[]': 'int[]', 'long[]': 'long[]', 'string[]': 'String[]', 'int[][]': 'int[][]' },
    python: { int: 'int', long: 'int', bool: 'bool', string: 'str', 'int[]': 'list[int]', 'long[]': 'list[int]', 'string[]': 'list[str]', 'int[][]': 'list[list[int]]' },
    javascript: { int: 'number', long: 'number', bool: 'boolean', string: 'string', 'int[]': 'number[]', 'long[]': 'number[]', 'string[]': 'string[]', 'int[][]': 'number[][]' },
};
  const DEFAULT_RET = {
    cpp: { int: '0', long: '0', bool: 'false', string: '""', 'int[]': '{}', 'long[]': '{}', 'string[]': '{}', 'int[][]': '{}' },
    java: { int: '0', long: '0', bool: 'false', string: '""', 'int[]': 'new int[0]', 'long[]': 'new long[0]', 'string[]': 'new String[0]', 'int[][]': 'new int[0][0]' },
    python: { int: '0', long: '0', bool: 'False', string: '""', 'int[]': '[]', 'long[]': '[]', 'string[]': '[]', 'int[][]': '[]' },
    javascript: { int: '0', long: '0', bool: 'false', string: "''", 'int[]': '[]', 'long[]': '[]', 'string[]': '[]', 'int[][]': '[]' },
};

  function cParams(sig) {
    const ps = [];
    for (const p of sig.params) {
      ps.push(`${TY.c[p.type]} ${p.name}`);
      if (p.type === 'int[][]') ps.push(`int ${p.name}_rows`, `int ${p.name}_cols`);
      else if (isArr(p.type)) ps.push(`int ${p.name}_count`);
    }
    if (sig.returnType === 'int[][]') ps.push('int* result_rows', 'int* result_cols');
    else if (isArr(sig.returnType)) ps.push('int* result_count');
    return ps.join(', ');
  }

  function stub(sig, lang) {
    const f = sig.functionName;
    const rt = sig.returnType;
    switch (lang) {
      case 'c': {
        const notes = [' * Complete the function below. Reading input and printing the result are done for you.'];
        for (const p of sig.params) {
          if (p.type === 'int[][]') notes.push(` * ${p.name} has ${p.name}_rows rows and ${p.name}_cols columns.`);
          else if (isArr(p.type)) notes.push(` * ${p.name} has ${p.name}_count elements.`);
        }
        if (rt === 'int[][]') notes.push(' * Return a malloc\'ed array of malloc\'ed rows and set *result_rows and *result_cols.');
        else if (isArr(rt)) notes.push(' * Return a malloc\'ed array and set *result_count to its length.');
        else if (rt === 'string') notes.push(' * Return a malloc\'ed (or string-literal) null-terminated string.');
        let body = '    // Write your code here\n';
        if (rt === 'int[][]') body += '    *result_rows = 0;\n    *result_cols = 0;\n    return NULL;\n';
        else if (isArr(rt)) body += '    *result_count = 0;\n    return NULL;\n';
        else body += `    return ${{ int: '0', long: '0', bool: 'false', string: '""' }[rt]};\n`;
        return `#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#include <stdbool.h>\n\n/*\n${notes.join('\n')}\n * Do not write a main() function.\n */\n${TY.c[rt]} ${f}(${cParams(sig)}) {\n${body}}\n`;
      }
      case 'cpp':
        return `#include <bits/stdc++.h>\nusing namespace std;\n\n// Complete the function below. Reading input and printing the result are done for you.\n// Do not write a main() function.\n${TY.cpp[rt]} ${f}(${sig.params.map((p) => `${TY.cpp[p.type]} ${p.name}`).join(', ')}) {\n    // Write your code here\n    return ${DEFAULT_RET.cpp[rt]};\n}\n`;
      case 'java':
        return `import java.util.*;\n\nclass Solution {\n    // Complete the method below. Reading input and printing the result are done for you.\n    // Do not write a main() method; keep the class name Solution.\n    public ${TY.java[rt]} ${f}(${sig.params.map((p) => `${TY.java[p.type]} ${p.name}`).join(', ')}) {\n        // Write your code here\n        return ${DEFAULT_RET.java[rt]};\n    }\n}\n`;
      case 'python':
        return `# Complete the function below. Reading input and printing the result are done for you.\n\ndef ${f}(${sig.params.map((p) => `${p.name}: ${TY.python[p.type]}`).join(', ')}) -> ${TY.python[rt]}:\n    # Write your code here\n    return ${DEFAULT_RET.python[rt]}\n`;
      case 'javascript':
        return `// Complete the function below. Reading input and printing the result are done for you.\n\n/**\n${sig.params.map((p) => ` * @param {${TY.javascript[p.type]}} ${p.name}`).join('\n')}\n * @return {${TY.javascript[rt]}}\n */\nfunction ${f}(${sig.params.map((p) => p.name).join(', ')}) {\n    // Write your code here\n    return ${DEFAULT_RET.javascript[rt]};\n}\n`;
      default: return '';
    }
  }
  const stubs = (sig) => Object.fromEntries(['c', 'cpp', 'java', 'python', 'javascript'].map((l) => [l, stub(sig, l)]));

  // ------------------------------------------------------------------ hidden drivers
  // Every driver reads all stdin as lines, parses the parameters, sends anything the
  // candidate prints to stderr while their function runs, then prints the return value.

  function pyDriver(sig) {
    const rd = { int: 'int(lcdrv_line().strip())', long: 'int(lcdrv_line().strip())', bool: "lcdrv_line().strip().lower() in ('true', '1')", string: 'lcdrv_line()' };
    const reads = sig.params.map((p, i) => {
      const v = `lcdrv_a${i}`;
      if (rd[p.type]) return `    ${v} = ${rd[p.type]}`;
      if (p.type === 'string[]') return `    ${v} = [lcdrv_line() for _ in range(int(lcdrv_line().strip()))]`;
      if (p.type === 'int[][]') return `    lcdrv_r, lcdrv_c = map(int, lcdrv_line().split())\n    ${v} = [[int(x) for x in lcdrv_line().split()][:lcdrv_c] for _ in range(lcdrv_r)]`;
      return `    lcdrv_n = int(lcdrv_line().strip())\n    ${v} = [int(x) for x in lcdrv_line().split()][:lcdrv_n]`;
    });
    const out = {
      int: 'str(lcdrv_res)', long: 'str(lcdrv_res)', bool: "'true' if lcdrv_res else 'false'", string: "'' if lcdrv_res is None else str(lcdrv_res)",
      'int[]': "' '.join(map(str, lcdrv_res or []))", 'long[]': "' '.join(map(str, lcdrv_res or []))",
      'string[]': "'\\n'.join(map(str, lcdrv_res or []))", 'int[][]': "'\\n'.join(' '.join(map(str, row)) for row in (lcdrv_res or []))",
    }[sig.returnType];
    return `

# ---- driver added by the platform (not visible to candidates) ----
def lcdrv_main():
    import sys as lcdrv_sys
    lcdrv_lines = lcdrv_sys.stdin.read().split('\\n')
    lcdrv_pos = [0]
    def lcdrv_line():
        if lcdrv_pos[0] < len(lcdrv_lines):
            lcdrv_pos[0] += 1
            return lcdrv_lines[lcdrv_pos[0] - 1].rstrip('\\r')
        return ''
${reads.join('\n')}
    lcdrv_out = lcdrv_sys.stdout
    lcdrv_sys.stdout = lcdrv_sys.stderr
    try:
        lcdrv_res = ${sig.functionName}(${sig.params.map((_, i) => `lcdrv_a${i}`).join(', ')})
    finally:
        lcdrv_sys.stdout.flush()
        lcdrv_sys.stdout = lcdrv_out
    lcdrv_out.write(${out} + '\\n')
    lcdrv_out.flush()

lcdrv_main()
`;
  }

  function jsDriver(sig) {
    const reads = sig.params.map((p, i) => {
      const v = `lcdrv_a${i}`;
      switch (p.type) {
        case 'int': case 'long': return `  const ${v} = Number(lcdrvLine().trim());`;
        case 'bool': return `  const ${v} = ['true', '1'].includes(lcdrvLine().trim().toLowerCase());`;
        case 'string': return `  const ${v} = lcdrvLine();`;
        case 'string[]': return `  const ${v} = []; for (let n = Number(lcdrvLine().trim()), i = 0; i < n; i++) ${v}.push(lcdrvLine());`;
        case 'int[][]': return `  const ${v} = []; { const [r, c] = lcdrvToks(); for (let i = 0; i < r; i++) ${v}.push(lcdrvToks().slice(0, c)); }`;
        default: return `  const ${v} = (() => { const n = Number(lcdrvLine().trim()); return lcdrvToks().slice(0, n); })();`;
      }
    });
    const out = {
      int: 'String(lcdrv_res)', long: 'String(lcdrv_res)', bool: "(lcdrv_res ? 'true' : 'false')", string: "(lcdrv_res == null ? '' : String(lcdrv_res))",
      'int[]': "(lcdrv_res || []).join(' ')", 'long[]': "(lcdrv_res || []).join(' ')", 'string[]': "(lcdrv_res || []).join('\\n')",
      'int[][]': "(lcdrv_res || []).map((row) => row.join(' ')).join('\\n')",
    }[sig.returnType];
    return `

// ---- driver added by the platform (not visible to candidates) ----
;(function lcdrvMain() {
  const lcdrvLines = require('fs').readFileSync(0, 'utf8').split('\\n').map((l) => l.replace(/\\r$/, ''));
  let lcdrvPos = 0;
  const lcdrvLine = () => (lcdrvPos < lcdrvLines.length ? lcdrvLines[lcdrvPos++] : '');
  const lcdrvToks = () => lcdrvLine().trim().split(/\\s+/).filter(Boolean).map(Number);
${reads.join('\n')}
  const lcdrvLog = console.log, lcdrvInfo = console.info, lcdrvWrite = process.stdout.write;
  console.log = console.error; console.info = console.error;
  process.stdout.write = process.stderr.write.bind(process.stderr);
  let lcdrv_res;
  try { lcdrv_res = ${sig.functionName}(${sig.params.map((_, i) => `lcdrv_a${i}`).join(', ')}); }
  finally { console.log = lcdrvLog; console.info = lcdrvInfo; process.stdout.write = lcdrvWrite; }
  process.stdout.write(${out} + '\\n');
})();
`;
  }

  function javaDriver(sig) {
    const reads = sig.params.map((p, i) => {
      const v = `lcdrv_a${i}`;
      switch (p.type) {
        case 'int': return `        int ${v} = Integer.parseInt(lcdrvLine().trim());`;
        case 'long': return `        long ${v} = Long.parseLong(lcdrvLine().trim());`;
        case 'bool': { return `        String lcdrv_b${i} = lcdrvLine().trim(); boolean ${v} = lcdrv_b${i}.equalsIgnoreCase("true") || lcdrv_b${i}.equals("1");`; }
        case 'string': return `        String ${v} = lcdrvLine();`;
        case 'int[]': case 'long[]': {
          const el = p.type === 'int[]' ? 'int' : 'long';
          const parse = p.type === 'int[]' ? 'Integer.parseInt' : 'Long.parseLong';
          return `        int lcdrv_n${i} = Integer.parseInt(lcdrvLine().trim()); String[] lcdrv_t${i} = lcdrvToks();\n        ${el}[] ${v} = new ${el}[lcdrv_n${i}];\n        for (int i = 0; i < lcdrv_n${i}; i++) ${v}[i] = ${parse}(lcdrv_t${i}[i]);`;
        }
        case 'string[]': return `        int lcdrv_n${i} = Integer.parseInt(lcdrvLine().trim());\n        String[] ${v} = new String[lcdrv_n${i}];\n        for (int i = 0; i < lcdrv_n${i}; i++) ${v}[i] = lcdrvLine();`;
        case 'int[][]': return `        String[] lcdrv_rc${i} = lcdrvToks(); int lcdrv_r${i} = Integer.parseInt(lcdrv_rc${i}[0]), lcdrv_c${i} = Integer.parseInt(lcdrv_rc${i}[1]);\n        int[][] ${v} = new int[lcdrv_r${i}][lcdrv_c${i}];\n        for (int i = 0; i < lcdrv_r${i}; i++) { String[] t = lcdrvToks(); for (int j = 0; j < lcdrv_c${i}; j++) ${v}[i][j] = Integer.parseInt(t[j]); }`;
        default: return '';
      }
    });
    const jt = TY.java[sig.returnType];
    const out = {
      int: 'sb.append(lcdrv_res);', long: 'sb.append(lcdrv_res);', bool: 'sb.append(lcdrv_res ? "true" : "false");',
      string: 'sb.append(lcdrv_res == null ? "" : lcdrv_res);',
      'int[]': 'if (lcdrv_res != null) for (int i = 0; i < lcdrv_res.length; i++) { if (i > 0) sb.append(\' \'); sb.append(lcdrv_res[i]); }',
      'long[]': 'if (lcdrv_res != null) for (int i = 0; i < lcdrv_res.length; i++) { if (i > 0) sb.append(\' \'); sb.append(lcdrv_res[i]); }',
      'string[]': 'if (lcdrv_res != null) for (int i = 0; i < lcdrv_res.length; i++) { if (i > 0) sb.append(\'\\n\'); sb.append(lcdrv_res[i]); }',
      'int[][]': 'if (lcdrv_res != null) for (int i = 0; i < lcdrv_res.length; i++) { if (i > 0) sb.append(\'\\n\'); for (int j = 0; j < lcdrv_res[i].length; j++) { if (j > 0) sb.append(\' \'); sb.append(lcdrv_res[i][j]); } }',
    }[sig.returnType];
    return `

// ---- driver added by the platform (not visible to candidates) ----
public class Main {
    static java.util.List<String> lcdrvLines = new java.util.ArrayList<>();
    static int lcdrvPos = 0;
    static String lcdrvLine() { return lcdrvPos < lcdrvLines.size() ? lcdrvLines.get(lcdrvPos++) : ""; }
    static String[] lcdrvToks() { String s = lcdrvLine().trim(); return s.isEmpty() ? new String[0] : s.split("\\\\s+"); }
    public static void main(String[] lcdrvArgs) throws Exception {
        java.io.BufferedReader br = new java.io.BufferedReader(new java.io.InputStreamReader(System.in, java.nio.charset.StandardCharsets.UTF_8));
        for (String s; (s = br.readLine()) != null; ) lcdrvLines.add(s);
${reads.join('\n')}
        java.io.PrintStream lcdrvOut = System.out;
        System.setOut(System.err);
        ${jt} lcdrv_res;
        try { lcdrv_res = new Solution().${sig.functionName}(${sig.params.map((_, i) => `lcdrv_a${i}`).join(', ')}); }
        finally { System.out.flush(); System.setOut(lcdrvOut); }
        StringBuilder sb = new StringBuilder();
        ${out}
        sb.append('\\n');
        lcdrvOut.write(sb.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
        lcdrvOut.flush();
    }
}
`;
  }

  function cppDriver(sig) {
    const reads = sig.params.map((p, i) => {
      const v = `lcdrv_a${i}`;
      switch (p.type) {
        case 'int': return `    int ${v} = (int)std::stoll(lcdrv_line());`;
        case 'long': return `    long long ${v} = std::stoll(lcdrv_line());`;
        case 'bool': return `    bool ${v} = lcdrv_bool(lcdrv_line());`;
        case 'string': return `    std::string ${v} = lcdrv_line();`;
        case 'int[]': case 'long[]': {
          const el = p.type === 'int[]' ? 'int' : 'long long';
          return `    long long lcdrv_n${i} = std::stoll(lcdrv_line()); std::vector<long long> lcdrv_t${i} = lcdrv_toks(lcdrv_line());\n    std::vector<${el}> ${v};\n    for (long long i = 0; i < lcdrv_n${i} && i < (long long)lcdrv_t${i}.size(); i++) ${v}.push_back((${el})lcdrv_t${i}[i]);`;
        }
        case 'string[]': return `    long long lcdrv_n${i} = std::stoll(lcdrv_line());\n    std::vector<std::string> ${v};\n    for (long long i = 0; i < lcdrv_n${i}; i++) ${v}.push_back(lcdrv_line());`;
        case 'int[][]': return `    std::vector<long long> lcdrv_rc${i} = lcdrv_toks(lcdrv_line());\n    std::vector<std::vector<int>> ${v};\n    for (long long i = 0; i < lcdrv_rc${i}.at(0); i++) { std::vector<long long> t = lcdrv_toks(lcdrv_line()); std::vector<int> row; for (long long j = 0; j < lcdrv_rc${i}.at(1) && j < (long long)t.size(); j++) row.push_back((int)t[j]); ${v}.push_back(row); }`;
        default: return '';
      }
    });
    const out = {
      int: 'std::cout << lcdrv_res;', long: 'std::cout << lcdrv_res;', bool: 'std::cout << (lcdrv_res ? "true" : "false");',
      string: 'std::cout << lcdrv_res;',
      'int[]': 'for (size_t i = 0; i < lcdrv_res.size(); i++) { if (i) std::cout << \' \'; std::cout << lcdrv_res[i]; }',
      'long[]': 'for (size_t i = 0; i < lcdrv_res.size(); i++) { if (i) std::cout << \' \'; std::cout << lcdrv_res[i]; }',
      'string[]': 'for (size_t i = 0; i < lcdrv_res.size(); i++) { if (i) std::cout << \'\\n\'; std::cout << lcdrv_res[i]; }',
      'int[][]': 'for (size_t i = 0; i < lcdrv_res.size(); i++) { if (i) std::cout << \'\\n\'; for (size_t j = 0; j < lcdrv_res[i].size(); j++) { if (j) std::cout << \' \'; std::cout << lcdrv_res[i][j]; } }',
    }[sig.returnType];
    return `
#line 1 "(driver)"
// ---- driver added by the platform (not visible to candidates) ----
static std::vector<std::string> lcdrv_lines; static size_t lcdrv_pos = 0;
static std::string lcdrv_line() { return lcdrv_pos < lcdrv_lines.size() ? lcdrv_lines[lcdrv_pos++] : std::string(); }
static std::vector<long long> lcdrv_toks(const std::string& s) { std::istringstream is(s); std::vector<long long> v; long long x; while (is >> x) v.push_back(x); return v; }
static bool lcdrv_bool(std::string s) { s.erase(0, s.find_first_not_of(" \\t")); return !s.empty() && (s[0] == 't' || s[0] == 'T' || s[0] == '1'); }
int main() {
    { std::ostringstream os; os << std::cin.rdbuf(); std::string all = os.str(); size_t st = 0;
      for (;;) { size_t nl = all.find('\\n', st); std::string l = all.substr(st, nl == std::string::npos ? std::string::npos : nl - st);
        if (!l.empty() && l.back() == '\\r') l.pop_back(); lcdrv_lines.push_back(l); if (nl == std::string::npos) break; st = nl + 1; } }
${reads.join('\n')}
    std::cout.flush(); fflush(stdout);
    int lcdrv_fd = dup(1); dup2(2, 1);
    auto lcdrv_res = ${sig.functionName}(${sig.params.map((_, i) => `lcdrv_a${i}`).join(', ')});
    std::cout.flush(); fflush(stdout); dup2(lcdrv_fd, 1); close(lcdrv_fd);
    ${out}
    std::cout << '\\n';
    std::cout.flush();
    return 0;
}
`;
  }

  function cDriver(sig) {
    const reads = []; const args = [];
    sig.params.forEach((p, i) => {
      const v = `lcdrv_a${i}`;
      switch (p.type) {
        case 'int': reads.push(`    int ${v} = (int)strtoll(lcdrv_line(), NULL, 10);`); args.push(v); break;
        case 'long': reads.push(`    long long ${v} = strtoll(lcdrv_line(), NULL, 10);`); args.push(v); break;
        case 'bool': reads.push(`    bool ${v} = lcdrv_bool(lcdrv_line());`); args.push(v); break;
        case 'string': reads.push(`    char *${v} = strdup(lcdrv_line());`); args.push(v); break;
        case 'int[]': case 'long[]': {
          const el = p.type === 'int[]' ? 'int' : 'long long';
          reads.push(`    int ${v}_n = (int)strtoll(lcdrv_line(), NULL, 10); int ${v}_k; long long *${v}_t = lcdrv_toks(lcdrv_line(), &${v}_k);
    ${el} *${v} = malloc(sizeof(${el}) * (${v}_n + 1));
    for (int i = 0; i < ${v}_n; i++) ${v}[i] = i < ${v}_k ? (${el})${v}_t[i] : 0;`);
          args.push(v, `${v}_n`); break;
        }
        case 'string[]':
          reads.push(`    int ${v}_n = (int)strtoll(lcdrv_line(), NULL, 10);
    char **${v} = malloc(sizeof(char *) * (${v}_n + 1));
    for (int i = 0; i < ${v}_n; i++) ${v}[i] = strdup(lcdrv_line());`);
          args.push(v, `${v}_n`); break;
        case 'int[][]':
          reads.push(`    int ${v}_k; long long *${v}_rc = lcdrv_toks(lcdrv_line(), &${v}_k);
    int ${v}_r = ${v}_k > 0 ? (int)${v}_rc[0] : 0, ${v}_c = ${v}_k > 1 ? (int)${v}_rc[1] : 0;
    int **${v} = malloc(sizeof(int *) * (${v}_r + 1));
    for (int i = 0; i < ${v}_r; i++) { int k; long long *t = lcdrv_toks(lcdrv_line(), &k); ${v}[i] = malloc(sizeof(int) * (${v}_c + 1)); for (int j = 0; j < ${v}_c; j++) ${v}[i][j] = j < k ? (int)t[j] : 0; }`);
          args.push(v, `${v}_r`, `${v}_c`); break;
        default: break;
      }
    });
    const rt = sig.returnType;
    if (rt === 'int[][]') args.push('&lcdrv_rr', '&lcdrv_rc');
    else if (isArr(rt)) args.push('&lcdrv_rn');
    const out = {
      int: 'printf("%d", lcdrv_res);', long: 'printf("%lld", lcdrv_res);', bool: 'printf("%s", lcdrv_res ? "true" : "false");',
      string: 'printf("%s", lcdrv_res ? lcdrv_res : "");',
      'int[]': 'for (int i = 0; i < lcdrv_rn; i++) printf(i ? " %d" : "%d", lcdrv_res[i]);',
      'long[]': 'for (int i = 0; i < lcdrv_rn; i++) printf(i ? " %lld" : "%lld", lcdrv_res[i]);',
      'string[]': 'for (int i = 0; i < lcdrv_rn; i++) printf(i ? "\\n%s" : "%s", lcdrv_res[i] ? lcdrv_res[i] : "");',
      'int[][]': 'for (int i = 0; i < lcdrv_rr; i++) { if (i) printf("\\n"); for (int j = 0; j < lcdrv_rc; j++) printf(j ? " %d" : "%d", lcdrv_res[i][j]); }',
    }[rt];
    return `
#line 1 "(driver)"
/* ---- driver added by the platform (not visible to candidates) ---- */
static char **lcdrv_lines; static int lcdrv_nlines = 0, lcdrv_pos = 0;
static char lcdrv_empty[1] = "";
static char *lcdrv_line(void) { return lcdrv_pos < lcdrv_nlines ? lcdrv_lines[lcdrv_pos++] : lcdrv_empty; }
static long long *lcdrv_toks(char *s, int *count) {
    int cap = 16, n = 0; long long *v = malloc(sizeof(long long) * cap); char *end;
    for (;;) { long long x = strtoll(s, &end, 10); if (end == s) break; if (n == cap) { cap *= 2; v = realloc(v, sizeof(long long) * cap); } v[n++] = x; s = end; }
    *count = n; return v;
}
static bool lcdrv_bool(const char *s) { while (*s == ' ' || *s == '\\t') s++; return *s == 't' || *s == 'T' || *s == '1'; }
int main(void) {
    size_t cap = 1 << 16, len = 0, k; char *buf = malloc(cap);
    while ((k = fread(buf + len, 1, cap - len - 1, stdin)) > 0) { len += k; if (len + 1 >= cap) { cap *= 2; buf = realloc(buf, cap); } }
    buf[len] = 0;
    int n = 1; for (size_t i = 0; i < len; i++) if (buf[i] == '\\n') n++;
    lcdrv_lines = malloc(sizeof(char *) * n);
    for (char *p = buf;;) { char *nl = strchr(p, '\\n'); if (nl) *nl = 0; size_t l = strlen(p); if (l && p[l - 1] == '\\r') p[l - 1] = 0; lcdrv_lines[lcdrv_nlines++] = p; if (!nl) break; p = nl + 1; }
${reads.join('\n')}
    int lcdrv_rn = 0, lcdrv_rr = 0, lcdrv_rc = 0; (void)lcdrv_rn; (void)lcdrv_rr; (void)lcdrv_rc;
    fflush(stdout);
    int lcdrv_fd = dup(1); dup2(2, 1);
    ${TY.c[rt]} lcdrv_res = ${sig.functionName}(${args.join(', ')});
    fflush(stdout); dup2(lcdrv_fd, 1); close(lcdrv_fd);
    ${out}
    printf("\\n");
    fflush(stdout);
    return 0;
}
`;
  }

  /** The complete source file compiled/run in the sandbox for function mode. */
  function buildSource(sig, lang, code) {
    code = String(code ?? '');
    if (!code.endsWith('\n')) code += '\n';
    switch (lang) {
      case 'python': return code + pyDriver(sig);
      case 'javascript': return code + jsDriver(sig);
      // "public class Solution" would have to live in Solution.java; drop "public" without changing line numbers.
      case 'java': return code.replace(/^(\s*)public(\s+)((?:final\s+)?class\s+Solution\b)/m, '$1$2$3') + javaDriver(sig);
      case 'cpp': return `#include <bits/stdc++.h>\n#include <unistd.h>\n#line 1 "main.cpp"\n${code}${cppDriver(sig)}`;
      case 'c': return `#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#include <stdbool.h>\n#include <unistd.h>\n#line 1 "main.c"\n${code}${cDriver(sig)}`;
      default: throw new Error(`Unsupported language ${lang}`);
    }
  }

export {
  TYPES, TYPE_LABELS, MAX_PARAMS, normalizeSignature, sameSignature, parseInput, parseOutput,
  serializeArgs, serializeReturn, formatArgs, formatReturn, signatureText, describeInputFormat,
  stub, stubs, buildSource,
};
