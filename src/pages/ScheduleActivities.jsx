import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import PatternModal from '../components/schedule/PatternModal';
import DateStatusModal from '../components/schedule/DateStatusModal';
import EndingSchedules from '../components/schedule/EndingSchedules';
import ActivityPicker from '../components/schedule/ActivityPicker';
import ScheduleCalendar from '../components/schedule/ScheduleCalendar';
import ActivityProgress from '../components/schedule/ActivityProgress';
import { WEEKDAY_LABELS, getDefaultPatternDraft } from '../utils/patternDraft';
import { useActivities } from '../context/ActivityContext';
import { userMessageFor } from '../utils/docSize';
import { parseLocalDateStr } from '../utils/date';
import {
  MAX_PATTERN_DAYS,
  earliestOngoingStart,
  useSchedule,
  formatLocalDateStr,
  computeActivityProgress
} from '../context/ScheduleContext';
import '../assets/css/schedule.css';

export default function ScheduleActivities() {
  const navigate = useNavigate();
  // Set when a notice elsewhere opens this page for one habit
  const { state: opened } = useLocation();
  const { activeActivities: activities, loading: activitiesLoading } = useActivities();
  const {
    schedules,
    logs,
    skipped,
    patterns,
    scheduleActivity,
    unscheduleActivity,
    setDateStatus,
    applySchedulePattern,
    clearSchedulePattern
  } = useSchedule();

  const [todayDate] = useState(() => new Date());
  const todayStr = formatLocalDateStr(todayDate);

  const [selectedActivityId, setSelectedActivityId] = useState(opened?.activityId || null);
  const [selectedSubActivityId, setSelectedSubActivityId] = useState(opened?.subActivityId || null);
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [clickMode, setClickMode] = useState('toggle'); // 'toggle' | 'status'
  const [toastMessage, setToastMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Modal states
  const [showPatternModal, setShowPatternModal] = useState(false);
  const [patternDraft, setPatternDraft] = useState(() => getDefaultPatternDraft(null, todayStr));
  const [dateModalStr, setDateModalStr] = useState(null);

  const toastTimerRef = useRef(null);

  const selectedActivity = activities.find(a => a.id === selectedActivityId) || null;
  const hasSubActivities = Boolean(selectedActivity?.subActivities?.length);
  const validSubId = selectedActivity?.subActivities?.some(s => s.id === selectedSubActivityId)
    ? selectedSubActivityId
    : null;
  const effectiveScheduledId = validSubId || selectedActivity?.id || null;
  const selectedSubActivity = hasSubActivities
    ? selectedActivity.subActivities.find(s => s.id === validSubId) || null
    : null;
  const effectiveTargetName = selectedSubActivity
    ? `${selectedActivity.name} — ${selectedSubActivity.name}`
    : (selectedActivity?.name || '');

  const activePattern = effectiveScheduledId ? patterns[effectiveScheduledId] || null : null;

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (message) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(message);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage('');
    }, 2200);
  };

  const runScheduleAction = async (fn, successToast, fallbackError) => {
    setErrorMsg('');
    try {
      await fn();
      if (successToast) showToast(successToast);
    } catch (err) {
      setErrorMsg(userMessageFor(err, fallbackError));
    }
  };

  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const progress = computeActivityProgress({
    activity: selectedActivity,
    selectedSubActivityId: validSubId,
    schedules,
    logs,
    skipped,
    todayStr
  });

  const handleDateClick = async (day) => {
    if (!effectiveScheduledId) return;
    const dateStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

    if (clickMode === 'status') {
      setDateModalStr(dateStr);
      return;
    }

    const isScheduled = progress.isScheduledOnDate(dateStr);
    if (isScheduled) {
      await runScheduleAction(
        () => unscheduleActivity(effectiveScheduledId, dateStr),
        'Activity removed from schedule',
        'Could not update schedule. Please try again.'
      );
    } else {
      await runScheduleAction(
        () => scheduleActivity(effectiveScheduledId, dateStr),
        'Activity scheduled successfully',
        'Could not save schedule. Please try again.'
      );
    }
  };

  const openPatternModal = () => {
    if (!effectiveScheduledId) return;
    setPatternDraft(getDefaultPatternDraft(activePattern, todayStr));
    setShowPatternModal(true);
  };

  const toggleDraftWeekday = (dayIdx) => {
    setPatternDraft(prev => {
      const exists = prev.weekdays.includes(dayIdx);
      const next = exists
        ? prev.weekdays.filter(d => d !== dayIdx)
        : [...prev.weekdays, dayIdx].sort((a, b) => a - b);
      return { ...prev, weekdays: next };
    });
  };

  const toggleDraftMonthDay = (dayNum) => {
    setPatternDraft(prev => {
      const exists = prev.monthDays.includes(dayNum);
      const next = exists
        ? prev.monthDays.filter(d => d !== dayNum)
        : [...prev.monthDays, dayNum].sort((a, b) => a - b);
      return { ...prev, monthDays: next };
    });
  };

  const earliestStart = earliestOngoingStart(todayStr);
  const ongoingStartError = patternDraft.ongoing && !activePattern && patternDraft.startDate && patternDraft.startDate < earliestStart
    ? `Choose a start date on or after ${earliestStart}.`
    : '';

  const isPatternValid = () => {
    if (!patternDraft.startDate || ongoingStartError) return false;
    if (!patternDraft.ongoing && (!patternDraft.endDate || patternDraft.endDate < patternDraft.startDate)) return false;
    if (patternDraft.type === 'weekly') return patternDraft.weekdays.length > 0;
    if (patternDraft.type === 'monthly') return patternDraft.monthDays.length > 0;
    return Number(patternDraft.everyDays) >= 1;
  };

  const isPastPatternLimit = () => {
    if (patternDraft.ongoing) return false;
    // Turning an ongoing schedule into one with an end date starts it again from today
    const start = parseLocalDateStr(activePattern?.ongoing && patternDraft.startDate < todayStr ? todayStr : patternDraft.startDate);
    const end = parseLocalDateStr(patternDraft.endDate);
    // Rounded, because a day with a clock change is not 24 hours long
    return Boolean(start && end) && Math.round((end - start) / 86400000) > MAX_PATTERN_DAYS;
  };

  const handleApplyPattern = async (e) => {
    e.preventDefault();
    if (!effectiveScheduledId || !isPatternValid()) return;
    setShowPatternModal(false);
    await runScheduleAction(
      () => applySchedulePattern(effectiveScheduledId, patternDraft),
      'Schedule pattern saved',
      'Could not save schedule pattern. Please try again.'
    );
  };

  const handleClearPattern = async () => {
    if (!effectiveScheduledId) return;
    setShowPatternModal(false);
    await runScheduleAction(
      () => clearSchedulePattern(effectiveScheduledId),
      'Schedule pattern cleared',
      'Could not clear schedule pattern. Please try again.'
    );
  };

  const handleSetModalDateStatus = async (status) => {
    if (!effectiveScheduledId || !dateModalStr) return;
    const targetDate = dateModalStr;
    setDateModalStr(null);

    const toastLabels = {
      planned: 'Marked as planned',
      completed: 'Marked as completed',
      skipped: 'Marked as skipped',
      none: 'Removed from schedule'
    };

    await runScheduleAction(
      () => setDateStatus(effectiveScheduledId, targetDate, status),
      toastLabels[status],
      'Could not update date status. Please try again.'
    );
  };

  const getDateVisualState = (dateStr) => {
    const isScheduled = progress.isScheduledOnDate(dateStr);
    const isLogged = progress.isCompletedOnDate(dateStr);
    const isSkipped = progress.isSkippedOnDate(dateStr);

    if (isLogged) return { isScheduled, isLogged, isSkipped, dotVariant: 'completed', label: 'completed' };
    if (isSkipped) return { isScheduled, isLogged, isSkipped, dotVariant: 'skipped', label: 'skipped' };
    if (isScheduled && dateStr < todayStr) return { isScheduled, isLogged, isSkipped, dotVariant: 'missed', label: 'missed' };
    if (isScheduled) return { isScheduled, isLogged, isSkipped, dotVariant: 'planned', label: 'planned' };
    return { isScheduled: false, isLogged: false, isSkipped: false, dotVariant: null, label: 'not scheduled' };
  };

  const modalDateState = dateModalStr ? getDateVisualState(dateModalStr) : null;

  return (
    <>
      <div className="management-column schedule-page">
        <div className="page-header">
          <h1>Schedule Activities</h1>
          <button
            type="button"
            id="back-to-activities"
            className="back-btn"
            onClick={() => navigate('/activities')}
          >
            <i className="fas fa-arrow-left" aria-hidden="true"></i>
            <span>Back</span>
          </button>
        </div>

        {errorMsg && (
          <div className="schedule-error-alert" role="alert">
            <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
            <span>{errorMsg}</span>
            <button
              type="button"
              className="schedule-error-dismiss"
              aria-label="Dismiss error"
              onClick={() => setErrorMsg('')}
            >
              <i className="fas fa-times" aria-hidden="true"></i>
            </button>
          </div>
        )}

        <EndingSchedules
          patterns={patterns}
          activities={activities}
          today={todayStr}
          onOpen={(activityId, subActivityId) => {
            setSelectedActivityId(activityId);
            setSelectedSubActivityId(subActivityId);
          }}
        />

        <div className="schedule-controls">
          <ActivityPicker
            activities={activities}
            loading={activitiesLoading}
            selectedActivity={selectedActivity}
            selectedSubActivityId={validSubId}
            onSelectActivity={id => {
              setSelectedActivityId(id);
              setSelectedSubActivityId(null);
            }}
            onSelectSubActivity={setSelectedSubActivityId}
          />

          {effectiveScheduledId && (
            <div className="schedule-action-bar">
              <div className="schedule-mode-group" role="group" aria-label="Calendar click mode">
                <button
                  type="button"
                  className={`schedule-mode-btn ${clickMode === 'toggle' ? 'active' : ''}`}
                  aria-pressed={clickMode === 'toggle'}
                  onClick={() => setClickMode('toggle')}
                >
                  Quick Toggle
                </button>
                <button
                  type="button"
                  className={`schedule-mode-btn ${clickMode === 'status' ? 'active' : ''}`}
                  aria-pressed={clickMode === 'status'}
                  onClick={() => setClickMode('status')}
                >
                  Update Status
                </button>
              </div>

              <button
                type="button"
                className="schedule-pattern-btn"
                onClick={openPatternModal}
              >
                <i className="fas fa-repeat" aria-hidden="true"></i>
                <span>{activePattern ? 'Edit Schedule Pattern' : 'Set Schedule Pattern'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="schedule-layout">
          <div className="schedule-calendar-section">
            <div id="schedule-calendar-container" className="schedule-calendar-container">
              {!effectiveScheduledId ? (
                <div className="calendar-placeholder">
                  <i className="fas fa-hand-pointer" aria-hidden="true"></i>
                  <p>Select an activity above to view or set its schedule</p>
                </div>
              ) : (
                <ScheduleCalendar
                  currentDate={currentDate}
                  todayStr={todayStr}
                  getDateState={getDateVisualState}
                  onDayClick={handleDateClick}
                  onPrevMonth={handlePrevMonth}
                  onNextMonth={handleNextMonth}
                />
              )}
            </div>
          </div>

          <ActivityProgress hasTarget={Boolean(effectiveScheduledId)} progress={progress} activePattern={activePattern} />
        </div>
      </div>

      {/* Schedule Pattern Modal */}
      {showPatternModal && (
        <PatternModal
          effectiveTargetName={effectiveTargetName}
          weekdayLabels={WEEKDAY_LABELS}
          patternDraft={patternDraft}
          setPatternDraft={setPatternDraft}
          toggleDraftWeekday={toggleDraftWeekday}
          toggleDraftMonthDay={toggleDraftMonthDay}
          isPastPatternLimit={isPastPatternLimit}
          ongoingStartError={ongoingStartError}
          isPatternValid={isPatternValid}
          activePattern={activePattern}
          handleApplyPattern={handleApplyPattern}
          handleClearPattern={handleClearPattern}
          onClose={() => setShowPatternModal(false)}
        />
      )}

      {/* Date Status Modal */}
      {dateModalStr && modalDateState && (
        <DateStatusModal
          effectiveTargetName={effectiveTargetName}
          dateModalStr={dateModalStr}
          modalDateState={modalDateState}
          handleSetModalDateStatus={handleSetModalDateStatus}
          onClose={() => setDateModalStr(null)}
        />
      )}

      {toastMessage && (
        <div className="schedule-toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </>
  );
}
