import ToolVideoIntro from './ToolVideoIntro'

// Bangla walkthrough video for a tool: public/videos/tools/<id>.mp4 with a <id>.jpg poster.
// Nothing downloads until someone presses play.
export const TOOL_VIDEOS = new Set(['image-resizer', 'image-compressor', 'image-format-converter', 'black-and-white-converter', 'color-tools', 'typography-tools', 'zip-extractor', 'adobe-stock-metadata-generator', 'batch'])

export default function ToolVideo({ id }: { id: string }) {
  if (!TOOL_VIDEOS.has(id)) return null
  return <figure className="tool-video" lang="bn">
    <ToolVideoIntro id={id} />
    <h2 id={`video-${id}`}>ভিডিওতে দেখুন: কিভাবে কাজ করে</h2>
    <video controls preload="none" playsInline poster={`/videos/tools/${id}.jpg`} aria-labelledby={`video-${id}`} width={1280} height={720}>
      <source src={`/videos/tools/${id}.mp4`} type="video/mp4" />
    </video>
    <figcaption>ধাপে ধাপে বাংলায় দেখানো হয়েছে, এই পেজের আসল টুল দিয়েই।</figcaption>
  </figure>
}
