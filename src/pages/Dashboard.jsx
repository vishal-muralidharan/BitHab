import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useActivities } from '../context/ActivityContext';
import { useGoals } from '../context/GoalContext';
import { useNotes } from '../context/NoteContext';
import { useReminders } from '../context/ReminderContext';
import { useFeatureFlags } from '../context/FeatureFlagContext';
import { useSchedule } from '../context/ScheduleContext';
import ActivitiesCard from '../components/dashboard/ActivitiesCard';
import EndingSchedules from '../components/schedule/EndingSchedules';
import Calendar from '../components/dashboard/Calendar';
import YearMonthPicker from '../components/dashboard/YearMonthPicker';
import NotesCard from '../components/dashboard/NotesCard';
import GoalsCard from '../components/dashboard/GoalsCard';
import RemindersCard from '../components/dashboard/RemindersCard';
import { useDailyNoteDraft } from '../hooks/useDailyNoteDraft';
import { useNow } from '../hooks/useNow';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { isElementOverflowing } from '../utils/dom';
import { formatLocalDateStr, formatOrdinalDay } from '../utils/date';

export default function Dashboard() {
  const { isEnabled } = useFeatureFlags();
  const { activities, activeActivities, loading: activitiesLoading } = useActivities();
  const { goals, loading: goalsLoading, toggleGoal } = useGoals();
  const { notes, status: notesStatus, addNote, updateNote } = useNotes();
  const { reminders, loading: remindersLoading } = useReminders();
  const { schedules, logs, skipped, patterns, toggleActivityLog, setDateStatus } = useSchedule();
  const { run, error: actionError, clearError } = useAsyncAction();
  const navigate = useNavigate();

  // Today reference
  const today = useNow();
  const todayStr = formatLocalDateStr(today);

  const [currentCalendarDate, setCurrentCalendarDate] = useState(() => new Date());
  const [selectedDateStr, setSelectedDateStr] = useState(todayStr);

  const [chosenActivityId, setSelectedActivityId] = useState(null);
  // An archived activity is not in the lists, so its filter could not be turned off there
  const selectedActivityId = activeActivities.some(a => a.id === chosenActivityId) ? chosenActivityId : null;
  const [activitiesExpanded, setActivitiesExpanded] = useState(false);
  const [inlineLoggingExpanded, setInlineLoggingExpanded] = useState(false);
  const [goalsExpanded, setGoalsExpanded] = useState(false);
  const [remindersExpanded, setRemindersExpanded] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(max-width: 768px)').matches;
  });
  const [overflowState, setOverflowState] = useState({
    notes: false,
    goals: false,
    reminders: false
  });

  const notesEditorRef = useRef(null);
  const goalListRef = useRef(null);
  const remindersListRef = useRef(null);

  const [showYearMonthPicker, setShowYearMonthPicker] = useState(false);
  const openYearMonthPicker = () => setShowYearMonthPicker(true);
  const closeYearMonthPicker = useCallback(() => setShowYearMonthPicker(false), []);

  const handleApplyYearMonth = (newDate, activityId) => {
    setCurrentCalendarDate(newDate);
    setSelectedActivityId(activityId);
    setSelectedDateStr(formatLocalDateStr(newDate));
    setShowYearMonthPicker(false);
  };

  const calendarRef = useRef(null);
  const effectiveNoteDate = selectedDateStr || todayStr;
  const note = useDailyNoteDraft({ date: effectiveNoteDate, notes, addNote, updateNote, run });
  const noteDraft = note.draft;

  // Month navigation
  const prevMonth = () => {
    setCurrentCalendarDate(new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCurrentCalendarDate(new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth() + 1, 1));
  };

  const handleDateClick = async (dateStr) => {
    note.saveNow();
    // Toggle date selection: click same date to unselect, or select newly clicked date
    setSelectedDateStr(prev => prev === dateStr ? null : dateStr);
  };

  // Unselect date and undo logging state when clicking outside calendar
  useEffect(() => {
    if (!selectedDateStr) return;

    const handleOutsideClick = (e) => {
      // If clicked inside the calendar, allow calendar day clicks and navigation
      if (calendarRef.current && calendarRef.current.contains(e.target)) {
        return;
      }

      // If clicked on an activity pill, group filter title, or inline expand button, keep logging open
      if (e.target.closest('.pill, .subactivity-pill, .pills-container, .activity-group-title, .inline-logging-expand-btn, .due-skip-btn')) {
        return;
      }

      // If clicked inside the notes editor, allow writing notes for the selected date
      if (e.target.closest('.notes-editor, .notes-editor-container')) {
        return;
      }

      // A reminder alert lies over the page and is not about the selected date
      if (e.target.closest('.reminder-alerts')) {
        return;
      }

      // Otherwise, unselect date, undo logging state, and show all activities
      setSelectedDateStr(null);
      setInlineLoggingExpanded(false);
    };

    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [selectedDateStr]);

  // Format date display
  const formatDateHeader = (ds) => {
    try {
      const targetDate = ds ? (() => {
        const [year, month, day] = ds.split('-').map(Number);
        return new Date(year, month - 1, day);
      })() : new Date();

      if (isNaN(targetDate.getTime())) return ds || '';
      const monthName = targetDate.toLocaleDateString('en-US', { month: 'long' });
      const dayNum = targetDate.getDate();
      const yearNum = targetDate.getFullYear();
      const weekday = targetDate.toLocaleDateString('en-US', { weekday: 'long' });
      return `${monthName} ${dayNum}, ${yearNum}, ${weekday}`;
    } catch {
      return ds || '';
    }
  };

  const formatDateForInline = (ds) => {
    try {
      if (!ds) return '';
      const [year, month, day] = ds.split('-').map(Number);
      const date = new Date(year, month - 1, day);
      if (isNaN(date.getTime())) return ds;
      const monthName = date.toLocaleString('default', { month: 'long' });
      return `${formatOrdinalDay(day)} ${monthName}`;
    } catch {
      return ds;
    }
  };

  const formatDateForNotes = (ds) => (ds === formatLocalDateStr() ? 'Today' : formatDateForInline(ds));

  // Track mobile breakpoint so card lists only truncate when unbounded on small screens
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(max-width: 768px)');
    const handleChange = (e) => setIsMobileViewport(e.matches);

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    if (typeof mq.addListener === 'function') {
      mq.addListener(handleChange);
      return () => mq.removeListener(handleChange);
    }
    return undefined;
  }, []);

  // Measure actual content overflow so collapse/expand buttons only render when needed
  useEffect(() => {
    let cancelled = false;
    const measureOverflow = () => {
      if (cancelled) return;
      const next = {
        notes: isElementOverflowing(notesEditorRef.current),
        goals: !isMobileViewport && isElementOverflowing(goalListRef.current),
        reminders: !isMobileViewport && isElementOverflowing(remindersListRef.current)
      };
      setOverflowState(prev => (
        prev.notes === next.notes &&
        prev.goals === next.goals &&
        prev.reminders === next.reminders
      ) ? prev : next);
    };

    queueMicrotask(measureOverflow);
    window.addEventListener('resize', measureOverflow);

    let observer;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measureOverflow);
      [notesEditorRef.current, goalListRef.current, remindersListRef.current]
        .filter(Boolean)
        .forEach(el => observer.observe(el));
    }

    return () => {
      cancelled = true;
      window.removeEventListener('resize', measureOverflow);
      if (observer) observer.disconnect();
    };
  }, [
    goals,
    reminders,
    noteDraft,
    selectedDateStr,
    goalsExpanded,
    remindersExpanded,
    isMobileViewport,
    goalsLoading,
    remindersLoading
  ]);

  const showNotesBtn = overflowState.notes;

  // Currently logged and scheduled IDs for selectedDateStr
  const currentLoggedIds = new Set(selectedDateStr ? (logs[selectedDateStr] || []) : []);
  const currentScheduledIds = new Set(selectedDateStr ? (schedules[selectedDateStr] || []) : []);
  const currentSkippedIds = new Set(selectedDateStr ? (skipped[selectedDateStr] || []) : []);

  const isInlineExpanded = Boolean(selectedDateStr) && inlineLoggingExpanded;
  const hasExpandedInteraction = (!selectedDateStr && activitiesExpanded) || isInlineExpanded || goalsExpanded || remindersExpanded;

  return (
    <div className={`main-layout ${hasExpandedInteraction ? 'expanded-active' : ''}`}>
      <h1 className="visually-hidden">Dashboard</h1>
      {actionError && (
        <div style={{ position: 'fixed', top: '4.5rem', left: '50%', transform: 'translateX(-50%)', zIndex: 2000, maxWidth: '90%' }}>
          <div className="lists-error-alert" role="alert">
            <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
            <span>{actionError}</span>
            <button
              type="button"
              className="lists-error-dismiss"
              aria-label="Dismiss error"
              onClick={clearError}
            >
              <i className="fas fa-times" aria-hidden="true"></i>
            </button>
          </div>
        </div>
      )}
      {/* Left Column: Activities and Notes */}
      <div className="left-column">
        <ActivitiesCard
          activities={activeActivities}
          loading={activitiesLoading}
          selectedDateStr={selectedDateStr}
          dateLabel={formatDateForInline(selectedDateStr)}
          isMobileViewport={isMobileViewport}
          expanded={activitiesExpanded}
          onExpandedChange={setActivitiesExpanded}
          inlineExpanded={inlineLoggingExpanded}
          onInlineExpandedChange={setInlineLoggingExpanded}
          selectedActivityId={selectedActivityId}
          onSelectActivity={setSelectedActivityId}
          onClearDate={() => setSelectedDateStr(null)}
          loggedIds={currentLoggedIds}
          scheduledIds={currentScheduledIds}
          skippedIds={currentSkippedIds}
          notice={isEnabled('scheduleActivities') && (
            <EndingSchedules
              summary
              patterns={patterns}
              activities={activeActivities}
              today={todayStr}
              onOpen={(activityId, subActivityId) => navigate('/schedule-activities', { state: { activityId, subActivityId } })}
            />
          )}
          onToggleLog={(id, parentId) => run(() => toggleActivityLog(id, selectedDateStr, parentId), 'Could not update the activity. Please try again.')}
          onSkip={(id, skip) => run(() => setDateStatus(id, selectedDateStr, skip ? 'skipped' : 'planned'), 'Could not update the activity. Please try again.')}
        />

        {/* Notes Component */}
        {isEnabled('notes') && (
          <NotesCard
            compact={Boolean(selectedDateStr)}
            dateLabel={formatDateForNotes(effectiveNoteDate)}
            showAllButton={showNotesBtn}
            status={notesStatus}
            editorRef={notesEditorRef}
            draft={noteDraft}
            onFocus={note.onFocus}
            onChange={note.onChange}
            onBlur={note.onBlur}
          />
        )}
      </div>

      {/* Center Column: Date and Calendar */}
      <div className="center-column">
        <button
          type="button"
          className="date-display clickable"
          onClick={openYearMonthPicker}
          aria-haspopup="dialog"
          title="Click to choose other months and activities"
          style={{ cursor: 'pointer' }}
        >
          <div className="current-date-colored" id="current-date">
            <span>{formatDateHeader(selectedDateStr)}</span>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{ marginLeft: '6px', opacity: 0.7 }} aria-hidden="true">
              <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
        </button>

        <Calendar
          date={currentCalendarDate}
          selectedDateStr={selectedDateStr}
          selectedActivityId={selectedActivityId}
          calendarRef={calendarRef}
          activities={activities}
          schedules={schedules}
          logs={logs}
          skipped={skipped}
          onSelect={handleDateClick}
          onPrev={prevMonth}
          onNext={nextMonth}
          onOpenPicker={openYearMonthPicker}
        />
      </div>

      {/* Right Column: Goals and Reminders */}
      {(isEnabled('goals') || isEnabled('reminders')) && (
        <div className="right-column">
          {isEnabled('goals') && (
            <GoalsCard
              goals={goals}
              loading={goalsLoading}
              isMobileViewport={isMobileViewport}
              expanded={goalsExpanded}
              onExpandedChange={setGoalsExpanded}
              overflowing={overflowState.goals}
              listRef={goalListRef}
              onToggle={(id) => run(() => toggleGoal(id), 'Could not update the goal. Please try again.')}
            />
          )}

          {isEnabled('reminders') && (
            <RemindersCard
              reminders={reminders}
              loading={remindersLoading}
              now={today}
              isMobileViewport={isMobileViewport}
              expanded={remindersExpanded}
              onExpandedChange={setRemindersExpanded}
              overflowing={overflowState.reminders}
              listRef={remindersListRef}
            />
          )}
        </div>
      )}

      {/* Year/Month/Activity Picker Modal */}
      {showYearMonthPicker && (
        <YearMonthPicker
          initialDate={currentCalendarDate}
          initialActivityId={selectedActivityId}
          activities={activeActivities}
          onApply={handleApplyYearMonth}
          onClose={closeYearMonthPicker}
        />
      )}
    </div>
  );
}
