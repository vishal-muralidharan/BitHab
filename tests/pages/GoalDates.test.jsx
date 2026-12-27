import { useState } from 'react';
import { render, screen, fireEvent, act, within } from '../utils/test-utils';
import Goals from '../../src/pages/Goals';
import GoalsCard from '../../src/components/dashboard/GoalsCard';
import { addDays, formatLocalDateStr } from '../../src/utils/date';
import { onSnapshot, setDoc } from '../../src/api/documents';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const TODAY = formatLocalDateStr();
const goal = (id, more) => ({ id, name: id, title: id, completed: false, createdAt: 1, subgoals: [], ...more });

async function open(goals) {
  const snapshot = { exists: () => true, data: () => ({ agreed_to_terms: true, goals }) };
  onSnapshot.mockImplementation((_ref, next) => { next(snapshot); return () => {}; });
  render(<Goals />, { route: '/goals' });
  await act(async () => {});
}
const press = (button) => act(async () => { fireEvent.click(button); });
const edit = (name) => press(within(screen.getByText(name).closest('li')).getByRole('button', { name: 'Edit goal' }));
const save = () => press(screen.getByRole('button', { name: 'Save' }));
const dateField = () => screen.getByLabelText('Target date (optional):');
const written = () => setDoc.mock.calls.filter(([, data]) => data.goals).at(-1)?.[1].goals;
const names = (list) => [...list.querySelectorAll('.goal-item')].map(li => li.dataset.id);

describe('goal target dates', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => onSnapshot.mockImplementation((_ref, next) => { next({ exists: () => true, data: () => ({}) }); return vi.fn(); }));

  it('sets, changes and removes a date', async () => {
    await open([goal('Read')]);
    await edit('Read');
    fireEvent.change(dateField(), { target: { value: TODAY } });
    await save();
    expect(written()[0].targetDate).toBe(TODAY);
    expect(screen.getByText('Due today')).toBeInTheDocument();

    await edit('Read');
    expect(dateField()).toHaveValue(TODAY);
    fireEvent.change(dateField(), { target: { value: addDays(TODAY, 1) } });
    await save();
    expect(screen.getByText('Due tomorrow')).toBeInTheDocument();

    await edit('Read');
    await press(screen.getByRole('button', { name: 'Remove date' }));
    await save();
    expect('targetDate' in written()[0]).toBe(false);
    expect(screen.queryByText(/^Due/)).not.toBeInTheDocument();
  });

  it('refuses a half-typed date instead of removing the stored one', async () => {
    await open([goal('Read', { targetDate: TODAY })]);
    await edit('Read');
    Object.defineProperty(dateField(), 'validity', { configurable: true, value: { badInput: true } });
    await save();
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a full date, or remove it.');
    expect(written()).toBeUndefined();
  });

  it('sorts active goals by date, with labels in words, and none on completed goals', async () => {
    await open([goal('Undated'), goal('Later', { targetDate: addDays(TODAY, 30) }), goal('Late', { targetDate: addDays(TODAY, -1) }), goal('Done', { targetDate: addDays(TODAY, -9), completed: true })]);
    expect(names(document.getElementById('goal-list'))).toEqual(['Late', 'Later', 'Undated']);
    const label = (id) => screen.getByText(id).closest('li').querySelector('.goal-due')?.textContent;
    expect(label('Late')).toMatch(/^Overdue: /);
    expect(label('Later')).toMatch(/^Due /);
    expect(label('Undated')).toBeUndefined();
    expect(label('Done')).toBeUndefined();
  });

  it('leaves goals that were stored before as they are', async () => {
    const old = { id: 'old', title: 'Old', current: 1, target: 5 };
    await open([goal('Read'), old]);
    await edit('Read');
    await save();
    expect(written()[0]).toEqual(goal('Read'));
    expect(written()[1]).toEqual({ ...old, name: 'Old', completed: false, subgoals: [] });
  });

  it('shows the same order and labels on the dashboard', async () => {
    function Card() {
      const [expanded, setExpanded] = useState(false);
      return <GoalsCard goals={[goal('Undated'), goal('Late', { targetDate: addDays(TODAY, -1) })]} loading={false} isMobileViewport expanded={expanded} onExpandedChange={setExpanded} onToggle={() => {}} />;
    }
    render(<Card />);
    await act(async () => {});
    expect(names(document.getElementById('goal-list'))).toEqual(['Late', 'Undated']);
    expect(screen.getByRole('button', { name: /^Late.*Overdue: / })).toBeInTheDocument();
  });
});
