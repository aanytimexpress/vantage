import { describe, expect, it } from 'vitest'
import { cleanKeywords, findBrand, parseAnswer, stripBrands, tidyKeywords, uniqueKeywords } from '../lib/adobe-metadata'
import { cleanKeywords as batchKeywords } from '../lib/template-csv/metadata'

describe('no software names in titles and keywords', () => {
  const bad = ['Illustrator', 'adobe', 'photoshop', 'InDesign', 'photoshoptemplate', 'indesign-template', 'canva', 'canvatemplate', 'figma', 'powerpoint', 'microsoft', 'excel', 'psd', 'PSDT', 'ait', 'indt', 'indd', 'pptx', 'coreldraw', 'after-effects', 'google slides']
  const good = ['illustration', 'illustrative', 'illustrated', 'canvas', 'design', 'designer', 'sketch', 'vector', 'publisher', 'photo', 'photography', 'shop', 'template', 'editable', 'typography', 'presentation', 'slide', 'office', 'word', 'eps', 'print']
  it('drops every program and format name', () => { for (const w of bad) { expect(findBrand(w), w).toBeTruthy(); expect(cleanKeywords([w], false), w).toEqual([]); expect(uniqueKeywords([w]), w).toEqual([]); expect(batchKeywords([w]), w).toEqual([]) } })
  it('keeps ordinary design words', () => { for (const w of good) { expect(findBrand(w), w).toBeNull(); expect(cleanKeywords([w], false), w).toEqual([w]) } })
  it('keeps the two AI tags Adobe asks for', () => expect(tidyKeywords(['flyer', 'photoshop', 'ai', 'generative ai'])).toEqual(['flyer', 'ai', 'generative ai']))
  it('cleans titles without leaving loose words', () => {
    expect(stripBrands('Business Flyer Template for Adobe Photoshop and Illustrator')).toBe('Business Flyer Template')
    expect(stripBrands('InDesign and Illustrator Magazine Layout')).toBe('Magazine Layout')
    expect(stripBrands('Social Media Post Template (PSD)')).toBe('Social Media Post Template')
    expect(stripBrands('Modern Trends in Design Poster')).toBe('Modern Trends in Design Poster')
    expect(stripBrands('Flyer Template for Moving Service')).toBe('Flyer Template for Moving Service')
  })
  it('cleans what the AI answers', () => {
    const m = parseAnswer('{"title":"Fashion Sale Photoshop Template","keywords":["fashion","photoshop","sale","psd","indesign","template","adobe"]}', false)
    expect(m.title).toBe('Fashion Sale Template'); expect(m.keywords).toEqual(['fashion', 'sale', 'template'])
  })
})
