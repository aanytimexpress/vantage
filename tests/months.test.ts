import { expect, it } from 'vitest'
import { isFuture, thisMonth, yearFor, yearOptions } from '../lib/months'
const jan = new Date('2027-01-02T03:14:00Z')
it('has the new year in the list, whatever year it is', () => {
  expect(yearOptions(jan)).toEqual([2027, 2026, 2025, 2024])
  expect(yearOptions(new Date('2031-05-01T00:00:00Z'))[0]).toBe(2031)
  expect(thisMonth(new Date('2026-12-31T19:00:00Z'))).toEqual({ month: 0, year: 2027 }) // already January in Bangladesh
})
it('takes December picked in January as last December', () => {
  expect(yearFor(11, 2027, jan)).toBe(2026); expect(yearFor(0, 2027, jan)).toBe(2027); expect(yearFor(5, 2025, jan)).toBe(2025)
  expect(isFuture(11, 2027, jan)).toBe(true); expect(isFuture(11, 2026, jan)).toBe(false)
})
