import { beforeEach, describe, expect, it } from 'vitest'
import { MAX_COACHES } from '@shared/coaches'
import { openDatabase } from '../storage/database'
import { MissingApiKeyError } from '../transcription/transcriber'
import type { PersonalCoachModel } from './groq-personal-coach'
import type { ChatTurn, PracticeContext } from './personal-coach-prompt'
import {
  CHAT_NO_API_KEY_MESSAGE,
  COACH_NOT_FOUND_MESSAGE,
  PersonalCoachService,
  SET_NOT_FOUND_MESSAGE,
  TOO_MANY_COACHES_MESSAGE
} from './personal-coach-service'
import { PersonalCoachStore } from './personal-coach-store'

const CONTEXT: PracticeContext = { setName: 'Interview', questions: ['Tell me about yourself'], answers: [] }

interface Call {
  system: string
  turns: ChatTurn[]
}

let store: PersonalCoachStore
let calls: Call[]
let failWith: Error | null

function createService(): PersonalCoachService {
  const model: PersonalCoachModel = {
    reply: async (system, turns) => {
      calls.push({ system, turns })
      if (failWith) throw failWith
      return 'Pause first.'
    },
    commentOnAnswer: async (coach) => `Comment by ${coach.name}`
  }
  return new PersonalCoachService({
    store,
    model,
    hasApiKey: () => true,
    listPracticeSets: () => [{ id: 7, name: 'Interview' }],
    readPracticeContext: (setId) => (setId === 7 ? CONTEXT : null),
    now: () => new Date('2026-11-18T12:00:00.000Z')
  })
}

function newCoach(service: PersonalCoachService): number {
  return service.create({ name: 'Story coach', focus: '', method: 'You are a storytelling coach.' }).id
}

beforeEach(() => {
  store = new PersonalCoachStore(openDatabase(':memory:'))
  calls = []
  failWith = null
})

describe('managing coaches', () => {
  it('creates a validated coach', () => {
    const service = createService()
    expect(service.create({ name: ' Story coach ', focus: '', method: 'Method' })).toMatchObject({ name: 'Story coach', method: 'Method' })
  })

  it('updates a coach', () => {
    const service = createService()
    const id = newCoach(service)
    expect(service.update(id, { name: 'Interview coach', focus: 'Tech', method: 'Other' }).name).toBe('Interview coach')
  })

  it('throws when updating an unknown coach', () => {
    expect(() => createService().update(999, { name: 'X', focus: '', method: 'Y' })).toThrow(COACH_NOT_FOUND_MESSAGE)
  })

  it('refuses more than the coach limit', () => {
    const service = createService()
    for (let index = 0; index < MAX_COACHES; index++) newCoach(service)
    expect(() => newCoach(service)).toThrow(TOO_MANY_COACHES_MESSAGE)
  })

  it('shows a coach with its messages and the practice sets', async () => {
    const service = createService()
    const id = newCoach(service)
    await service.send(id, 'Oi', null)
    expect(service.view(id)).toMatchObject({ messages: [{ role: 'user' }, { role: 'coach' }], practiceSets: [{ id: 7 }], hasApiKey: true })
  })
})

describe('sending a message', () => {
  it('saves the message and the reply', async () => {
    const service = createService()
    const id = newCoach(service)
    const saved = await service.send(id, '  Como começo?  ', null)
    expect(saved.map((message) => [message.role, message.text])).toEqual([
      ['user', 'Como começo?'],
      ['coach', 'Pause first.']
    ])
  })

  it('sends the history before the new message', async () => {
    const service = createService()
    const id = newCoach(service)
    await service.send(id, 'Primeira', null)
    await service.send(id, 'Segunda', null)
    expect(calls[1]?.turns.map((turn) => turn.content)).toEqual(['Primeira', 'Pause first.', 'Segunda'])
  })

  it('includes the chosen practice set in the system prompt', async () => {
    const service = createService()
    await service.send(newCoach(service), 'Oi', 7)
    expect(calls[0]?.system).toContain('Set: Interview')
  })

  it('leaves the practice set out when none is chosen', async () => {
    const service = createService()
    await service.send(newCoach(service), 'Oi', null)
    expect(calls[0]?.system).not.toContain('<practice>')
  })

  it('throws for an unknown practice set without calling the model', async () => {
    const service = createService()
    await expect(service.send(newCoach(service), 'Oi', 99)).rejects.toThrow(SET_NOT_FOUND_MESSAGE)
    expect(calls).toHaveLength(0)
  })

  it('saves nothing when the model fails', async () => {
    const service = createService()
    const id = newCoach(service)
    failWith = new Error('network down')
    await expect(service.send(id, 'Oi', null)).rejects.toThrow('network down')
    expect(store.listMessages(id)).toEqual([])
  })

  it('asks for the API key when it is missing', async () => {
    const service = createService()
    failWith = new MissingApiKeyError()
    await expect(service.send(newCoach(service), 'Oi', null)).rejects.toThrow(CHAT_NO_API_KEY_MESSAGE)
  })

  it('throws for an empty message', async () => {
    const service = createService()
    await expect(service.send(newCoach(service), '  ', null)).rejects.toThrow('The message must have')
  })
})

describe('commenting on a practice answer', () => {
  it('uses the chosen coach', async () => {
    const service = createService()
    const comment = await service.commentOnAnswer(newCoach(service), { question: 'Q', answer: 'A', score: 50, summary: null, language: 'pt' })
    expect(comment).toBe('Comment by Story coach')
  })

  it('throws for an unknown coach', async () => {
    await expect(createService().commentOnAnswer(999, { question: 'Q', answer: 'A', score: null, summary: null, language: 'pt' })).rejects.toThrow(
      COACH_NOT_FOUND_MESSAGE
    )
  })
})
