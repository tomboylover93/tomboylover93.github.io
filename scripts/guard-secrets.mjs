#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const ROOT = process.cwd()
const SELF = path.resolve(ROOT, 'scripts/guard-secrets.mjs')
const distOnly = process.argv.includes('--dist-only')
const failures = []
let scanned = 0

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.avif',
  '.ico',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.mp3',
  '.ogg',
  '.wav',
  '.flac',
  '.pdf',
  '.zip',
  '.gz',
  '.br',
])

const SECRET_PATTERNS = [
  { name: 'Navidrome API key', re: /\bnds_[A-Za-z0-9]{16,}\b/g },
  {
    name: 'GitHub token',
    re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  },
  { name: 'OpenAI/Anthropic-style key', re: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b/g },
  { name: 'AWS access key', re: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'Slack token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  { name: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{30,}\b/g },
  { name: 'Stripe live key', re: /\b(?:sk|rk)_live_[0-9A-Za-z]{20,}\b/g },
  { name: 'private key block', re: /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g },
  {
    name: 'hard-coded credential assignment',
    re: /(?:api[_-]?key|api[_-]?token|access[_-]?token|auth[_-]?token|client[_-]?secret|secret|password|passwd|token)\s*[:=]\s*['"`][A-Za-z0-9_\-./+]{16,}['"`]/gi,
  },
  { name: 'credential in URL', re: /https?:\/\/[^\s:/@]+:[^\s/@]+@[^\s]+/g },
  { name: 'NAVIDROME_API_KEY literal', re: /^\s*NAVIDROME_API_KEY\s*=/gm },
]

function mask(value) {
  const clean = String(value).replace(/\s+/g, ' ').trim()
  if (clean.length <= 10) return '***'
  return `${clean.slice(0, 4)}…${clean.slice(-3)}`
}

function fail(where, label, value) {
  failures.push(`${where} — ${label} (${mask(value)})`)
}

function lineAt(text, index) {
  return text.slice(0, index).split('\n').length
}

function scanText(text, label) {
  for (const { name, re } of SECRET_PATTERNS) {
    for (const match of text.matchAll(re)) {
      fail(`${label}:${lineAt(text, match.index)}`, name, match[0])
    }
  }
}

function scanFile(file, label) {
  if (path.resolve(file) === SELF) return
  if (BINARY_EXTENSIONS.has(path.extname(file).toLowerCase())) return

  let buffer
  try {
    buffer = fs.readFileSync(file)
  } catch {
    return
  }

  if (buffer.length > 2_000_000 || buffer.includes(0)) return
  scanned += 1
  scanText(buffer.toString('utf8'), label)
}

function walk(dir, output = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, output)
    else if (entry.isFile()) output.push(full)
  }
  return output
}

function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean)
  } catch {
    return null
  }
}

function sensitiveName(rel) {
  const base = path.basename(rel)
  return (
    /^\.env(?:$|\.)/i.test(base) ||
    /^\.dev\.vars/i.test(base) ||
    base === '.npmrc' ||
    base === '.netrc' ||
    /\.(?:pem|key|p12|pfx|crt)$/i.test(base) ||
    /^id_(?:rsa|ed25519)/i.test(base) ||
    /(^|\/)secrets\//i.test(rel) ||
    /(^|\/)\.wrangler\//i.test(rel)
  )
}

const tracked = git(['ls-files'])
if (tracked) {
  for (const rel of tracked) {
    if (sensitiveName(rel)) fail(rel, 'sensitive file is tracked by git', rel)
  }
}

if (!distOnly) {
  const sourceFiles =
    git(['ls-files', '--cached', '--others', '--exclude-standard']) ?? walk(ROOT)

  for (const rel of sourceFiles) {
    const full = path.isAbsolute(rel) ? rel : path.join(ROOT, rel)
    scanFile(full, path.relative(ROOT, full))
  }

  const envFiles = []
  const findEnv = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) findEnv(full)
      else if (entry.isFile() && /^\.env(?:$|\.)/.test(entry.name)) envFiles.push(full)
    }
  }
  findEnv(ROOT)

  for (const full of envFiles) {
    const rel = path.relative(ROOT, full)
    let text
    try {
      text = fs.readFileSync(full, 'utf8')
    } catch {
      continue
    }

    text.split('\n').forEach((raw, index) => {
      const match = raw.match(
        /^\s*(?:export\s+)?(VITE_[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASS|AUTH|CREDENTIAL|PRIVATE)[A-Z0-9_]*)\s*=\s*(.*)$/i,
      )
      if (match) {
        fail(`${rel}:${index + 1}`, `secret-like ${match[1]} would be exposed by Vite`, match[2])
      }
    })
    scanText(text, rel)
  }
}

for (const [key, value] of Object.entries(process.env)) {
  if (!key.startsWith('VITE_') || !value) continue
  if (/(KEY|TOKEN|SECRET|PASS|AUTH|CREDENTIAL|PRIVATE)/i.test(key)) {
    fail(`env:${key}`, 'secret-like VITE_ variable would be inlined into public JS', value)
  } else {
    scanText(value, `env:${key}`)
  }
}

const distDir = path.join(ROOT, 'dist')
if (fs.existsSync(distDir)) {
  for (const file of walk(distDir)) {
    scanFile(file, path.relative(ROOT, file))
  }
}

if (failures.length) {
  console.error('Secret guard failed:')
  for (const message of failures) console.error(`- ${message}`)
  console.error('Remove the value, revoke/rotate it, and keep it in a server-side secret.')
  process.exit(1)
}

console.log(`Secret guard passed: scanned ${scanned} text files, no leaked credentials found.`)
