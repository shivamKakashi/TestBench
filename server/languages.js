'use strict';
// Language definitions. All commands run INSIDE the sandbox container (see sandbox/Dockerfile),
// with the candidate's working directory mounted at /box.

const LANGUAGES = {
  c: {
    id: 'c',
    label: 'C (gcc, C17)',
    file: 'main.c',
    mode: 'text/x-csrc',
    compile: ['gcc', '-O2', '-std=gnu17', '-pipe', '-o', 'main', 'main.c', '-lm'],
    run: () => ['./main'],
    memOverheadMb: 0,
    template: `#include <stdio.h>

int main(void) {
    // Read from stdin, write to stdout.
    int a, b;
    if (scanf("%d %d", &a, &b) == 2) {
        printf("%d\\n", a + b);
    }
    return 0;
}
`,
  },
  cpp: {
    id: 'cpp',
    label: 'C++ (g++, C++17)',
    file: 'main.cpp',
    mode: 'text/x-c++src',
    compile: ['g++', '-O2', '-std=gnu++17', '-pipe', '-o', 'main', 'main.cpp'],
    run: () => ['./main'],
    memOverheadMb: 0,
    template: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    // Read from stdin, write to stdout.
    long long a, b;
    if (cin >> a >> b) cout << a + b << "\\n";
    return 0;
}
`,
  },
  javascript: {
    id: 'javascript',
    label: 'JavaScript (Node.js)',
    file: 'main.js',
    mode: 'text/javascript',
    compile: ['node', '--check', 'main.js'], // syntax check only
    run: (memMb) => ['node', `--max-old-space-size=${Math.max(16, memMb)}`, 'main.js'],
    memOverheadMb: 64,
    template: `// Read all of stdin, write to stdout.
const data = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/);
const a = Number(data[0]), b = Number(data[1]);
console.log(a + b);
`,
  },
  java: {
    id: 'java',
    label: 'Java (OpenJDK)',
    file: 'Main.java',
    mode: 'text/x-java',
    compile: ['javac', '-J-Xmx512m', '-encoding', 'UTF-8', 'Main.java'],
    run: (memMb) => ['java', `-Xmx${Math.max(16, memMb)}m`, '-Xss64m', '-XX:+UseSerialGC',
      '-XX:TieredStopAtLevel=1', '-XX:-UsePerfData', '-Xshare:auto', '-cp', '.', 'Main'],
    memOverheadMb: 192, // JVM metaspace, code cache, thread stacks on top of the heap
    template: `import java.io.*;
import java.util.*;

// The class must be named Main.
public class Main {
    public static void main(String[] args) throws IOException {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        StringTokenizer st = new StringTokenizer(br.readLine());
        long a = Long.parseLong(st.nextToken());
        long b = Long.parseLong(st.nextToken());
        System.out.println(a + b);
    }
}
`,
  },
  python: {
    id: 'python',
    label: 'Python 3',
    file: 'main.py',
    mode: 'text/x-python',
    // Syntax check without writing __pycache__ into the work dir.
    compile: ['python3', '-c', [
      'import sys, traceback',
      'try:',
      "    compile(open('main.py', encoding='utf-8').read(), 'main.py', 'exec')",
      'except (SyntaxError, ValueError) as e:',
      "    sys.stderr.write(''.join(traceback.format_exception_only(type(e), e)))",
      '    sys.exit(1)',
    ].join('\n')],
    run: () => ['python3', '-B', 'main.py'],
    memOverheadMb: 16,
    template: `import sys

def main():
    data = sys.stdin.read().split()
    a, b = int(data[0]), int(data[1])
    print(a + b)

main()
`,
  },
};

const LANGUAGE_IDS = Object.keys(LANGUAGES);

function publicLanguageList() {
  return LANGUAGE_IDS.map((id) => ({
    id, label: LANGUAGES[id].label, mode: LANGUAGES[id].mode, template: LANGUAGES[id].template,
  }));
}

module.exports = { LANGUAGES, LANGUAGE_IDS, publicLanguageList };
