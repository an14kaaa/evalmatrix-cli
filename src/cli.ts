import { writeFile } from 'node:fs/promises';
import { loadMatrix, renderJson, renderMarkdown, runMatrix } from './matrix.ts';

interface Options {
  matrixPath: string;
  out: string;
  json: boolean;
  strict: boolean;
  help: boolean;
}

export function parseArgs(argv: string[]): Options {
  let matrixPath = '';
  let out = 'report.md';
  let json = false;
  let strict = false;
  let help = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--out') {
      const value = argv[index + 1];
      if (!value) throw new Error('--out needs a path');
      out = value;
      index += 1;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--strict') {
      strict = true;
    } else if (arg === '-h' || arg === '--help') {
      help = true;
    } else if (arg.startsWith('-')) {
      throw new Error(`unknown flag: ${arg}`);
    } else if (!matrixPath) {
      matrixPath = arg;
    } else {
      throw new Error(`unexpected argument: ${arg}`);
    }
  }

  if (!help && !matrixPath) throw new Error('matrix.ini path is required');
  return { matrixPath, out, json, strict, help };
}

export function usage(): string {
  return [
    'Usage: evalmatrix <matrix.ini> [--out report.md] [--json] [--strict]',
    '',
    'Runs prompt variants over recorded fixtures and writes a score report.',
  ].join('\n');
}

export async function main(argv: string[]): Promise<number> {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n${usage()}\n`);
    return 2;
  }

  if (options.help) {
    process.stdout.write(`${usage()}\n`);
    return 0;
  }

  const matrix = await loadMatrix(options.matrixPath);
  const results = runMatrix(matrix);
  const body = options.json ? renderJson(results) : renderMarkdown(results);
  await writeFile(options.out, body, 'utf8');
  const failed = results.filter((item) => !item.passed).length;
  process.stderr.write(`wrote ${options.out}: ${results.length - failed}/${results.length} passed\n`);
  return options.strict && failed > 0 ? 1 : 0;
}

main(process.argv.slice(2)).then((code) => {
  process.exitCode = code;
}).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
