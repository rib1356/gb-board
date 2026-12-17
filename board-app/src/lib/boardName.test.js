import { describe, it, expect } from 'vitest';
import { boardTitle, nameToSave } from './boardName';

describe('boardTitle', () => {
  it("is the board's own name, in capitals", () => {
    expect(boardTitle({ name: 'The Cave' })).toBe('THE CAVE');
  });

  it("is the site's title until someone names the board", () => {
    expect(boardTitle({ name: 'Home Board' })).toBe('THE BOARD');
    expect(boardTitle({ name: null })).toBe('THE BOARD');
    expect(boardTitle({ name: '  ' })).toBe('THE BOARD');
    expect(boardTitle(null)).toBe('THE BOARD');
  });
});

describe('nameToSave', () => {
  it('tidies the spaces and saves capitals', () => {
    expect(nameToSave('  the   cave ')).toBe('THE CAVE');
  });

  it("goes back to the site's title when it's cleared", () => {
    expect(boardTitle({ name: nameToSave('  ') })).toBe('THE BOARD');
  });

  it('can really be called Home Board', () => {
    expect(boardTitle({ name: nameToSave('Home Board') })).toBe('HOME BOARD');
  });
});
