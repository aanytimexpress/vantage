'use client'

import { useState } from 'react'
import BatchImageTool from '@/components/BatchImageTool'
import '../tools.css'

// Make images smaller: lower quality, optional max width, and an optional switch to WebP.
export default function ImageCompressor() {
  const [quality, setQuality] = useState(72)
  const [format, setFormat] = useState<'same' | 'image/webp' | 'image/jpeg'>('same')
  const [limit, setLimit] = useState(true)
  const [maxWidth, setMaxWidth] = useState(2400)
  return <BatchImageTool tool="image-compressor" icon="Minimize2" title="Image Compressor" suffix="-compressed" zipLabel="Compressed-Images"
    verb="Compress"
    job={file => {
      const type = format === 'same' ? (file.type === 'image/png' ? 'image/webp' : file.type) : format
      return { type, quality: quality / 100, ...(limit ? { maxWidth } : {}) }
    }}
    controls={<>
      <label className="tl-row"><span>Quality: {quality}%</span><input type="range" min={30} max={95} value={quality} onChange={e => setQuality(Number(e.target.value))} /></label>
      <div className="tl-row"><span>Save as</span><div className="tl-seg">
        <button className={format === 'same' ? 'on' : ''} onClick={() => setFormat('same')}>Best</button>
        <button className={format === 'image/webp' ? 'on' : ''} onClick={() => setFormat('image/webp')}>WebP</button>
        <button className={format === 'image/jpeg' ? 'on' : ''} onClick={() => setFormat('image/jpeg')}>JPG</button>
      </div>{format !== 'image/webp' && <em>{format === 'same' ? 'PNG becomes WebP.' : 'Transparent areas become white.'}</em>}</div>
      <label className="tl-check"><input type="checkbox" checked={limit} onChange={e => setLimit(e.target.checked)} /> Shrink very large images</label>
      {limit && <label className="tl-row"><span>Max width (px)</span><input type="number" min={200} max={16000} value={maxWidth} onChange={e => setMaxWidth(Number(e.target.value))} /></label>}
    </>} />
}
