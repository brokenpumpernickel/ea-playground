import { describe, expect, test } from 'vitest';
import { cgpDefaultParams, cgpDefaultSeed, cgpDefaultSetup } from '../../engine';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { cgpDraftOf, expectedChanges, resetChanges, toCgpParams, toCgpSetup, validateCgpDraft } from './drawer-model';
import { createCgpSession } from './session.svelte';

const draft = () => cgpDraftOf(cgpDefaultSetup, cgpDefaultParams, cgpDefaultSeed);

describe('the drawer’s form', () => {
  test('starts as the run is, and reads back as the same run', () => {
    expect(draft()).toEqual({ task: 'quartic', rows: '3', cols: '6', xor: true, seed: '42', children: '4', mutation: { enabled: true, probability: '0.05' }, acceptEqual: true, generationLimit: '2000' });
    expect(toCgpSetup(draft())).toEqual(cgpDefaultSetup);
    expect(toCgpParams(draft())).toEqual(cgpDefaultParams);
    expect(validateCgpDraft(draft())).toEqual({});
  });

  test('says in words what is wrong with each field', () => {
    const bad = { ...draft(), rows: '6', cols: '2.5', seed: '', children: '0', mutation: { enabled: true, probability: '1.5' }, generationLimit: '-3' };
    expect(validateCgpDraft(bad)).toEqual({
      rows: 'Rows must be a whole number from 1 to 5.',
      cols: 'Columns must be a whole number from 1 to 10.',
      seed: 'The seed must be a whole number from 0 to 4294967295.',
      children: 'Children must be a whole number from 1 to 8.',
      probability: 'The mutation probability must be a number from 0 to 1.',
      generationLimit: 'The generation limit must be a whole number of at least 1.',
    });
  });

  test('an empty probability is not zero', () => {
    expect(validateCgpDraft({ ...draft(), mutation: { enabled: true, probability: '  ' } }).probability).toBeDefined();
  });

  test('names what a restart is needed for', () => {
    expect(resetChanges(draft(), cgpDefaultSetup, cgpDefaultSeed)).toEqual([]);
    expect(resetChanges({ ...draft(), task: 'parity', rows: '2', cols: '5', xor: false, seed: '7' }, cgpDefaultSetup, cgpDefaultSeed)).toEqual(['Task', 'Rows', 'Columns', 'XOR gate', 'Seed']);
    // the operators are not setup
    expect(resetChanges({ ...draft(), children: '2' }, cgpDefaultSetup, cgpDefaultSeed)).toEqual([]);
  });

  test('the XOR switch counts only for a circuit', () => {
    expect(resetChanges({ ...draft(), xor: false }, cgpDefaultSetup, cgpDefaultSeed)).toEqual([]);
    const circuit = { ...cgpDefaultSetup, task: 'parity' as const };
    expect(resetChanges({ ...cgpDraftOf(circuit, cgpDefaultParams, 42), xor: false }, circuit, 42)).toEqual(['XOR gate']);
  });

  test('says how many genes a child changes on average', () => {
    // 18 nodes × 3 genes and 1 output = 55 genes, times 0.05
    expect(expectedChanges(draft())).toBe('55 genes, so 2.75 change per child on average');
    // a full adder on 5 × 10: 150 node genes and 2 outputs
    expect(expectedChanges({ ...draft(), task: 'full-adder', rows: '5', cols: '10', mutation: { enabled: true, probability: '0.01' } })).toBe('152 genes, so 1.52 change per child on average');
    expect(expectedChanges({ ...draft(), mutation: { enabled: false, probability: '0.05' } })).toBe('55 genes');
    expect(expectedChanges({ ...draft(), rows: '9' })).toBe('');
  });
});

describe('restarting with another setup', () => {
  test('the notice names the settings, keeping XOR in capitals', () => {
    const session = createCgpSession({ scheduler: createFakeScheduler() });
    session.stepGeneration();
    session.requestReset({ setup: { task: 'parity', rows: 3, cols: 6, xor: false }, seed: 42, params: session.run.parameters, changed: ['Task', 'XOR gate'] });
    expect(session.resetNotice).toBe('Changing the task and the XOR gate restarts the run from generation 0 and discards the 1 recorded generation (1).');
    session.confirmReset();
    expect(session.run.setup).toEqual({ task: 'parity', rows: 3, cols: 6, xor: false });
    expect(session.lastCycle).toBe(0);
    expect(session.brand.chip).toBe('3-bit even parity');
  });
});
