import { useState } from 'react'
import { getWeekStart, parseDateString } from '../utils/week.js'
import WeeklySchedule from './WeeklySchedule.jsx'
import TaskList from './TaskList.jsx'
import WeeklyStats from './WeeklyStats.jsx'
import AiSummaryCard from './AiSummaryCard.jsx'
import ObservationList from './ObservationList.jsx'
import DocumentList from './DocumentList.jsx'

export default function ChildWorkspace({ childId, user }) {
  const [week, setWeek] = useState(getWeekStart)
  const [tasks, setTasks] = useState([])
  const [statsRefresh, setStatsRefresh] = useState(0)
  const [summaryRefresh, setSummaryRefresh] = useState(0)
  function recordsChanged() {
    setSummaryRefresh(key => key + 1)
  }
  const specialist = user.role === 'specialist'
  const latestDueDate = tasks.reduce((last, task) => task.dueDate > last ? task.dueDate : last, '')
  const latestWeek = latestDueDate && getWeekStart(parseDateString(latestDueDate))
  const weekProps = { childId, week, onWeekChange: setWeek }

  return (
    <div className="workspace">
      <div className="workspace-main">
        <div className="page-card">
          <WeeklySchedule {...weekProps} tasks={tasks} currentUserId={user.id} canEdit onChange={recordsChanged} />
        </div>
        <div className="page-card">
          <TaskList childId={childId} canAssign onTasksLoaded={setTasks}
            onTaskAssigned={() => {
              setStatsRefresh(key => key + 1)
              recordsChanged()
            }} />
        </div>
        <div className="page-card">
          <ObservationList childId={childId} currentUserId={user.id} canWrite={specialist} onChange={recordsChanged} />
        </div>
        {specialist && <div className="page-card"><DocumentList childId={childId} /></div>}
      </div>
      <div className="workspace-side">
        <div className="page-card ai-card">
          <AiSummaryCard key={summaryRefresh} {...weekProps} />
        </div>
        <div className="page-card">
          <WeeklyStats {...weekProps} refreshKey={statsRefresh} latestWeek={latestWeek} />
        </div>
      </div>
    </div>
  )
}
