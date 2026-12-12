import { Link, useParams } from 'react-router-dom'
import { Card, Loading } from '../components/ui'
import { useProject } from '../hooks/useProject'

/** Screens whose features arrive in later phases. They say so plainly instead of showing dead controls. */
export function PlannedPage({ title, phase, items }: { title: string; phase: string; items: string[] }) {
  const { projectId } = useParams()
  const { project } = useProject(projectId)
  if (project === undefined) return <Loading />
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {project && <p className="mt-1 text-sm text-stone-600">{project.name}</p>}
      </div>
      <Card>
        <p className="text-sm text-stone-700">이 화면은 {phase}에서 구현됩니다. 예정된 기능:</p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-stone-600">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
        <Link to={`/projects/${projectId}/collect`} className="mt-4 inline-block text-sm text-accent hover:underline">
          ← 문자 수집으로 돌아가기
        </Link>
      </Card>
    </div>
  )
}
