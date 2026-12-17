import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseExpectation,
  parseIni,
  parseMatrix,
  renderMarkdown,
  renderPrompt,
  runMatrix,
  scoreExpectation,
} from '../src/matrix.ts';

const sample = `[fixture:ssh]
path = fixtures/ssh.json

[variant:base]
template = {input}
expect = includes:PermitRootLogin no
`;

test('parseIni reads sections and comments', () => {
  const sections = parseIni('# comment\n[fixture:one]\npath = a.json\n');
  assert.equal(sections.length, 1);
  assert.equal(sections[0].header, 'fixture:one');
  assert.equal(sections[0].values.get('path'), 'a.json');
});

test('parseMatrix keeps fixture refs and variants', () => {
  const matrix = parseMatrix(sample);
  assert.equal(matrix.fixtureRefs[0].name, 'ssh');
  assert.equal(matrix.variants[0].expect.kind, 'includes');
});

test('parseMatrix rejects unknown sections', () => {
  assert.throws(() => parseMatrix('[other:x]\nkey = value\n'), /unknown section/);
});

test('expectations handle includes, equals, regex', () => {
  assert.equal(scoreExpectation('a\nb', parseExpectation('includes:b')), true);
  assert.equal(scoreExpectation(' a \n', parseExpectation('equals:a')), true);
  assert.equal(scoreExpectation('Port 22', parseExpectation('regex:^Port')), true);
});

test('renderPrompt substitutes fixture tokens', () => {
  const prompt = renderPrompt('name={name}\n{input}', { name: 'x', input: 'body', output: 'body' });
  assert.equal(prompt, 'name=x\nbody');
});

test('runMatrix and markdown report', () => {
  const matrix = {
    fixtures: [{ name: 'ssh', input: 'in', output: 'PermitRootLogin no' }],
    variants: [{ name: 'base', template: '{input}', expect: parseExpectation('includes:PermitRootLogin no') }],
  };
  const results = runMatrix(matrix);
  assert.equal(results.length, 1);
  assert.equal(results[0].passed, true);
  assert.match(renderMarkdown(results), /Passed 1/);
});
