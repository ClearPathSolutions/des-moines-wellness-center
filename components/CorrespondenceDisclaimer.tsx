/**
 * Electronic communications & formal correspondence disclaimer.
 * The copy lives here for the full notice (contact page). The Terms of Service
 * carries the same text as a section (#electronic-communications-disclaimer) in
 * content/legal/terms-of-service.html; the footer links there. Keep both in sync.
 * Text is legal copy: do not reword.
 */
export const DISCLAIMER_HEADING = 'Electronic Communications & Formal Correspondence Disclaimer'

export const DISCLAIMER_PARAGRAPHS = [
  'General email addresses, website contact forms, and electronic inquiry submissions are provided as a convenience for general informational purposes. Submission of an inquiry, question, complaint, or other correspondence through these channels does not guarantee acknowledgment, a response, or resolution, nor does it independently establish an obligation for the organization to respond.',
  'Individuals wishing to submit a formal complaint, grievance, request, or other official correspondence are encouraged to submit written documentation via U.S. mail, preferably certified mail, to the physical address of the respective facility or its designated corporate office, addressed to Administration with attention to Michael Zornberg.',
  'Electronic communication channels are not intended for emergencies, urgent clinical concerns, or the transmission of confidential or sensitive patient information.',
  'Nothing in this disclaimer is intended to limit or waive any patient rights, employment rights, established grievance procedures, or obligations of the organization under applicable state or federal laws and regulations.',
]

export default function CorrespondenceDisclaimer({
  className = '',
}: {
  /** Only the full notice remains; the footer now links to the ToS section. */
  variant?: 'full'
  className?: string
}) {
  const id = 'correspondence-disclaimer-full'

  return (
    <section
      aria-labelledby={id}
      className={`rounded-2xl border border-line border-l-4 border-l-brand bg-white p-7 shadow-card sm:p-9 ${className}`}
    >
      <h2 id={id} className="text-2xl">
        {DISCLAIMER_HEADING}
      </h2>
      <div className="prose-brand mt-4 text-base">
        {DISCLAIMER_PARAGRAPHS.map((p) => (
          <p key={p.slice(0, 24)}>{p}</p>
        ))}
      </div>
    </section>
  )
}
