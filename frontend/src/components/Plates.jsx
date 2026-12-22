/** Categories drawn as weight plates on a bar, one plate per category colour. */
export default function Plates({ categories, className = 'h-7 w-9' }) {
  return (
    <span aria-hidden className={`relative flex shrink-0 items-center justify-center gap-px ${className}`}>
      <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-ink/45" />
      {categories.map((c) => (
        <span
          key={c.id}
          className="relative h-full max-w-6 min-w-0 flex-1 rounded-[4px] shadow-[inset_0_0_0_1px_rgb(45_34_48/0.22)]"
          style={{ background: c.color_hex }}
        />
      ))}
    </span>
  )
}

export const CategoryTags = ({ categories, className = '' }) => (
  <span className={`flex flex-wrap gap-x-3 gap-y-0.5 ${className}`}>
    {categories.map((c) => (
      <span key={c.id} className="flex items-center gap-1.5">
        <Plates categories={[c]} className="h-3.5 w-2.5" />
        {c.name}
      </span>
    ))}
  </span>
)
