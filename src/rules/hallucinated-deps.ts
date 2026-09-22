import { npmDepsFor } from '../core/types'
import type { ProjectContext } from '../core/types'
import { forEachCodeLine } from '../core/analyze'
import { defineRule, mk, isTestFile } from './define'
import type { Finding, RuleContext } from '../core/types'

const TYPING_SHIMS = new Set(['typing_extensions', 'importlib_metadata', 'backports'])

const NODE_BUILTINS = new Set([
  'assert', 'async_hooks', 'buffer', 'child_process', 'cluster', 'console', 'constants',
  'crypto', 'dgram', 'diagnostics_channel', 'dns', 'domain', 'events', 'fs', 'http',
  'http2', 'https', 'inspector', 'module', 'net', 'os', 'path', 'perf_hooks', 'process',
  'punycode', 'querystring', 'readline', 'repl', 'stream', 'string_decoder', 'sys', 'test',
  'timers', 'tls', 'trace_events', 'tty', 'url', 'util', 'v8', 'vm', 'wasi', 'worker_threads', 'zlib',
  'node:fs', 'node:path', 'node:http', 'node:crypto', 'node:os', 'node:util', 'node:url',
])

const PYTHON_STDLIB = new Set(
  ('abc argparse array ast asyncio atexit base64 bisect builtins bz2 calendar cmath cmd code ' +
    'codecs codeop collections colorsys concurrent configparser contextlib contextvars copy copyreg csv ctypes ' +
    'curses dataclasses datetime decimal difflib dis doctest email encodings enum errno faulthandler ' +
    'fcntl filecmp fileinput fnmatch fractions ftplib functools gc getopt getpass gettext glob graphlib ' +
    'grp gzip hashlib heapq hmac html http idlelib importlib inspect io ipaddress itertools json keyword ' +
    'linecache locale logging lzma mailbox math mimetypes mmap multiprocessing netrc numbers operator ' +
    'optparse os pathlib pdb pickle pipe platform pty pwd py_compile queue quopri random re readline reprlib resource ' +
    'rlcompleter runpy sched secrets select selectors shelve shlex shutil signal site smtplib socket ' +
    'socketsspool sqlite3 ssl stat statistics string stringprep struct subprocess symtable sys sysconfig ' +
    'tabnanny tarfile tempfile termtest textwrap threading time timeit tkinter token tokenize tomllib ' +
    'trace traceback tracemalloc tty types typing unicodedata unittest urllib uuid venv warnings wave weakref ' +
    'webbrowser winreg winsound wsgiref xml xmlrpc zipapp zipfile zipimport zlib zoneinfo __future__').split(/\s+/),
)

function pkgBase(spec: string): string | null {
  if (spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('#')) return null
  if (spec.startsWith('@/') || spec.startsWith('@@/') || spec.startsWith('~') || spec.startsWith('virtual:')) return null
  if (spec.startsWith('@')) {
    const parts = spec.split('/')
    if (parts.length < 2) return null
    return parts.slice(0, 2).join('/')
  }
  return spec.split('/')[0]!
}

function hasLocalFile(ctx: ProjectContext, relPath: string, base: string): boolean {
  for (const f of ctx.files) {
    const dir = relPath.includes('/') ? relPath.slice(0, relPath.lastIndexOf('/')) : ''
    const prefix = dir ? dir + '/' : ''
    if (f === `${prefix}${base}.ts` || f === `${prefix}${base}.tsx` || f === `${prefix}${base}.js`) return true
    if (f.startsWith(`${prefix}${base}/`)) return true
    if (f === `src/${base}.ts` || f === `src/${base}/index.ts` || f.startsWith(`src/${base}/`)) return true
  }
  return false
}

export const hallucinatedDeps = defineRule(
  'hallucinated-deps',
  'Phantom imports',
  'Imports of packages that exist in no manifest of this project. Models invent plausible library names; the build breaks on day one.',
  'high',
  1.4,
  (ctx) => {
    const out: Finding[] = []
    const { language, relPath, source, project } = ctx
    if (isTestFile(relPath)) return out

    if (['typescript', 'javascript'].includes(language)) {
      const deps = npmDepsFor(project, relPath)
      if (deps.size === 0 && project.dirDeps.length === 0) return out // no manifest to check against
      const specs = new Set<string>()
      for (const mm of source.matchAll(/(?:import\s[^'"();]*?from\s*|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g)) specs.add(mm[1]!)
      for (const mm of source.matchAll(/export\s[^'"();]*?from\s*['"]([^'"]+)['"]/g)) specs.add(mm[1]!)
      for (const spec of specs) {
        const base = pkgBase(spec)
        if (!base || NODE_BUILTINS.has(base) || base.startsWith('node:')) continue
        if (deps.has(base)) continue
        if (hasLocalFile(project, relPath, spec.replace(/^@[^/]*\//, ''))) continue
        out.push(mk(hallucinatedDeps, ctx, lineOf(source, spec), `'${spec}' is imported but declared nowhere (package.json)`, 0.7))
      }
      return out
    }

    if (language === 'python') {
      const hasManifest = [...project.files].some(
        (f) => /requirements[^/]*\.txt$/.test(f) || (f === 'pyproject.toml' || f.endsWith('/pyproject.toml') || f.endsWith('setup.py')),
      )
      if (!hasManifest) return out
      forEachCodeLine(ctx, (raw, i) => {
        const mm = raw.match(/^\s*(?:from\s+([.\w]+)\s+import|import\s+([.\w]+))/)
        if (!mm) return
        const mod = (mm[1] ?? mm[2] ?? '').trim()
        if (!mod || mod.startsWith('.')) return
        const top = mod.split('.')[0]!
        if (top.startsWith('_')) return // _typeshed, _collections_abc, ...
        if (TYPING_SHIMS.has(top)) return
        if (PYTHON_STDLIB.has(top)) return
        if (project.pythonDeps.has(top.toLowerCase().replace(/-/g, '_'))) return
        // conditional/optional import: inside a try or followed by except ImportError nearby
        for (let j = Math.max(0, i - 3); j < i; j++) {
          if (/^\s*try\s*:/.test(ctx.lines[j]!)) return
        }
        for (let j = i + 1; j <= Math.min(ctx.lines.length - 1, i + 6); j++) {
          if (/except\b.*ImportError/.test(ctx.lines[j]!)) return
        }
        const dir = relPath.includes('/') ? relPath.slice(0, relPath.lastIndexOf('/') + 1) : ''
        if (project.files.has(`${dir}${top}.py`) || project.files.has(`${dir}${top}/__init__.py`)) return
        let local = false
        for (const f of project.files) {
          if (f === `${top}.py` || f.endsWith(`/${top}.py`) || f === `${top}/__init__.py` || f.endsWith(`/${top}/__init__.py`)) {
            local = true
            break
          }
        }
        if (local) return
        out.push(mk(hallucinatedDeps, ctx, i, `'${mod}' is imported but in no requirements/pyproject`, 0.55))
      })
      return out
    }
    return out
  },
)

function lineOf(source: string, needle: string): number {
  const idx = source.indexOf(needle)
  if (idx === -1) return 0
  let line = 0
  for (let i = 0; i < idx; i++) if (source[i] === '\n') line++
  return line
}
