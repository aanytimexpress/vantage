// What Batch482 (the team's 60 templates and their CSV, 30 Dec 2026) taught the Metadata tool.
import { describe, expect, it } from 'vitest'
import { designFormat } from '../lib/design-format'
import { detectCategory } from '../lib/template-csv/metadata'
import { sizeText } from '../lib/print-size'
import { cleanKeywords, findBrand, closestExamples } from '../lib/adobe-metadata'
import { TEAM_EXAMPLES } from '../lib/metadata-examples'

describe('Batch482 lessons', () => {
  it('names the new kinds from the folder name', () => {
    expect(designFormat({ folder: 'Executive Email Signature Template Set', size: '600 x 200 px' }).label).toBe('email signature')
    expect(designFormat({ folder: 'Mobile App UI Wireframe Kit Template', size: '1125 x 2436 px' }).label).toBe('mobile app ui')
    expect(designFormat({ folder: 'Stay Wild Nature Calls T-Shirt Design', size: '11 x 11 in' }).label).toBe('t-shirt design')
    expect(designFormat({ folder: 'Modern Newspaper Layout Design Template', size: 'A3' }).label).toBe('newspaper')
  })
  it('guesses kinds from the size alone', () => {
    expect(designFormat({ size: '600 x 200 px, 6 Pages' }).label).toBe('email signature')
    expect(designFormat({ size: '1125 x 2436 px, 12 Pages' }).label).toBe('mobile app ui')
  })
  it('picks the categories the team uses', () => {
    expect(detectCategory('Corporate Newsletter Layout and Editorial Design')).toBe('34')
    expect(detectCategory('Music Vibes T Shirt Design Template with Headphones')).toBe('25')
    expect(detectCategory('Wedding Planning Checklist Template')).toBe('15')
    expect(detectCategory('Email Newsletter Template')).toBe('42')
  })
  it('writes A3 like A4', () => {
    expect(sizeText(297, 420, 'mm')).toBe('A3')
    expect(sizeText(420, 297, 'mm')).toBe('A3')
    expect(sizeText(842, 1191, 'px')).toBe('842 x 1191 px')
  })
  it('never keeps keynote (a program name)', () => {
    expect(findBrand('keynote')).toBeTruthy()
    expect(cleanKeywords(['template', 'keynote', 'slide'], false)).toEqual(['template', 'slide'])
  })
  it('keeps clean examples and finds the closest ones', () => {
    expect(TEAM_EXAMPLES).toHaveLength(60)
    for (const e of TEAM_EXAMPLES) expect(e.keywords.some(k => /\s|^ai$/.test(k) || findBrand(k))).toBe(false)
    const story = closestExamples(designFormat({ folder: 'Cafe Social Media Story' }), 'Cafe Social Media Story')
    expect(story.length).toBe(2)
    expect(story.every(e => e.kind === 'social media story')).toBe(true)
  })
})
