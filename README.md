# evalmatrix-cli

Offline eval matrix runner for prompt variants over small fixture sets. It does not call a model; it scores recorded outputs so prompt changes can be compared in CI.

## Why
- prompt edits are easy to eyeball and hard to regression-test
- a matrix file keeps fixtures, templates, and checks together
- markdown output is diffable in PRs

## What it does
- parses `[fixture:name]` and `[variant:name]` sections from an ini file
- renders `{input}` and `{name}` tokens into each prompt
- scores fixture output with `includes:`, `regex:`, or `equals:`
- writes a markdown score table or JSON with `--json`
- exits 1 with `--strict` when any check fails

## Matrix format
```ini
[fixture:ssh-hardening]
path = fixtures/ssh-hardening.json

[variant:baseline]
template = {input}
expect = includes:PermitRootLogin no
```

## Usage
```sh
node --experimental-strip-types src/cli.ts matrix.ini --out report.md
node --experimental-strip-types src/cli.ts matrix.ini --json --strict
```

`--out` defaults to `report.md`; `--json` writes machine-readable results.
`--strict` returns exit code 1 after writing the report when any check fails.

## Caveats
- fixtures are recorded outputs, not live model calls
- regex checks run with the `m` flag and no sandbox
- large matrices are fine, but report diffs get noisy fast

## Tests
```sh
npm test
```

The test suite uses `node:test` and only Node built-ins.
