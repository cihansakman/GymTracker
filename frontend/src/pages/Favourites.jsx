import ExerciseBrowser from '../components/ExerciseBrowser'
import { PageHeader } from '../components/ui'

export default function Favourites() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Favourite exercises" back="/profile" />
      <p className="-mt-2 pb-3 text-soft">Star what you do often. Those exercises come first when you add one to a session.</p>
      <ExerciseBrowser />
    </div>
  )
}
