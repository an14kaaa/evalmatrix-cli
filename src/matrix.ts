import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

export type Expectation =
  | { kind: 'includes'; value: string }
  | { kind: 'regex'; value: string }
  | { kind: 'equals'; value: string };

export interface FixtureRef {
  name: string;
  path: string;
}

export interface Variant {
  name: string;
  template: string;
  expect: Expectation;
}

export interface Fixture {
  name: string;
  input: string;
  output: string;
}

export interface Matrix {
  fixtures: Fixture[];
  variants: Variant[];
}

export interface Result {
  variant: string;
  fixture: string;
  passed: boolean;
  expectation: string;
  prompt: string;
}

export interface Section {
  header: string;
  values: Map<string, string>;
}

export function parseIni(text: string): Section[] {
  const sections: Section[] = [];
  let current: Section | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;

    if (line.startsWith('[') && line.endsWith(']')) {
      current = { header: line.slice(1, -1).trim(), values: new Map() };
      sections.push(current);
      continue;
    }

    if (!current) throw new Error(`key outside section: ${line}`);
    const eq = line.indexOf('=');
    if (eq === -1) throw new Error(`bad line: ${line}`);
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim();
    if (!key) throw new Error('empty key');
    current.values.set(key, value);
  }

  return sections;
}

export function parseExpectation(raw: string): Expectation {
  const colon = raw.indexOf(':');
  if (colon === -1) throw new Error(`bad expectation: ${raw}`);
  const kind = raw.slice(0, colon).trim();
  const value = raw.slice(colon + 1).trim();
  if (!value) throw new Error(`empty expectation: ${raw}`);

  if (kind === 'includes' || kind === 'equals' || kind === 'regex') {
    if (kind === 'regex') new RegExp(value);
    return { kind, value };
  }

  throw new Error(`unknown expectation: ${kind}`);
}

export function parseMatrix(text: string): { fixtureRefs: FixtureRef[]; variants: Variant[] } {
  const fixtureRefs: FixtureRef[] = [];
  const variants: Variant[] = [];

  for (const section of parseIni(text)) {
    if (section.header.startsWith('fixture:')) {
      const name = section.header.slice('fixture:'.length).trim();
      const path = section.values.get('path');
      if (!name || !path) throw new Error(`fixture needs name and path: ${section.header}`);
      fixtureRefs.push({ name, path });
      continue;
    }

    if (section.header.startsWith('variant:')) {
      const name = section.header.slice('variant:'.length).trim();
      const template = section.values.get('template');
      const expectRaw = section.values.get('expect');
      if (!name || !template || !expectRaw) {
        throw new Error(`variant needs name, template, expect: ${section.header}`);
      }
      variants.push({ name, template, expect: parseExpectation(expectRaw) });
      continue;
    }

    throw new Error(`unknown section: ${section.header}`);
  }

  if (fixtureRefs.length === 0) throw new Error('matrix has no fixtures');
  if (variants.length === 0) throw new Error('matrix has no variants');
  return { fixtureRefs, variants };
}

export async function loadMatrix(path: string): Promise<Matrix> {
  const text = await readFile(path, 'utf8');
  const parsed = parseMatrix(text);
  const base = dirname(resolve(path));

  const fixtures = await Promise.all(
    parsed.fixtureRefs.map(async (ref) => {
      const raw = await readFile(resolve(base, ref.path), 'utf8');
      const data: unknown = JSON.parse(raw);
      if (!isRecord(data) || typeof data.input !== 'string' || typeof data.output !== 'string') {
        throw new Error(`fixture ${ref.name} needs input and output strings`);
      }
      return { name: ref.name, input: data.input, output: data.output };
    }),
  );

  return { fixtures, variants: parsed.variants };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function renderPrompt(template: string, fixture: Fixture): string {
  return template.replaceAll('{input}', fixture.input).replaceAll('{name}', fixture.name);
}

export function scoreExpectation(output: string, expectation: Expectation): boolean {
  if (expectation.kind === 'includes') return output.includes(expectation.value);
  if (expectation.kind === 'equals') return output.trim() === expectation.value.trim();
  return new RegExp(expectation.value, 'm').test(output);
}

export function runMatrix(matrix: Matrix): Result[] {
  const results: Result[] = [];
  for (const variant of matrix.variants) {
    for (const fixture of matrix.fixtures) {
      const prompt = renderPrompt(variant.template, fixture);
      const passed = scoreExpectation(fixture.output, variant.expect);
      results.push({
        variant: variant.name,
        fixture: fixture.name,
        passed,
        expectation: `${variant.expect.kind}:${variant.expect.value}`,
        prompt,
      });
    }
  }
  return results;
}

function cell(value: string): string {
  return value.replaceAll('|', '&#124;').replaceAll('\n', ' ');
}

export function renderMarkdown(results: Result[]): string {
  const passed = results.filter((item) => item.passed).length;
  const lines = [
    '# Eval matrix report',
    '',
    `Passed ${passed}/${results.length}`,
    '',
    '| Variant | Fixture | Score | Expectation |',
    '| --- | --- | --- | --- |',
  ];
  for (const item of results) {
    lines.push(
      `| ${cell(item.variant)} | ${cell(item.fixture)} | ${item.passed ? 'pass' : 'fail'} | ${cell(item.expectation)} |`,
    );
  }
  return `${lines.join('\n')}\n`;
}

export function renderJson(results: Result[]): string {
  const passed = results.filter((item) => item.passed).length;
  return `${JSON.stringify({ summary: { passed, total: results.length }, results }, null, 2)}\n`;
}
