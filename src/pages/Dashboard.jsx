import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useActivities } from '../context/ActivityContext';
import { useGoals } from '../context/GoalContext';
import { useNotes } from '../context/NoteContext';
import { useReminders } from '../context/ReminderContext';
import { useSchedule } from '../context/ScheduleContext';
import { useNow } from '../hooks/useNow';
import { useAsyncAction } from '../hooks/useAsyncAction';

/**
 * Returns true when an element's content vertically overflows its visible box.
 */
function isElementOverflowing(el) {
  return Boolean(el && el.scrollHeight > el.clientHeight + 1);
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { activities, loading: activitiesLoading } = useActivities();
  const { goals, loading: goalsLoading, toggleGoal } = useGoals();
  const { notes, addNote, updateNote } = useNotes();
  const { reminders, loading: remindersLoading } = useReminders();
  const { schedules, logs, skipped, toggleActivityLog } = useSchedule();
  const { run, error: actionError, clearError } = useAsyncAction();

  // Today reference
  const today = useNow();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  const [currentCalendarDate, setCurrentCalendarDate] = useState(() => new Date());
  const [selectedDateStr, setSelectedDateStr] = useState(todayStr);

  const [selectedActivityId, setSelectedActivityId] = useState(null);
  const [activitiesExpanded, setActivitiesExpanded] = useState(false);
  const [inlineLoggingExpanded, setInlineLoggingExpanded] = useState(false);
  const [goalsExpanded, setGoalsExpanded] = useState(false);
  const [remindersExpanded, setRemindersExpanded] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(max-width: 768px)').matches;
  });
  const [overflowState, setOverflowState] = useState({
    activities: false,
    inlineActivities: false,
    notes: false,
    goals: false,
    reminders: false
  });

  const activityListRef = useRef(null);
  const notesEditorRef = useRef(null);
  const goalListRef = useRef(null);
  const remindersListRef = useRef(null);

  // Year/Month/Activity modal state
  const [showYearMonthPicker, setShowYearMonthPicker] = useState(false);
  const [pickerYear, setPickerYear] = useState(today.getFullYear());
  const [pickerMonth, setPickerMonth] = useState(today.getMonth());
  const [pickerActivityId, setPickerActivityId] = useState('');

  const openYearMonthPicker = () => {
    setPickerYear(currentCalendarDate.getFullYear());
    setPickerMonth(currentCalendarDate.getMonth());
    setPickerActivityId(selectedActivityId || '');
    setShowYearMonthPicker(true);
  };

  const handleApplyYearMonth = () => {
    const selectedYear = parseInt(pickerYear, 10);
    const selectedMonth = parseInt(pickerMonth, 10);
    const newDate = new Date(selectedYear, selectedMonth, 1);
    setCurrentCalendarDate(newDate);

    if (pickerActivityId) {
      setSelectedActivityId(pickerActivityId);
    } else {
      setSelectedActivityId(null);
    }

    const newMonthStr = String(selectedMonth + 1).padStart(2, '0');
    setSelectedDateStr(`${selectedYear}-${newMonthStr}-01`);

    setShowYearMonthPicker(false);
  };

  const calendarRef = useRef(null);
  const effectiveNoteDate = selectedDateStr || todayStr;

  // Month navigation
  const prevMonth = () => {
    setCurrentCalendarDate(new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCurrentCalendarDate(new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth() + 1, 1));
  };

  const handleDateClick = async (dateStr) => {
    if (isEditingNote && noteDraft) {
      if (currentDailyNote) {
        if (noteDraft !== currentDailyNote.content) {
          updateNote(currentDailyNote.id, { content: noteDraft });
        }
      } else if (noteDraft.trim()) {
        addNote(effectiveNoteDate, noteDraft.trim(), 'daily');
      }
      setIsEditingNote(false);
      setTypedNote(null);
    }
    // Toggle date selection: click same date to unselect, or select newly clicked date
    setSelectedDateStr(prev => prev === dateStr ? null : dateStr);
  };

  // Find daily note for effectiveNoteDate (selectedDateStr or today)
  const currentDailyNote = notes.find(n => n.type === 'daily' && n.date === effectiveNoteDate);
  // null means no unsaved text: the box shows the saved note of the selected day.
  const [typedNote, setTypedNote] = useState(null);
  const noteDraft = typedNote !== null ? typedNote : (currentDailyNote ? currentDailyNote.content : '');
  const [isEditingNote, setIsEditingNote] = useState(false);

  // Keep references for auto-save on unmount/navigation
  const noteDraftRef = useRef(noteDraft);
  const currentDailyNoteRef = useRef(currentDailyNote);
  const effectiveNoteDateRef = useRef(effectiveNoteDate);
  const isEditingNoteRef = useRef(isEditingNote);
  // The note functions change on every NoteProvider render, so the unmount effect reads them from refs
  const addNoteRef = useRef(addNote);
  const updateNoteRef = useRef(updateNote);

  // Escape closes the month picker
  useEffect(() => {
    if (!showYearMonthPicker) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowYearMonthPicker(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showYearMonthPicker]);

  useEffect(() => {
    noteDraftRef.current = noteDraft;
    currentDailyNoteRef.current = currentDailyNote;
    effectiveNoteDateRef.current = effectiveNoteDate;
    isEditingNoteRef.current = isEditingNote;
    addNoteRef.current = addNote;
    updateNoteRef.current = updateNote;
  }, [noteDraft, currentDailyNote, effectiveNoteDate, isEditingNote, addNote, updateNote]);

  // Unselect date and undo logging state when clicking outside calendar
  useEffect(() => {
    if (!selectedDateStr) return;

    const handleOutsideClick = (e) => {
      // If clicked inside the calendar, allow calendar day clicks and navigation
      if (calendarRef.current && calendarRef.current.contains(e.target)) {
        return;
      }

      // If clicked on an activity pill, group filter title, or inline expand button, keep logging open
      if (e.target.closest('.pill, .subactivity-pill, .pills-container, .activity-group-title, .inline-logging-expand-btn')) {
        return;
      }

      // If clicked inside the notes editor, allow writing notes for the selected date
      if (e.target.closest('.notes-editor, .notes-editor-container')) {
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

  const handleNoteBlur = async () => {
    setIsEditingNote(false);
    setTypedNote(null);
    const draft = noteDraft;
    const existing = currentDailyNote;
    if (existing) {
      if (draft !== existing.content) {
        await run(() => updateNote(existing.id, { content: draft }), 'Could not save the note. Please try again.');
      }
    } else if (draft && draft.trim()) {
      await run(() => addNote(effectiveNoteDate, draft.trim(), 'daily'), 'Could not save the note. Please try again.');
    }
  };

  // Auto-save pending note content if navigating or unmounting
  useEffect(() => {
    return () => {
      const draft = noteDraftRef.current;
      const existing = currentDailyNoteRef.current;
      const dateStr = effectiveNoteDateRef.current;
      const wasEditing = isEditingNoteRef.current;
      if (wasEditing && draft) {
        if (existing) {
          if (draft !== existing.content) {
            updateNoteRef.current(existing.id, { content: draft });
          }
        } else if (draft.trim()) {
          addNoteRef.current(dateStr, draft.trim(), 'daily');
        }
      }
    };
  }, []);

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
      let dayWithSuffix;
      if (day > 3 && day < 21) {
        dayWithSuffix = `${day}th`;
      } else {
        switch (day % 10) {
          case 1: dayWithSuffix = `${day}st`; break;
          case 2: dayWithSuffix = `${day}nd`; break;
          case 3: dayWithSuffix = `${day}rd`; break;
          default: dayWithSuffix = `${day}th`; break;
        }
      }
      return `${dayWithSuffix} ${monthName}`;
    } catch {
      return ds;
    }
  };

  const formatDateForNotes = (ds) => {
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    if (ds === todayStr) return 'Today';

    try {
      const [year, month, day] = ds.split('-').map(Number);
      const date = new Date(year, month - 1, day);
      const monthName = date.toLocaleString('default', { month: 'long' });
      let dayWithSuffix;
      if (day > 3 && day < 21) {
        dayWithSuffix = `${day}th`;
      } else {
        switch (day % 10) {
          case 1: dayWithSuffix = `${day}st`; break;
          case 2: dayWithSuffix = `${day}nd`; break;
          case 3: dayWithSuffix = `${day}rd`; break;
          default: dayWithSuffix = `${day}th`; break;
        }
      }
      return `${dayWithSuffix} ${monthName}`;
    } catch {
      return ds;
    }
  };

  const formatReminderTime = (dateStr, timeStr) => {
    try {
      const reminderDate = new Date(`${dateStr}T${timeStr}`);
      if (isNaN(reminderDate.getTime())) return `${dateStr} ${timeStr}`;

      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const reminderDay = new Date(reminderDate.getFullYear(), reminderDate.getMonth(), reminderDate.getDate());

      let dStr;
      if (reminderDay.getTime() === today.getTime()) {
        dStr = 'Today';
      } else if (reminderDay.getTime() === tomorrow.getTime()) {
        dStr = 'Tomorrow';
      } else {
        dStr = reminderDate.toLocaleDateString();
      }
      const tStr = reminderDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return `${dStr} at ${tStr}`;
    } catch {
      return `${dateStr} at ${timeStr}`;
    }
  };

  const isReminderExpired = (dateStr, timeStr) => {
    try {
      const reminderDateTime = new Date(`${dateStr}T${timeStr}`);
      return reminderDateTime < new Date();
    } catch {
      return false;
    }
  };

  // Activity dots helper for a date (supports filtering by selected activity)
  const getDotsForDate = (dateStr) => {
    const loggedIds = new Set(logs[dateStr] || []);
    const scheduledIds = new Set(schedules[dateStr] || []);
    const skippedIds = new Set(skipped[dateStr] || []);
    if (loggedIds.size === 0 && scheduledIds.size === 0) return null;

    const dots = [];
    const activitiesToConsider = selectedActivityId
      ? activities.filter(a => a.id === selectedActivityId)
      : activities;

    activitiesToConsider.forEach(activity => {
      if (activity.subActivities && activity.subActivities.length > 0) {
        let anySubLogged = false;
        activity.subActivities.forEach(sub => {
          const color = sub.color || 'var(--accent-primary)';
          if (loggedIds.has(sub.id)) {
            anySubLogged = true;
            dots.push({ color, variant: 'logged' });
          } else if (scheduledIds.has(sub.id) && !skippedIds.has(sub.id)) {
            dots.push({ color, variant: dateStr < todayStr ? 'missed' : 'scheduled' });
          }
        });

        if (
          scheduledIds.has(activity.id) &&
          !skippedIds.has(activity.id) &&
          !loggedIds.has(activity.id) &&
          !anySubLogged
        ) {
          dots.push({
            color: 'var(--accent-primary)',
            variant: dateStr < todayStr ? 'missed' : 'scheduled'
          });
        }
      } else if (loggedIds.has(activity.id)) {
        dots.push({ color: 'var(--accent-primary)', variant: 'logged' });
      } else if (scheduledIds.has(activity.id) && !skippedIds.has(activity.id)) {
        dots.push({
          color: 'var(--accent-primary)',
          variant: dateStr < todayStr ? 'missed' : 'scheduled'
        });
      }
    });

    if (dots.length === 0) return null;

    return (
      <div className="calendar-dots">
        {dots.slice(0, 4).map((dot, idx) => (
          <span
            key={idx}
            className={`calendar-dot ${dot.variant === 'logged' ? '' : `${dot.variant}-dot`}`}
            style={
              dot.variant === 'logged'
                ? { backgroundColor: dot.color }
                : (dot.variant === 'scheduled' ? { borderColor: dot.color } : undefined)
            }
          ></span>
        ))}
      </div>
    );
  };

  // Calendar render
  const renderCalendar = () => {
    const year = currentCalendarDate.getFullYear();
    const month = currentCalendarDate.getMonth();
    const monthName = currentCalendarDate.toLocaleString('default', { month: 'long' });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthLastDate = new Date(year, month, 0);
    const prevMonthDays = prevMonthLastDate.getDate();

    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const cells = [];

    // Weekdays
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weekdayHeaders = weekdays.map(day => (
      <div key={`weekday-${day}`} className="weekday">{day}</div>
    ));

    const formatDayLabel = (d) => d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    // Previous month days
    for (let i = firstDay; i > 0; i--) {
      const day = prevMonthDays - i + 1;
      const prevDate = new Date(year, month - 1, day);
      const dateStr = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push(
        <button
          type="button"
          key={`prev-${day}`}
          className="calendar-day other-month"
          aria-label={formatDayLabel(prevDate)}
          aria-pressed={dateStr === selectedDateStr}
          onClick={() => handleDateClick(dateStr)}
        >
          <span className="calendar-date-num">{day}</span>
          {getDotsForDate(dateStr)}
        </button>
      );
    }

    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const isToday = dateStr === todayStr;
      const isSelected = selectedDateStr && dateStr === selectedDateStr;

      let dayClasses = 'calendar-day';
      if (isToday) dayClasses += ' today';
      if (isSelected) dayClasses += ' selected';

      cells.push(
        <button
          type="button"
          key={`curr-${day}`}
          className={dayClasses}
          aria-label={formatDayLabel(new Date(year, month, day))}
          aria-pressed={Boolean(isSelected)}
          aria-current={isToday ? 'date' : undefined}
          onClick={() => handleDateClick(dateStr)}
        >
          <span className="calendar-date-num">{day}</span>
          {getDotsForDate(dateStr)}
        </button>
      );
    }

    // Next month days
    const totalCells = 42;
    const remainingCells = totalCells - (firstDay + daysInMonth);
    for (let i = 1; i <= remainingCells; i++) {
      const nextDate = new Date(year, month + 1, i);
      const dateStr = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      cells.push(
        <button
          type="button"
          key={`next-${i}`}
          className="calendar-day other-month"
          aria-label={formatDayLabel(nextDate)}
          aria-pressed={dateStr === selectedDateStr}
          onClick={() => handleDateClick(dateStr)}
        >
          <span className="calendar-date-num">{i}</span>
          {getDotsForDate(dateStr)}
        </button>
      );
    }

    const selectedActivity = activities.find(a => a.id === selectedActivityId);
    const currentActivityTitle = selectedActivity 
      ? selectedActivity.name 
      : (activities.length > 0 ? activities[0].name : 'All Activities');

    return (
      <section className="calendar-view" id="calendar-view" ref={calendarRef}>
        <div className="calendar-header">
          <button id="prev-month" className="calendar-nav-btn" onClick={prevMonth} aria-label="Previous month">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M10 12L6 8l4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
          <div 
            className="calendar-title-container clickable" 
            title="Click to choose other months and activities"
            style={{ cursor: 'pointer', position: 'relative' }}
          >
            <h2 className="calendar-title" id="calendar-title">
              <button type="button" className="calendar-title-btn" onClick={openYearMonthPicker} aria-haspopup="dialog">
                {currentActivityTitle}
              </button>
            </h2>
            <span className="calendar-subtitle" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: '500' }}>
              {monthName} {year}
            </span>
          </div>
          <button id="next-month" className="calendar-nav-btn" onClick={nextMonth} aria-label="Next month">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
        <div className="calendar-grid" id="calendar-grid">
          {weekdayHeaders}
          {cells}
        </div>
      </section>
    );
  };

  // Activities to show
  const activitiesToShow = activitiesExpanded || !isMobileViewport ? activities : activities.slice(0, 3);

  // Goals to show
  const activeGoals = goals.filter(g => !g.completed);
  const completedGoals = goals.filter(g => g.completed);
  const goalsToShow = goalsExpanded
    ? [...activeGoals, ...completedGoals]
    : (isMobileViewport ? activeGoals.slice(0, 4) : activeGoals);

  // Reminders to show
  const sortedReminders = [...reminders].sort((a, b) => {
    const dateTimeA = new Date(`${a.date}T${a.time}`);
    const dateTimeB = new Date(`${b.date}T${b.time}`);
    return dateTimeA - dateTimeB;
  });
  const now = today;
  const futureReminders = sortedReminders.filter(r => new Date(`${r.date}T${r.time}`) >= now);
  const pastReminders = sortedReminders.filter(r => new Date(`${r.date}T${r.time}`) < now).reverse();

  let remindersToShow;
  if (remindersExpanded) {
    remindersToShow = sortedReminders;
  } else if (isMobileViewport) {
    remindersToShow = futureReminders.slice(0, 2);
    if (remindersToShow.length < 2 && pastReminders.length > 0) {
      remindersToShow.push(...pastReminders.slice(0, 2 - remindersToShow.length));
    }
  } else {
    remindersToShow = [...futureReminders, ...pastReminders];
  }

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
        activities: !selectedDateStr && !isMobileViewport && isElementOverflowing(activityListRef.current),
        inlineActivities: Boolean(selectedDateStr) && !isMobileViewport && (inlineLoggingExpanded || isElementOverflowing(activityListRef.current)),
        notes: isElementOverflowing(notesEditorRef.current),
        goals: !isMobileViewport && isElementOverflowing(goalListRef.current),
        reminders: !isMobileViewport && isElementOverflowing(remindersListRef.current)
      };
      setOverflowState(prev => (
        prev.activities === next.activities &&
        prev.inlineActivities === next.inlineActivities &&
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
      [activityListRef.current, notesEditorRef.current, goalListRef.current, remindersListRef.current]
        .filter(Boolean)
        .forEach(el => observer.observe(el));
    }

    return () => {
      cancelled = true;
      window.removeEventListener('resize', measureOverflow);
      if (observer) observer.disconnect();
    };
  }, [
    activities,
    goals,
    reminders,
    noteDraft,
    selectedDateStr,
    activitiesExpanded,
    inlineLoggingExpanded,
    goalsExpanded,
    remindersExpanded,
    isMobileViewport,
    activitiesLoading,
    goalsLoading,
    remindersLoading
  ]);

  const showActivitiesBtn = Boolean(selectedDateStr) || activitiesExpanded || (isMobileViewport ? activities.length > 3 : overflowState.activities);
  const showNotesBtn = overflowState.notes;
  const showGoalsBtn = goalsExpanded || completedGoals.length > 0 || (isMobileViewport ? activeGoals.length > 4 : overflowState.goals);
  const showRemindersBtn = remindersExpanded || (isMobileViewport ? sortedReminders.length > 2 : overflowState.reminders);

  // Currently logged and scheduled IDs for selectedDateStr
  const currentLoggedIds = new Set(selectedDateStr ? (logs[selectedDateStr] || []) : []);
  const currentScheduledIds = new Set(selectedDateStr ? (schedules[selectedDateStr] || []) : []);
  const currentSkippedIds = new Set(selectedDateStr ? (skipped[selectedDateStr] || []) : []);

  const isInlineExpanded = Boolean(selectedDateStr) && inlineLoggingExpanded;
  const hasExpandedInteraction = (!selectedDateStr && activitiesExpanded) || isInlineExpanded || goalsExpanded || remindersExpanded;

  return (
    <div className={`main-layout ${hasExpandedInteraction ? 'expanded-active' : ''}`}>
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
        {/* Activities Component */}
        <section 
          className={`activities-component ${selectedDateStr ? 'inline-logging-open' : ''} ${isInlineExpanded ? 'expanded' : ''}`} 
          onClick={(e) => {
            if (e.target.closest('.show-all-btn, .activity-item, .pill, .activity-group-title, .inline-logging-interface, button')) return;
            navigate('/activities');
          }}
          style={{ cursor: selectedDateStr ? 'default' : 'pointer' }}
        >
          <div className="section-header">
            <h2><button type="button" className="section-title-link" onClick={(e) => { e.stopPropagation(); navigate('/activities'); }}>Activities</button></h2>
            {showActivitiesBtn && (
              <button 
                className={`show-all-btn ${!selectedDateStr && activitiesExpanded ? 'expanded' : ''}`} 
                id="activities-show-all" 
                title={selectedDateStr ? "Show all activities" : (activitiesExpanded ? 'Collapse' : 'Show all')}
                aria-label={selectedDateStr ? "Show all activities" : (activitiesExpanded ? 'Collapse' : 'Show all')}
                onClick={(e) => {
                  e.stopPropagation();
                  if (selectedDateStr) {
                    setSelectedDateStr(null);
                    setInlineLoggingExpanded(false);
                  } else {
                    setActivitiesExpanded(!activitiesExpanded);
                  }
                }}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M8 10L4 6h8l-4 4z" fill="currentColor"/>
                </svg>
              </button>
            )}
          </div>
          <div ref={activityListRef} id="activity-list" className={`activity-list ${selectedDateStr ? 'inline-logging-active' : ''} ${(selectedDateStr ? isInlineExpanded : activitiesExpanded) ? 'expanded' : ''}`}>
            {selectedDateStr ? (
              activitiesLoading ? (
                <p style={{ padding: '0 1rem', opacity: 0.7 }}>Loading activities...</p>
              ) : (
                <div className="inline-logging-interface">
                  <div className="inline-logging-header">
                    <h3>{formatDateForInline(selectedDateStr)}</h3>
                    {overflowState.inlineActivities && (
                      <button
                        type="button"
                        className="inline-logging-expand-btn"
                        aria-label={isInlineExpanded ? 'Collapse events' : 'Show all events'}
                        onClick={(e) => {
                          e.stopPropagation();
                          setInlineLoggingExpanded(prev => !prev);
                        }}
                      >
                        {isInlineExpanded ? 'Collapse' : 'Show all events'}
                      </button>
                    )}
                  </div>
                  <div className="inline-activities-container">
                    {activities.length === 0 ? (
                      <p style={{ padding: '0 0.5rem', opacity: 0.7 }}>No activities yet.</p>
                    ) : (
                      activities.map(activity => {
                        const hasSubs = activity.subActivities && activity.subActivities.length > 0;
                        const isParentScheduled = currentScheduledIds.has(activity.id) && !currentSkippedIds.has(activity.id);

                        if (hasSubs) {
                          return (
                            <div key={activity.id} className="activity-group">
                              <h4 className="activity-group-title">
                                <button
                                  type="button"
                                  className="activity-group-title-btn"
                                  aria-pressed={selectedActivityId === activity.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedActivityId(prev => prev === activity.id ? null : activity.id);
                                  }}
                                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                                  title={selectedActivityId === activity.id ? "Click to clear calendar filter" : "Click to filter calendar for this activity"}
                                >
                                <span>{activity.name}</span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                  {isParentScheduled && (
                                    <span className="scheduled-pill-badge">Scheduled</span>
                                  )}
                                  {selectedActivityId === activity.id && (
                                    <span style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', fontWeight: 'normal' }}>filtered</span>
                                  )}
                                </span>
                                </button>
                              </h4>
                              <div className="pills-container">
                                {activity.subActivities.map(sub => {
                                  const isSelected = currentLoggedIds.has(sub.id);
                                  const isSubScheduled = currentScheduledIds.has(sub.id) && !currentSkippedIds.has(sub.id);
                                  const color = sub.color || 'var(--accent-primary)';
                                  return (
                                    <button
                                      type="button"
                                      key={sub.id}
                                      aria-pressed={isSelected}
                                      className={`pill ${isSelected ? 'selected' : ''} ${!isSelected && isSubScheduled ? 'scheduled-pending' : ''}`}
                                      data-id={sub.id}
                                      data-date={selectedDateStr}
                                      data-scheduled={isSubScheduled ? 'true' : undefined}
                                      title={isSubScheduled ? 'Scheduled for this date' : undefined}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        run(() => toggleActivityLog(sub.id, selectedDateStr), 'Could not update the activity. Please try again.');
                                      }}
                                      style={{
                                        cursor: 'pointer',
                                        borderColor: isSelected ? color : `${color}55`,
                                        backgroundColor: isSelected ? `${color}25` : 'var(--bg-primary)',
                                        color: isSelected ? color : 'var(--text-primary)'
                                      }}
                                    >
                                      {sub.name}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }

                        const isSelected = currentLoggedIds.has(activity.id);
                        const color = 'var(--accent-primary)';
                        return (
                          <div key={activity.id} className="activity-group">
                            <div className="pills-container">
                              <button
                                type="button"
                                key={activity.id}
                                aria-pressed={isSelected}
                                className={`pill ${isSelected ? 'selected' : ''} ${!isSelected && isParentScheduled ? 'scheduled-pending' : ''}`}
                                data-id={activity.id}
                                data-date={selectedDateStr}
                                data-scheduled={isParentScheduled ? 'true' : undefined}
                                title={isParentScheduled ? 'Scheduled for this date' : undefined}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  run(() => toggleActivityLog(activity.id, selectedDateStr), 'Could not update the activity. Please try again.');
                                }}
                                style={{
                                  cursor: 'pointer',
                                  borderColor: isSelected ? color : 'var(--border-color)',
                                  backgroundColor: isSelected ? 'rgba(var(--accent-primary-rgb, 88, 166, 255), 0.14)' : 'var(--bg-primary)',
                                  color: isSelected ? color : 'var(--text-primary)'
                                }}
                              >
                                {activity.name}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )
            ) : (
              activitiesLoading ? (
                <p style={{ padding: '0 1rem', opacity: 0.7 }}>Loading activities...</p>
              ) : activities.length === 0 ? (
                <p style={{ padding: '0 1rem', opacity: 0.7 }}>No activities yet.</p>
              ) : (
                <ul className="activity-items-ul" style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {activitiesToShow.map(activity => {
                    const isSelected = selectedActivityId === activity.id;
                    const subCount = activity.subActivities ? activity.subActivities.length : 0;
                    return (
                      <li 
                        key={activity.id} 
                        className={`activity-item ${isSelected ? 'selected' : ''}`} 
                        data-id={activity.id}
                      >
                        <button
                          type="button"
                          className="activity-main"
                          aria-pressed={isSelected}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedActivityId(prev => prev === activity.id ? null : activity.id);
                          }}
                          title={isSelected ? "Click to clear calendar filter" : "Click to filter calendar for this activity"}
                          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                        >
                          <span>{activity.name}</span>
                          {isSelected ? (
                            <span style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', fontWeight: 'normal' }}>filtered</span>
                          ) : subCount > 0 ? (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                              {subCount} sub{subCount > 1 ? 's' : ''}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )
            )}
          </div>
        </section>

        {/* Notes Component */}
        <section 
          className={`notes-component ${selectedDateStr ? 'compact-for-logging' : ''}`}
          onClick={(e) => {
            if (e.target.closest('.show-all-btn, .notes-editor, textarea, button')) return;
            navigate('/notes');
          }}
          style={{ cursor: 'pointer' }}
        >
          <div className="section-header">
            <h2><button type="button" className="section-title-link" onClick={(e) => { e.stopPropagation(); navigate('/notes'); }}>Notes</button></h2>
            {showNotesBtn && (
              <button 
                className="show-all-btn" 
                id="notes-show-all" 
                title="Show all notes"
                aria-label="Show all notes"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate('/notes');
                }}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M8 10L4 6h8l-4 4z" fill="currentColor"/>
                </svg>
              </button>
            )}
          </div>
          <div id="notes-preview" className="notes-preview">
            <div className="notes-date-header">
              📝 Notes for {formatDateForNotes(effectiveNoteDate)}:
            </div>
            <div className="notes-editor-container home-notes-editor-container">
              <textarea 
                ref={notesEditorRef}
                className="notes-editor home-notes-editor"
                placeholder="Write your note for this day"
                value={noteDraft}
                onFocus={() => setIsEditingNote(true)}
                onChange={e => setTypedNote(e.target.value)}
                onBlur={handleNoteBlur}
                onClick={e => e.stopPropagation()}
              />
            </div>
          </div>
        </section>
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

        {renderCalendar()}
      </div>

      {/* Right Column: Goals and Reminders */}
      <div className="right-column">
        {/* Goals Component */}
        <section 
          className="goals-component"
          onClick={(e) => {
            if (e.target.closest('.show-all-btn, .goal-item, button')) return;
            navigate('/goals');
          }}
          style={{ cursor: 'pointer' }}
        >
          <div className="section-header">
            <h2><button type="button" className="section-title-link" onClick={(e) => { e.stopPropagation(); navigate('/goals'); }}>Goals</button></h2>
            {showGoalsBtn && (
              <button 
                className={`show-all-btn ${goalsExpanded ? 'expanded' : ''}`}
                id="goals-show-all" 
                title={goalsExpanded ? 'Collapse' : 'Show all'}
                aria-label={goalsExpanded ? 'Collapse' : 'Show all'}
                onClick={(e) => {
                  e.stopPropagation();
                  setGoalsExpanded(!goalsExpanded);
                }}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M8 10L4 6h8l-4 4z" fill="currentColor"/>
                </svg>
              </button>
            )}
          </div>
          <ul ref={goalListRef} id="goal-list" className={`goal-list ${goalsExpanded ? 'expanded' : ''}`}>
            {goalsLoading ? (
              <p style={{ padding: '0 1rem', opacity: 0.7 }}>Loading goals...</p>
            ) : activeGoals.length === 0 && completedGoals.length === 0 ? (
              <p style={{ padding: '0 1rem', opacity: 0.7 }}>Add a goal to get started.</p>
            ) : activeGoals.length === 0 && !goalsExpanded ? (
              <p style={{ padding: '0 1rem', opacity: 0.7 }}>All goals completed! 🎉</p>
            ) : (
              goalsToShow.map(goal => (
                <li 
                  key={goal.id} 
                  className={`goal-item ${goal.completed ? 'completed' : 'pending'}`}
                  data-id={goal.id}
                >
                  <button
                    type="button"
                    className="goal-item-toggle"
                    aria-pressed={Boolean(goal.completed)}
                    onClick={(e) => {
                      e.stopPropagation();
                      run(() => toggleGoal(goal.id), 'Could not update the goal. Please try again.');
                    }}
                    title={goal.completed ? "Click to mark as pending" : "Click to mark as completed"}
                  >
                    <span style={{ textDecoration: goal.completed ? 'line-through' : 'none' }}>
                      {goal.name || goal.title}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </section>

        {/* Reminders Component */}
        <section 
          className="reminders-component"
          onClick={(e) => {
            if (e.target.closest('.show-all-btn, .reminder-preview-item, button')) return;
            navigate('/reminders');
          }}
          style={{ cursor: 'pointer' }}
        >
          <div className="section-header">
            <h2><button type="button" className="section-title-link" onClick={(e) => { e.stopPropagation(); navigate('/reminders'); }}>Reminders</button></h2>
            {showRemindersBtn && (
              <button 
                className={`show-all-btn ${remindersExpanded ? 'expanded' : ''}`}
                id="reminders-show-all" 
                title={remindersExpanded ? 'Collapse' : 'Show all'}
                aria-label={remindersExpanded ? 'Collapse' : 'Show all'}
                onClick={(e) => {
                  e.stopPropagation();
                  setRemindersExpanded(!remindersExpanded);
                }}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M8 10L4 6h8l-4 4z" fill="currentColor"/>
                </svg>
              </button>
            )}
          </div>
          <div ref={remindersListRef} id="reminders-preview" className={`reminders-preview ${remindersExpanded ? 'expanded' : ''}`}>
            {remindersLoading ? (
              <p style={{ padding: '0 1rem', opacity: 0.7 }}>Loading reminders...</p>
            ) : remindersToShow.length === 0 ? (
              <p style={{ padding: '0 1rem', opacity: 0.7 }}>No reminders set.</p>
            ) : (
              remindersToShow.map(reminder => {
                const expired = isReminderExpired(reminder.date, reminder.time);
                return (
                  <button
                    type="button"
                    key={reminder.id}
                    className={`reminder-preview-item ${expired ? 'expired' : ''}`}
                    onClick={() => navigate('/reminders')}
                  >
                    <div className="reminder-preview-title">{reminder.text}</div>
                    <div className="reminder-preview-time">{formatReminderTime(reminder.date, reminder.time)}</div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Year/Month/Activity Picker Modal */}
      {showYearMonthPicker && (
        <section 
          id="year-month-picker-modal" 
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-label="Choose month, year and activity"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            backdropFilter: 'blur(4px)'
          }}
          onClick={(e) => {
            if (e.target.id === 'year-month-picker-modal') {
              setShowYearMonthPicker(false);
            }
          }}
        >
          <div 
            className="modal-content"
            style={{
              backgroundColor: 'var(--surface-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius)',
              border: '1px solid var(--border-color)',
              boxShadow: 'var(--shadow)',
              padding: '1.75rem',
              maxWidth: '480px',
              width: '90%'
            }}
          >
            <h3 style={{ margin: '0 0 1.25rem 0', fontSize: '1.15rem', fontWeight: 600, textAlign: 'center' }}>
              Select Year, Month, and Activity
            </h3>
            <div className="year-month-picker">
              <div className="year-picker-section">
                <label htmlFor="year-select">Year:</label>
                <select 
                  id="year-select" 
                  className="picker-select"
                  value={pickerYear}
                  onChange={(e) => setPickerYear(Number(e.target.value))}
                >
                  {(() => {
                    const currentY = new Date().getFullYear();
                    const opts = [];
                    for (let y = currentY - 5; y <= currentY + 2; y++) {
                      opts.push(<option key={y} value={y}>{y}</option>);
                    }
                    return opts;
                  })()}
                </select>
              </div>
              <div className="month-picker-section">
                <label htmlFor="month-select">Month:</label>
                <select 
                  id="month-select" 
                  className="picker-select"
                  value={pickerMonth}
                  onChange={(e) => setPickerMonth(Number(e.target.value))}
                >
                  {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((name, idx) => (
                    <option key={name} value={idx}>{name}</option>
                  ))}
                </select>
              </div>
              <div className="activity-picker-section">
                <label htmlFor="activity-select">Activity:</label>
                <select 
                  id="activity-select" 
                  className="picker-select"
                  value={pickerActivityId}
                  onChange={(e) => setPickerActivityId(e.target.value)}
                >
                  <option value="">All Activities</option>
                  {activities.map(act => (
                    <option key={act.id} value={act.id}>{act.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="modal-actions">
              <button 
                id="apply-year-month" 
                className="btn-confirm header-btn"
                onClick={handleApplyYearMonth}
                style={{
                  backgroundColor: 'var(--primary-color)',
                  color: 'var(--text-on-primary, #ffffff)',
                  border: 'none',
                  padding: '0.6rem 1.25rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Apply
              </button>
              <button 
                id="cancel-year-month" 
                className="btn-cancel header-btn"
                onClick={() => setShowYearMonthPicker(false)}
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-color)',
                  padding: '0.6rem 1.25rem',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
