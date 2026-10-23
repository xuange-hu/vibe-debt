# Security

## What this tool is

vibe-debt is a static-analysis CLI that scores AI-generated code for maintainability risk. It
reads source files **locally** and prints a report. By default it makes no network calls and
sends no code anywhere.

## Threat model

The input is *your* codebase. The only trust boundary is the dependency you install:

- Install from the pinned version in `package.json` / the lockfile, and verify the integrity
  hash. Do not run `npm install <unpinned>` from a CI job that also has your tokens.
- It does **not** execute your code — only parses it. The worst realistic failure is a crash on
  malformed input, which is reported as a non-zero exit, not as arbitrary code execution.
- No telemetry, no crash reporter, no cache uploaded.

## Supported versions

| version | status |
|---|---|
| 0.x | current, supported |

Node.js 18 / 20 / 22 (see the CI matrix).

## Reporting a vulnerability

Use GitHub's **private vulnerability reporting** on the repository (Security → Report a
vulnerability), or email the maintainer address on the GitHub profile. Please do not open a
public issue for an unfixed vulnerability. Expected first response within 5 working days.
