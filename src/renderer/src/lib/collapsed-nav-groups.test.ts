import { describe, expect, it } from 'vitest'
import { parseCollapsedGroups, toggleGroup } from './collapsed-nav-groups'

describe('remembering the collapsed sidebar groups', () => {
  it('reads the saved groups in sidebar order', () => {
    expect(parseCollapsedGroups('["growthGroup","dictationGroup"]')).toEqual(['dictationGroup', 'growthGroup'])
  })

  it('starts with every group expanded when nothing valid was saved', () => {
    expect([parseCollapsedGroups(null), parseCollapsedGroups('not json'), parseCollapsedGroups('{"growthGroup":true}')]).toEqual([[], [], []])
  })

  it('ignores unknown groups', () => {
    expect(parseCollapsedGroups('["growthGroup","other",3]')).toEqual(['growthGroup'])
  })

  it('collapses an expanded group and expands a collapsed one', () => {
    expect([toggleGroup([], 'growthGroup'), toggleGroup(['dictationGroup', 'growthGroup'], 'dictationGroup')]).toEqual([['growthGroup'], ['growthGroup']])
  })
})
