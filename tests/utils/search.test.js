import { describe, it, expect } from 'vitest';
import { markMatches, searchAll, searchPattern } from '../../src/utils/search';

const DATA = {
  notes: [
    { id: 'n1', type: 'daily', date: '2026-12-25', title: '2026-12-25', content: 'Bought MILK today' },
    { id: 'n2', type: 'general', title: 'Milk prices', content: '' }
  ],
  lists: [{ id: 'l1', title: 'Shopping', items: [{ id: 'i1', text: 'Bread' }, { id: 'i2', text: 'Oat milk' }] }],
  goals: [{ id: 'g1', name: 'Eat well', completed: true, subgoals: [{ id: 's1', name: 'Less milk' }] }],
  activities: [{ id: 'a1', name: 'Milk the cow', archivedAt: 1, subActivities: [] }, { id: 'a2', name: 'Farm', subActivities: [{ id: 'b1', name: 'Milking' }] }],
  reminders: [{ id: 'r1', text: 'Order milk', date: '2026-12-26', time: '09:00', completed: true }]
};
const find = (query, data = DATA) => searchAll(data, query);
const ids = (groups) => groups.flatMap(g => g.results.map(r => `${r.id}>${r.openId}`));

describe('searchAll', () => {
  it('finds text in titles, contents, list items, subgoals and habits, ignoring case', () => {
    const groups = find('mILk');
    expect(groups.map(g => g.kind)).toEqual(['notes', 'lists', 'goals', 'activities', 'reminders']);
    // Each opens at the part that matched, unless the title did
    expect(ids(groups)).toEqual(['n1>n1', 'n2>n2', 'l1>i2', 'g1>s1', 'a1>a1', 'a2>b1', 'r1>r1']);
    expect(groups[1].results[0].lines).toEqual(['Oat milk']);
    expect(groups.slice(2).map(g => g.results[0].detail)).toEqual(['Completed', 'Archived', expect.stringMatching(/ · Done$/)]);
  });

  it('leaves out groups without a match, and finds nothing for an empty search', () => {
    expect(find('bread').map(g => g.kind)).toEqual(['lists']);
    ['', '   ', '\n'].forEach(query => expect(find(query)).toEqual([]));
    expect(find('2026-12')).toEqual([]);
  });

  it('treats special characters as plain text', () => {
    const special = 'a.*+?^${}()|[]\\/-b';
    const data = { goals: [{ id: 'x', name: `Do ${special} now` }, { id: 'y', name: 'aXXb' }] };
    expect(ids(find(special, data))).toEqual(['x>x']);
    [...'.*+?^${}()|[]\\/-'].forEach(character => expect(ids(find(character, data))).toEqual(['x>x']));
    expect(find('.', { goals: [{ id: 'y', name: 'aXXb' }] })).toEqual([]);
    expect(find('<b>', { goals: [{ id: 'z', name: '<b>bold</b>' }] })).toHaveLength(1);
  });

  it('matches accents however they are stored, and words over a line break', () => {
    expect(find('cafe\u0301', { goals: [{ id: 'x', name: 'Caf\u00e9' }] })).toHaveLength(1);
    expect(find('one two', { notes: [{ id: 'x', type: 'general', title: '', content: 'One\n  two' }] })).toHaveLength(1);
  });

  it('shows the part of a long note around the match, without cutting an emoji', () => {
    const content = `${'😀'.repeat(300)} needle ${'😀'.repeat(300)}`;
    const line = find('needle', { notes: [{ id: 'x', type: 'general', title: 'T', content }] })[0].results[0].lines[0];
    expect(line).toMatch(/^…😀+ needle 😀+…$/u);
    expect([...line].length).toBeLessThan(210);
  });

  it('copes with missing data', () => {
    expect(find('x', {})).toEqual([]);
    expect(find('x', { notes: [{ id: '1', type: 'daily' }], lists: [{ id: '2' }], goals: [{ id: '3' }], activities: [{ id: '4', name: 5 }], reminders: [{ id: '5' }] })).toEqual([]);
  });
});

describe('markMatches', () => {
  it('splits text into matching and other parts, with nothing lost', () => {
    const parts = markMatches('Ab İab', searchPattern('AB'));
    expect(parts).toEqual([{ text: 'Ab', isMatch: true }, { text: ' İ', isMatch: false }, { text: 'ab', isMatch: true }]);
  });
});
