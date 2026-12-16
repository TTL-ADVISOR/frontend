import { describe, expect, it } from 'vitest'
import { formatLatency } from './format'

describe('formatLatency', () => {
  it('소수 한 자리까지만 보여 준다', () => {
    expect(formatLatency(50.97460090015044)).toBe('51ms')
    expect(formatLatency(48.25)).toBe('48.3ms')
    expect(formatLatency(35)).toBe('35ms')
  })
})
