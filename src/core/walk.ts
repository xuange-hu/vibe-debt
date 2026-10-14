import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { languageOf } from './languages'
import { DEFAULT_MAX_FILE_BYTES } from '../config'
import type { Language, ProjectContext } from './types'

const ALWAYS_IGNORE = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.nuxt',
  '.venv',
  'venv',
  '__pycache__',
  'target',
  '.idea',
  '.vscode',
  '.cache',
  '.turbo',
  '.pytest_cache',
  'vendor',
])

interface IgnoreMatcher {
  /** matches a directory name anywhere in the tree */
  dirs: Set<string>
  /** matches the basename of a file */
  files: Set<string>
  /** matches either, via glob-ish pattern */
  patterns: RegExp[]
}

function wildcardToRe(glob: string): RegExp {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!
    if (c === '*') {
      if (glob[i + 1] === '*') {
        re += '.*'
        i++
      } else {
        re += '[^/]*'
      }
    } else if (c === '?') {
      re += '[^/]'
    } else if (c === '.') {
      re += '\\.'
    } else {
      re += c
    }
  }
  return new RegExp('^' + re + '$')
}

export function parseGitignore(root: string): IgnoreMatcher {
  const m: IgnoreMatcher = { dirs: new Set(), files: new Set(), patterns: [] }
  let text = ''
  try {
    text = readFileSync(join(root, '.gitignore'), 'utf8')
  } catch {
    return m
  }
  for (let raw of text.split(/\r?\n/)) {
    raw = raw.trim()
    if (!raw || raw.startsWith('#')) continue
    let negated = false
    if (raw.startsWith('!')) {
      negated = true
      raw = raw.slice(1)
    }
    if (negated) continue // not supported; conservative skip
    const trailing = raw.endsWith('/')
    const cleaned = raw.replace(/^\/+|\/+$/g, '')
    if (!cleaned) continue
    if (!cleaned.includes('*') && !cleaned.includes('/')) {
      if (trailing) m.dirs.add(cleaned)
      else m.files.add(cleaned)
    } else {
      const anchored = raw.startsWith('/') || cleaned.includes('/')
      const pat = wildcardToRe(anchored ? cleaned : `**/${cleaned}`)
      m.patterns.push(pat)
    }
  }
  return m
}

export interface ScannedFile {
  absPath: string
  relPath: string
  language: Language
  source: string
  lines: string[]
}

function matchesIgnore(m: IgnoreMatcher, relPosix: string, isDir: boolean): boolean {
  const base = relPosix.slice(relPosix.lastIndexOf('/') + 1)
  if (isDir) {
    if (m.dirs.has(base)) return true
  } else {
    if (m.files.has(base)) return true
  }
  const probe = isDir ? relPosix + '/x' : relPosix
  return m.patterns.some((re) => re.test(probe) || re.test(relPosix))
}

function walkDir(
  dir: string,
  root: string,
  ignore: IgnoreMatcher,
  out: { rel: string; abs: string }[],
): void {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const ent of entries) {
    const abs = join(dir, ent.name)
    const rel = relative(root, abs).split(sep).join('/')
    if (ent.isDirectory()) {
      if (ALWAYS_IGNORE.has(ent.name) || matchesIgnore(ignore, rel, true)) continue
      walkDir(abs, root, ignore, out)
    } else if (ent.isFile()) {
      if (matchesIgnore(ignore, rel, false)) continue
      out.push({ rel, abs })
    }
  }
}

export function scanProject(
  root: string,
  maxBytes: number = DEFAULT_MAX_FILE_BYTES,
): { files: ScannedFile[]; project: ProjectContext } {
  const ignore = parseGitignore(root)
  const collected: { rel: string; abs: string }[] = []
  const rootBase = root.replace(/[/\\]+$/, '').split(/[\\/]/).pop() ?? ''
  if (ALWAYS_IGNORE.has(rootBase)) return { files: [], project: emptyCtx(root) }
  walkDir(root, root, ignore, collected)

  const files: ScannedFile[] = []
  const pathSet = new Set<string>()
  for (const { rel, abs } of collected) {
    pathSet.add(rel)
    if (!languageOf(rel)) continue
    let source = ''
    try {
      const size = statSync(abs).size
      if (size > maxBytes) continue
      source = readFileSync(abs, 'utf8')
    } catch {
      continue
    }
    // Genuine binary files (images, archives, packed data) carry a NUL byte; skip them.
    if (source.includes('\u0000')) continue
    const language = languageOf(rel)
    if (!language) continue
    files.push({ absPath: abs, relPath: rel, language, source, lines: source.split(/\r?\n/) })
  }

  const project = buildProjectContext(root, pathSet)
  return { files, project }
}

function emptyCtx(root: string): ProjectContext {
  return { root, npmDeps: new Set(), dirDeps: [], pythonDeps: new Set(), files: new Set() }
}

function collectManifests(root: string, files: Set<string>): { dir: string; deps: Set<string> }[] {
  const out: { dir: string; deps: Set<string> }[] = []
  for (const rel of files) {
    if (rel !== 'package.json' && !rel.endsWith('/package.json')) continue
    const dir = rel === 'package.json' ? '' : rel.slice(0, -'/package.json'.length)
    const pkg = readJson(join(root, dir), 'package.json')
    if (!pkg) continue
    const deps = new Set<string>()
    for (const section of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
      const sectionDeps = pkg[section] as Record<string, unknown> | undefined
      for (const dep of Object.keys(sectionDeps ?? {})) deps.add(dep)
    }
    out.push({ dir, deps })
  }
  return out
}

type JsonObject = Record<string, unknown>

function readJson(root: string, name: string): JsonObject | null {
  try {
    return JSON.parse(readFileSync(join(root, name), 'utf8')) as JsonObject
  } catch {
    return null
  }
}

function buildProjectContext(root: string, files: Set<string>): ProjectContext {
  const dirDeps = collectManifests(root, files)
  const npmDeps = dirDeps.find((d) => d.dir === '')?.deps ?? new Set<string>()
  const pythonDeps = new Set<string>()
  for (const rel of files) {
    if (/requirements[^/]*\.txt$/.test(rel)) {
      try {
        const text = readFileSync(join(root, rel), 'utf8')
        for (const line of text.split(/\r?\n/)) {
          const mm = line.match(/^([A-Za-z0-9_.-]+)/)
          if (mm && !line.startsWith('#')) pythonDeps.add(mm[1]!.toLowerCase().replace(/-/g, '_'))
        }
      } catch { // vibe-debt-ignore silent-catch — optional manifest, absence is fine
        /* noop */
      }
    }
    if (rel.endsWith('pyproject.toml') && rel.split('/').length === 1) {
      try {
        const text = readFileSync(join(root, rel), 'utf8')
        for (const mm of text.matchAll(/["']([A-Za-z0-9_.-]+)\s*[><=~\[]/g)) {
          pythonDeps.add(mm[1]!.toLowerCase().replace(/-/g, '_'))
        }
      } catch { // vibe-debt-ignore silent-catch — optional manifest, absence is fine
        /* noop */
      }
    }
  }
  return { root, npmDeps, dirDeps, pythonDeps, files }
}
