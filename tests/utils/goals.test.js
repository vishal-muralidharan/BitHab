import { describe, it, expect } from 'vitest';
import { goalDue, sortByTargetDate } from '../../src/utils/goals';

const TODAY = '2026-12-25';
const due = (targetDate, more) => goalDue({ targetDate, ...more }, TODAY);

describe('goalDue', () => {
  it('says how soon it is, and does not call today overdue', () => {
    expect(due('2026-12-25')).toEqual({ state: 'soon', text: 'Due today' });
    expect(due('2026-12-26')).toEqual({ state: 'soon', text: 'Due tomorrow' });
    expect(due('2027-01-01')).toEqual({ state: 'soon', text: 'Due in 7 days' });
    expect(due('2027-01-02').state).toBe('later');
    expect(due('2026-12-24').state).toBe('overdue');
    expect(due('2026-12-24').text).toMatch(/^Overdue: .*2026/);
  });

  it('says nothing for a completed goal, or without a real date', () => {
    expect(due('2020-01-01', { completed: true })).toBeNull();
    [undefined, null, '', 'soon', '2026-02-31', 5].forEach(date => expect(due(date)).toBeNull());
  });
});

describe('sortByTargetDate', () => {
  it('puts the earliest first and undated goals last, in their own order', () => {
    const goals = [{ id: 'a' }, { id: 'b', targetDate: '2027-02-01' }, { id: 'c', targetDate: 'nonsense' }, { id: 'd', targetDate: '2026-12-01' }, { id: 'e', targetDate: '2027-02-01' }];
    expect(sortByTargetDate(goals).map(g => g.id)).toEqual(['d', 'b', 'e', 'a', 'c']);
    expect(goals[0].id).toBe('a');
  });
});
