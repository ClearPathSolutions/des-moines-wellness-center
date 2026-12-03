/**
 * Electronic communications & formal correspondence disclaimer.
 * The copy lives here once; render it compact (footer small print) or full
 * (contact page notice). Text is legal copy: do not reword.
 */
export const DISCLAIMER_HEADING = 'Electronic Communications & Formal Correspondence Disclaimer'

export const DISCLAIMER_PARAGRAPHS = [
  'General email addresses, website contact forms, and electronic inquiry submissions are provided as a convenience for general informational purposes. Submission of an inquiry, question, complaint, or other correspondence through these channels does not guarantee acknowledgment, a response, or resolution, nor does it independently establish an obligation for the organization to respond.',
  'Individuals wishing to submit a formal complaint, grievance, request, or other official correspondence are encouraged to submit written documentation via U.S. mail, preferably certified mail, to the physical address of the respective facility or its designated corporate office, addressed to Administration with attention to Michael Zornberg.',
  'Electronic communication channels are not intended for emergencies, urgent clinical concerns, or the transmission of confidential or sensitive patient information.',
  'Nothing in this disclaimer is intended to limit or waive any patient rights, employment rights, established grievance procedures, or obligations of the organization under applicable state or federal laws and regulations.',
]

export default function CorrespondenceDisclaimer({
  variant = 'full',
  headingLevel = 2,
  className = '',
}: {
  variant?: 'compact' | 'full'
  headingLevel?: 2 | 3
  className?: string
}) {
  const id = `correspondence-disclaimer-${variant}`
  const Heading = headingLevel === 3 ? 'h3' : 'h2'

  if (variant === 'compact') {
    return (
      <aside aria-labelledby={id} className={`text-xs leading-relaxed text-cream/70 ${className}`}>
        <Heading id={id} className="font-heading text-sm font-semibold text-cream">
          {DISCLAIMER_HEADING}
        </Heading>
        <div className="mt-3 space-y-2">
          {DISCLAIMER_PARAGRAPHS.map((p) => (
            <p key={p.slice(0, 24)}>{p}</p>
          ))}
        </div>
      </aside>
    )
  }

  return (
    <section
      aria-labelledby={id}
      className={`rounded-2xl border border-line border-l-4 border-l-brand bg-white p-7 shadow-card sm:p-9 ${className}`}
    >
      <Heading id={id} className="text-2xl">
        {DISCLAIMER_HEADING}
      </Heading>
      <div className="prose-brand mt-4 text-base">
        {DISCLAIMER_PARAGRAPHS.map((p) => (
          <p key={p.slice(0, 24)}>{p}</p>
        ))}
      </div>
    </section>
  )
}
