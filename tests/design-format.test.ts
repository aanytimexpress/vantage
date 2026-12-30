import { describe, expect, it } from 'vitest'
import { buildPrompt, parseAnswer } from '../lib/adobe-metadata'
import { designFormat } from '../lib/design-format'

const answer = JSON.stringify({ template_type: 'presentation slide template', title: 'Fashion Presentation Slide Template', keywords: ['template', 'presentation', 'slide', 'fashion', 'style', 'portfolio', 'deck', 'pitch', 'magazine', 'profile', 'story', 'beauty', 'presentation slide'] })
const run = (o: Parameters<typeof designFormat>[0], text = answer) => parseAnswer(text, true, true, designFormat(o))
const kind = (folder: string, size = '', file = '') => { const f = designFormat({ folder, size, file }); return f.sure ? f.label : '' }

describe('What kind of design it is', () => {
  it('the reported story set is not a presentation', () => {
    for (const o of [{ folder: 'Socilam media story', size: '1200 x 1800 px, 6 Pages' }, { folder: 'Socilam media story', file: 'Fashion Presentation Slide Template.indt', size: '1200 x 1800 px, 6 Pages' }]) {
      const m = run(o)
      expect(m.title).toBe('Fashion Social Media Story Template')
      expect(m.templateType).toBe('social media story template')
      expect(m.keywords!.slice(0, 4)).toEqual(['social', 'media', 'story', 'template'])
      for (const w of ['presentation', 'slide', 'deck', 'pitch', 'magazine', 'profile', 'portfolio']) expect(m.keywords).not.toContain(w)
    }
  })
  it('works from the size alone when the folder has no useful name', () => {
    expect(run({ folder: '4444', file: 'Fashion Presentation Slide Template.indt', size: '1200 x 1800 px, 6 Pages' }).title).toBe('Fashion Social Media Story Template')
    expect(run({ folder: '1', size: '1080 x 1920 px, 3 Pages' }).title).toBe('Fashion Social Media Story Template')
    expect(run({ folder: '1', size: '1920 x 1080 px, 12 Pages' }).title).toBe('Fashion Presentation Slide Template')
    expect(run({}).title).toBe('Fashion Presentation Slide Template')
  })
  it('reads folder names, with typing mistakes', () => {
    expect(kind('Business Flayer 02')).toBe('flyer')
    expect(kind('Travel Broucher', 'A4, 8 Pages')).toBe('brochure')
    expect(kind('Company Presentaion', '1920 x 1080 px, 20 Pages')).toBe('presentation')
    expect(kind('Insta Post/Food', '1080 x 1080 px, 4 Pages')).toBe('social media post')
    expect(kind('Magazine Launch Flyer', 'A4, 1 Page')).toBe('flyer')
    for (const w of ['Personal Trainer', 'Innovation Hub', 'Certified Doctor', 'Special Offer', 'Brush Bruce Brother', 'Post Office', 'Production House', 'Imitation Jewelry']) expect(kind(w, 'A4, 1 Page')).toBe('')
    expect(kind('Fashion Store', '1080 x 1080 px')).toBe('')
    expect(kind('My Story', 'A4, 8 Pages')).toBe('')
    expect(kind('T7', 'A4, 24 Pages', 'Fashion Magazine Template.indt')).toBe('magazine')
  })
  it('keeps the subject word of the folder and good titles', () => {
    const t = (title: string, folder: string, size = 'A4, 1 Page') => run({ folder, size }, JSON.stringify({ title, keywords: ['magazine', 'flyer'] }))
    expect(t('Magazine Launch Flyer Template', 'Magazine Launch Flyer').title).toBe('Magazine Launch Flyer Template')
    expect(t('Magazine Launch Flyer Template', 'Magazine Launch Flyer').keywords).toContain('magazine')
    expect(t('Moving Service Business Flyer Template', 'Flyer').title).toBe('Moving Service Business Flyer Template')
    expect(t('Fashion Sale Social Media Stories', 'story', '1080 x 1920 px').title).toBe('Fashion Sale Social Media Stories')
    expect(t('Corporate Brochure and Presentation Design', 'Flyer').title).toBe('Corporate Design Flyer Template')
  })
  it('tells the AI the facts', () => {
    const p = buildPrompt('all', { format: designFormat({ folder: 'story', size: '1200 x 1800 px, 6 Pages' }) })
    expect(p).toContain('1200 x 1800 px, 6 Pages (portrait'); expect(p).toContain('"social media story"')
  })
})
