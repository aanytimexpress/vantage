// One block of schema.org facts (lib/structured-data.ts). Nothing of it is shown on the page.
export default function StructuredData({ data }: { data: object | null }) {
  return data ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} /> : null
}
