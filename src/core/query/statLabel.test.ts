import { describe, expect, it } from 'vitest'
import { statLabelParts } from './statLabel'

describe('statLabelParts', () => {
  it('moves a Small radius preamble into the scope', () => {
    expect(
      statLabelParts('Small Passive Skills in Radius also grant 3(2-3)% increased maximum Energy Shield')
    ).toEqual({ scope: 'Small', text: '3(2-3)% increased maximum Energy Shield' })
  })

  it('moves a Notable radius preamble into the scope', () => {
    expect(
      statLabelParts('Notable Passive Skills in Radius also grant Recover 1% of maximum Mana on Kill')
    ).toEqual({ scope: 'Notable', text: 'Recover 1% of maximum Mana on Kill' })
  })

  it('drops the Unscalable Value marker', () => {
    expect(statLabelParts('Upgrades Radius to Large — Unscalable Value')).toEqual({
      scope: null,
      text: 'Upgrades Radius to Large'
    })
  })

  it('leaves a radius-effect mod alone: it names Small passives but grants nothing', () => {
    expect(
      statLabelParts('25% reduced Effect of Small Passive Skills in Radius — Unscalable Value')
    ).toEqual({ scope: null, text: '25% reduced Effect of Small Passive Skills in Radius' })
  })

  it('passes an ordinary mod through', () => {
    expect(statLabelParts('+80(70-89) to maximum Life')).toEqual({
      scope: null,
      text: '+80(70-89) to maximum Life'
    })
  })
})
