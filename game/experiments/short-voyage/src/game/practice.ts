import { sawModeNames } from './sawExperiment'

export const practiceNames = {
  'last-field': '原场重练',
  'saw-immediate': sawModeNames.immediate,
  'saw-release': sawModeNames.release,
  'focus-exposure': '同焦曝光',
}
export type PracticeKind = keyof typeof practiceNames
