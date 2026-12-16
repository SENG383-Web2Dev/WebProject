import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, getWeekStart } from '../utils/week.js'

export default function WeekNav({ week, onChange }) {
  return (
    <div className="week-nav">
      <button type="button" aria-label="Previous" title="Previous week" onClick={() => onChange(addDays(week, -7))}>
        <ChevronLeft size={17} />
      </button>
      <button type="button" onClick={() => onChange(getWeekStart())}>This week</button>
      <button type="button" aria-label="Next" title="Next week" onClick={() => onChange(addDays(week, 7))}>
        <ChevronRight size={17} />
      </button>
    </div>
  )
}
