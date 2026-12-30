import { lessonSizes } from '../tutorPractice.js'

export default function TutorOptions({ value, onChange }) {
  return <div className="tutor-options">
    <div className="tutor-length" role="group" aria-label="Tutor session length">
      <span>Tutor questions</span>
      {lessonSizes.map(count =>
        <button key={count} type="button" aria-label={count + ' questions'}
          aria-pressed={value.count === count} data-sound="select"
          onClick={() => onChange({ ...value, count })}>{count}</button>)}
    </div>
    <label className="tutor-scope">
      <input type="checkbox" checked={value.allTopics}
        onChange={event => onChange({ ...value, allTopics: event.target.checked })} />
      Use any topic in this subject
    </label>
  </div>
}
