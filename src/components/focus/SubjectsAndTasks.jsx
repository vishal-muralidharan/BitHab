/** The first few subjects and open tasks from the Focus page, to look at during a session. */
export default function SubjectsAndTasks({ subjects, tasks, completedTasks }) {
  const incompleteTasks = tasks.filter(t => !completedTasks?.[t]);

  return (
    <div className="deep-work-subjects-tasks">
      <div className="deep-work-section subjects">
        <h4>
          <i className="fas fa-book-open" aria-hidden="true"></i>
          <span>Subjects</span>
        </h4>
        <ul className="deep-work-list" id="deep-subjects-list">
          {subjects.length > 0 ? (
            subjects.slice(0, 5).map((subject, i) => (
              <li key={i}>
                {subject}
              </li>
            ))
          ) : (
            <li className="empty-notice">
              Add subjects in focus mode
            </li>
          )}
        </ul>
      </div>
      <div className="deep-work-section tasks">
        <h4>
          <i className="fas fa-list-check" aria-hidden="true"></i>
          <span>Tasks</span>
        </h4>
        <ul className="deep-work-list" id="deep-tasks-list">
          {incompleteTasks.length > 0 ? (
            incompleteTasks.slice(0, 5).map((task, i) => (
              <li key={i}>
                {task}
              </li>
            ))
          ) : (
            <li className="empty-notice">
              Add tasks in focus mode
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
