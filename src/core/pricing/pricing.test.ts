import { describe, expect, it } from 'vitest'
import { anchorDiverges, estimatePrice, formatEstimateRange, formatExalted } from './index'
import type { RateTable } from './types'

const RATES: RateTable = { exalted: 1, divine: 300, chaos: 6 }

function ex(amounts: number[]): Array<{ amount: number; currency: string }> {
  return amounts.map((amount) => ({ amount, currency: 'exalted' }))
}

describe('estimatePrice', () => {
  it('clean cluster: min to median, high confidence', () => {
    const est = estimatePrice(ex([5, 5, 6, 6, 7, 8, 9, 10]), RATES, 134)!
    expect(est.lowExalted).toBe(5)
    expect(est.highExalted).toBe(6.5)
    expect(est.confidence).toBe('high')
    expect(est.sampleSize).toBe(8)
    expect(est.total).toBe(134)
  })

  it('trims lowballs below half the median', () => {
    const est = estimatePrice(ex([1, 1, 10, 11, 12, 13, 14]), RATES, 50)!
    expect(est.excludedLowball).toBe(2)
    expect(est.cutoffExalted).toBe(5.5) // half the pre-trim median of 11
    expect(est.lowExalted).toBe(10)
    expect(est.highExalted).toBe(12)
    expect(est.confidence).toBe('high')
  })

  it('instant-buyout: keeps the cheap end instead of trimming it as bait', () => {
    // Bimodal book: 3 genuinely-cheap buyouts + 5 aspirational. The default
    // median-cutoff would discard the cheap floor; instant-buyout must not.
    const prices = ex([10, 142, 142, 7100, 12070, 14200, 17040, 39476])
    const trimmed = estimatePrice(prices, RATES, 8)!
    expect(trimmed.excludedLowball).toBe(3) // default mode drops the cheap 3
    expect(trimmed.lowExalted).toBe(7100)

    const ibo = estimatePrice(prices, RATES, 8, undefined, { instantBuyout: true })!
    expect(ibo.excludedLowball).toBe(0)
    expect(ibo.cutoffExalted).toBe(0) // nothing marked lowball
    expect(ibo.lowExalted).toBe(10) // the real buyout floor survives
    expect(ibo.sampleSize).toBe(8)
  })

  it('normalizes divine and chaos listings through the rate table', () => {
    const est = estimatePrice(
      [
        { amount: 290, currency: 'exalted' },
        { amount: 1, currency: 'divine' },
        { amount: 52, currency: 'chaos' },
        { amount: 320, currency: 'exalted' }
      ],
      RATES,
      12
    )!
    expect(est.sampleSize).toBe(4)
    expect(est.lowExalted).toBe(290)
    expect(est.highExalted).toBe(306) // median of 290, 300, 312, 320
  })

  it('excludes unknown currencies from the estimate but counts them', () => {
    const est = estimatePrice(
      [...ex([10, 11, 12]), { amount: 3, currency: 'annul' }],
      RATES,
      20
    )!
    expect(est.excludedCurrency).toBe(1)
    expect(est.sampleSize).toBe(3)
  })

  it('quantized cheap book: 1-2 ex spread is agreement, not scatter', () => {
    // Live Greater Iron Rune book 2026-06-11: whole-exalted price steps make
    // the relative spread huge while the market is in perfect agreement.
    const book = [
      ...Array(24).fill(1),
      ...Array(28).fill(2),
      ...Array(36).fill(3),
      ...Array(11).fill(4),
      5
    ] as number[]
    const est = estimatePrice(ex(book), RATES, 100)!
    expect(est.lowExalted).toBe(1)
    expect(est.highExalted).toBe(2)
    expect(est.confidence).toBe('high')
  })

  it('single listing: estimate exists but confidence is low', () => {
    const est = estimatePrice(ex([25]), RATES, 1)!
    expect(est.lowExalted).toBe(25)
    expect(est.highExalted).toBe(25)
    expect(est.confidence).toBe('low')
  })

  it('wide spread caps confidence at medium, huge spread at low', () => {
    expect(estimatePrice(ex([10, 14, 18]), RATES, 30)!.confidence).toBe('medium')
    expect(estimatePrice(ex([10, 100, 400]), RATES, 30)!.confidence).toBe('low')
  })

  it('null when nothing is priceable', () => {
    expect(estimatePrice([], RATES, 0)).toBeNull()
    expect(estimatePrice([{ amount: 5, currency: 'annul' }], RATES, 3)).toBeNull()
    expect(estimatePrice(ex([0]), RATES, 1)).toBeNull()
  })

  it('survives a missing divine rate', () => {
    const est = estimatePrice(ex([5, 6, 7]), { exalted: 1 }, 9)!
    expect(est.divineRate).toBeNull()
    expect(est.highExalted).toBe(6)
  })
})

describe('estimatePrice with anchor', () => {
  it('reads the book through the anchor window, skipping the bait floor', () => {
    // Live Sovereign Alloy book 2026-06-11: bait floor 1-10 ex, real cluster
    // 20-35 ex, scout aggregate 37 ex. Half-median trimming alone anchors to
    // the bait; the window finds the cluster.
    const book = [
      1, 1, 1, 1, 2, 2, 4, 5, 5, 5, 5, 5, 6, 7, 8, 9, 10, 10, 10, 10, 10, 10, 14, 15, 15, 15, 16,
      19, 20, 20, 20, 20, 20, 20, 23, 24, 25, 25, 25, 26, 27, 29, 30, 30, 30, 31, 33, 35
    ]
    const est = estimatePrice(ex(book), RATES, 100, 37)!
    expect(est.lowExalted).toBe(15) // window floor = 0.4 x 37
    expect(est.highExalted).toBeGreaterThanOrEqual(20)
    expect(est.highExalted).toBeLessThanOrEqual(30)
    expect(anchorDiverges(est)).toBe(false)
    expect(est.confidence).not.toBe('low')
  })

  it('empty window: book estimate stands but confidence drops to low', () => {
    // Idol of Alira: every ask 10-20 ex, aggregate 2.6 ex — nothing credible.
    const est = estimatePrice(ex([10, 10, 10, 12, 15, 20]), RATES, 86, 2.6)!
    expect(est.anchorExalted).toBe(2.6)
    expect(est.lowExalted).toBe(10)
    expect(est.confidence).toBe('low')
    expect(anchorDiverges(est)).toBe(true)
  })

  it('agreeing anchor attaches without touching confidence', () => {
    const est = estimatePrice(ex([5, 5, 6, 6, 7, 8, 9, 10]), RATES, 100, 7)!
    expect(est.anchorExalted).toBe(7)
    expect(est.confidence).toBe('high')
    expect(anchorDiverges(est)).toBe(false)
  })
})

describe('formatting', () => {
  it('formats exalted with sane rounding', () => {
    expect(formatExalted(5, 300)).toBe('5 ex')
    expect(formatExalted(3.46, 300)).toBe('3.5 ex')
    expect(formatExalted(147.4, 300)).toBe('147 ex')
  })

  it('switches to divine at one divine', () => {
    expect(formatExalted(300, 300)).toBe('1 div')
    expect(formatExalted(450, 300)).toBe('1.5 div')
    expect(formatExalted(450, null)).toBe('450 ex')
  })

  it('reads in chaos from one chaos up to one divine (1.0: 1 chaos ≈ 7 ex)', () => {
    expect(formatExalted(3.5, 175, 7)).toBe('3.5 ex')
    expect(formatExalted(7, 175, 7)).toBe('1 chaos')
    expect(formatExalted(98, 175, 7)).toBe('14 chaos')
    expect(formatExalted(350, 175, 7)).toBe('2 div')
    // No divine rate: chaos all the way up.
    expect(formatExalted(350, null, 7)).toBe('50 chaos')
  })

  it('formats ranges in chaos below a divine', () => {
    const est = {
      confidence: 'high' as const,
      sampleSize: 8,
      total: 100,
      excludedCurrency: 0,
      excludedLowball: 0,
      cutoffExalted: 0,
      divineRate: 175,
      chaosRate: 7
    }
    expect(formatEstimateRange({ ...est, lowExalted: 35, highExalted: 56 })).toBe('5–8 chaos')
    // A low end under one chaos still reads in the high end's unit.
    expect(formatEstimateRange({ ...est, lowExalted: 3.5, highExalted: 14 })).toBe('0.5–2 chaos')
    expect(formatEstimateRange({ ...est, lowExalted: 140, highExalted: 210 })).toBe('0.8–1.2 div')
  })

  it('formats ranges in one unit, collapsing equal ends', () => {
    const base = {
      confidence: 'high' as const,
      sampleSize: 8,
      total: 100,
      excludedCurrency: 0,
      excludedLowball: 0,
      cutoffExalted: 0,
      chaosRate: null
    }
    expect(
      formatEstimateRange({ ...base, lowExalted: 5, highExalted: 8, divineRate: 300 })
    ).toBe('5–8 ex')
    expect(
      formatEstimateRange({ ...base, lowExalted: 280, highExalted: 390, divineRate: 300 })
    ).toBe('0.9–1.3 div')
    expect(
      formatEstimateRange({ ...base, lowExalted: 25, highExalted: 25.4, divineRate: 300 })
    ).toBe('25 ex')
  })
})
