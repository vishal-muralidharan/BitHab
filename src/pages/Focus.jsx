import { useState, useEffect } from 'react';
import Header from '../components/layout/Header';
import MobileTopbar from '../components/layout/MobileTopbar';
import BottomNav from '../components/layout/BottomNav';
import { useFocus } from '../context/FocusContext';
import { useAsyncAction } from '../hooks/useAsyncAction';

// A button that keeps the look of the text it replaced
const bareButton = { background: 'none', border: 'none', padding: 0, color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer' };

const MOTIVATIONAL_QUOTES = [
  { text: "Focus is the key to all achievement.", author: "Anonymous" },
  { text: "Concentration is the secret of strength.", author: "Ralph Waldo Emerson" },
  { text: "The successful warrior is the average man with laser-like focus.", author: "Bruce Lee" },
  { text: "Where focus goes, energy flows and results show.", author: "Tony Robbins" },
  { text: "Focus on being productive instead of busy.", author: "Tim Ferriss" },
  { text: "The art of being wise is knowing what to overlook.", author: "William James" },
  { text: "Clarity of mind means clarity of passion.", author: "Blaise Pascal" },
  { text: "Do not dwell in the past, do not dream of the future, concentrate the mind on the present moment.", author: "Buddha" }
];

export default function Focus() {
  const {
    subjects, tasks, completedTasks, selectedSubject, setSelectedSubject,
    status: loadStatus, retry: retryLoad, saveLists
  } = useFocus();
  const { run, error: saveError, clearError } = useAsyncAction();

  // Clock state
  const [now, setNow] = useState(() => new Date());

  const [subjectInput, setSubjectInput] = useState('');
  const [taskInput, setTaskInput] = useState('');

  // Quote
  const [quote] = useState(() => 
    MOTIVATIONAL_QUOTES[Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length)]
  );

  // Clock update
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // The change shows at once; a failed write rolls it back and says so
  const save = (updater) => run(() => saveLists(updater), 'Could not save your change. Please try again.');

  const handleAddSubject = () => {
    const trimmed = subjectInput.trim();
    if (!trimmed || subjects.includes(trimmed)) return;
    setSubjectInput('');
    save(prev => ({ subjects: [...prev.subjects, trimmed] }));
  };

  const handleDeleteSubject = (subj) => {
    if (selectedSubject === subj) setSelectedSubject('');
    save(prev => ({ subjects: prev.subjects.filter(s => s !== subj) }));
  };

  const handleAddTask = () => {
    const trimmed = taskInput.trim();
    if (!trimmed || tasks.includes(trimmed)) return;
    setTaskInput('');
    save(prev => ({ tasks: [...prev.tasks, trimmed] }));
  };

  const handleToggleTask = (task) => {
    save(prev => ({ completedTasks: { ...prev.completedTasks, [task]: !prev.completedTasks[task] } }));
  };

  const handleDeleteTask = (task) => {
    save(prev => {
      const completed = { ...prev.completedTasks };
      delete completed[task];
      return { tasks: prev.tasks.filter(t => t !== task), completedTasks: completed };
    });
  };

  // Format clock
  let hours = now.getHours();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const hoursStr = String(hours).padStart(2, '0');
  const minutesStr = String(now.getMinutes()).padStart(2, '0');
  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  });

  return (
    <div className="focus-mode" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <MobileTopbar />
      <Header />
      <h1 className="visually-hidden">Focus</h1>

      {/* Main Focus Container */}
      <div className="focus-container" id="focus-container" style={{ flex: 1 }}>
        {loadStatus === 'loading' && (
          <div className="no-data" role="status">Loading...</div>
        )}
        {loadStatus === 'error' && (
          <div className="lists-error-alert" role="alert">
            <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
            <span>Could not load your focus data. Changes are not saved until it loads.</span>
            <button type="button" className="lists-error-dismiss" onClick={retryLoad}>Retry</button>
          </div>
        )}
        {saveError && (
          <div className="lists-error-alert" role="alert">
            <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
            <span>{saveError}</span>
            <button type="button" className="lists-error-dismiss" onClick={clearError}>Dismiss</button>
          </div>
        )}
        <div className="three-column-layout">
          {/* Subject Column (Left) */}
          <div className="subject-column">
            <h3 className="section-title">
              <i className="fas fa-book-open" aria-hidden="true"></i>
              <span>Subjects</span>
            </h3>
            <div className="subject-input-section">
              <div className="input-with-icon">
                <label htmlFor="session-subject" className="visually-hidden">Subject</label>
                <input 
                  type="text" 
                  className="subject-input" 
                  id="session-subject" 
                  placeholder="Enter your subject"
                  value={subjectInput}
                  onChange={e => setSubjectInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleAddSubject(); }}
                />
                <button type="button" className="add-icon" id="add-subject" aria-label="Add subject" onClick={handleAddSubject}>
                  <i className="fas fa-plus" aria-hidden="true"></i>
                </button>
              </div>
              <div className="subjects-list" id="subjects-list" style={{ marginTop: '15px' }}>
                {subjects.map(s => {
                  const isSelected = selectedSubject === s;
                  return (
                    <div 
                      key={s} 
                      className={`subject-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => setSelectedSubject(isSelected ? '' : s)}
                    >
                      {/* The row handles the click, so Enter or Space on this button selects too */}
                      <button type="button" className="subject-item-text" aria-pressed={isSelected} style={{ ...bareButton, flex: 1, opacity: 1, fontWeight: isSelected ? '600' : '400' }}>{s}</button>
                      <button 
                        aria-label="Delete subject"
                        className="delete-item-btn"
                        onClick={(e) => { e.stopPropagation(); handleDeleteSubject(s); }}
                      >
                        <i className="fas fa-times"></i>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Focus Session Column (Center) */}
          <div className="focus-session-column">
            <div className="clock-container" id="clock-container">
              <div className="digital-clock" id="digital-clock">
                <div className="time-display" id="time-display">
                  <span className="hours" id="hours">{hoursStr}</span>
                  <span className="separator">:</span>
                  <span className="minutes" id="minutes">{minutesStr}</span>
                  <div className="ampm-display" id="ampm-display">
                    <span id="ampm">{ampm}</span>
                  </div>
                </div>
                <div className="date-display" id="date-display">
                  <span id="current-date">{formattedDate}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Tasks Column (Right) */}
          <div className="tasks-column">
            <h3 className="section-title">
              <i className="fas fa-list-check" aria-hidden="true"></i>
              <span>Tasks</span>
            </h3>
            <div className="goal-input-section">
              <div className="input-with-icon">
                <label htmlFor="session-task" className="visually-hidden">Task</label>
                <input 
                  type="text" 
                  className="task-input" 
                  id="session-task" 
                  placeholder="Enter your task"
                  value={taskInput}
                  onChange={e => setTaskInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleAddTask(); }}
                />
                <button type="button" className="add-icon" id="add-task" aria-label="Add task" onClick={handleAddTask}>
                  <i className="fas fa-plus" aria-hidden="true"></i>
                </button>
              </div>
              <div className="tasks-list" id="tasks-list" style={{ marginTop: '15px' }}>
                {tasks.map(t => {
                  const isDone = !!completedTasks[t];
                  return (
                    <div 
                      key={t}
                      className={`task-item ${isDone ? 'completed' : ''}`}
                    >
                      <div className="task-content" style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                        <input 
                          type="checkbox" 
                          checked={isDone} 
                          onChange={() => handleToggleTask(t)}
                          aria-label={t}
                        />
                        <span className="task-item-text">
                          {t}
                        </span>
                      </div>
                      <button 
                        aria-label="Delete task"
                        className="delete-item-btn"
                        onClick={() => handleDeleteTask(t)}
                      >
                        <i className="fas fa-times"></i>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Motivational Quote */}
        <div className="motivation-overlay" id="motivation-overlay">
          <div className="quote-container">
            <p className="quote-text" id="quote-text">"{quote.text}"</p>
            <p className="quote-author" id="quote-author">- {quote.author}</p>
          </div>
        </div>
      </div>
      <BottomNav />
    </div>
  );
}
