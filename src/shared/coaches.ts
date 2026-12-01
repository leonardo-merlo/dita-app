export const MAX_COACH_NAME = 60
export const MAX_COACH_FOCUS = 120
export const MAX_COACH_METHOD = 20_000
export const MAX_COACH_MESSAGE = 4_000
export const MAX_COACHES = 30

export type CoachMessageRole = 'user' | 'coach'

export interface PersonalCoachInput {
  name: string
  focus: string
  method: string
}

export interface PersonalCoach extends PersonalCoachInput {
  id: number
  createdAt: string
  updatedAt: string
}

export interface PersonalCoachMessage {
  id: number
  coachId: number
  role: CoachMessageRole
  text: string
  createdAt: string
}

export interface PracticeSetOption {
  id: number
  name: string
}

export interface PersonalCoachView {
  coach: PersonalCoach
  messages: PersonalCoachMessage[]
  practiceSets: PracticeSetOption[]
  hasApiKey: boolean
}
