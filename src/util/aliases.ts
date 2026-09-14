import { logAlias } from './logError.js'
import type { Noun } from './types'

type CommandAlias = {
  noun: Noun
  verb: string
  prependArgs?: string[]
  /** When true, treat the 2nd+ positional as a `--log` value (for done/finish-style verbs). */
  joinTrailingAsLog?: boolean
}

/** Map (noun, aliasVerb) → real command. Prepended args are injected before the user's args. */
export const commandAliases: Partial<Record<Noun, Record<string, CommandAlias>>> = {
  task: {
    complete: { noun: 'task', verb: 'update', prependArgs: ['--status', 'done'], joinTrailingAsLog: true },
    done: { noun: 'task', verb: 'update', prependArgs: ['--status', 'done'], joinTrailingAsLog: true },
    stop: { noun: 'task', verb: 'update', prependArgs: ['--status', 'done'], joinTrailingAsLog: true },
    finish: { noun: 'task', verb: 'update', prependArgs: ['--status', 'done'], joinTrailingAsLog: true },
    log: { noun: 'log', verb: 'append' },
    show: { noun: 'task', verb: 'ingest' },
    status: { noun: 'task', verb: 'current' },
  },
  project: {
    stop: { noun: 'project', verb: 'update', prependArgs: ['--status', 'done'] },
    done: { noun: 'project', verb: 'update', prependArgs: ['--status', 'done'] },
  },
}

/** Map (noun, verb, wrongFlag) → real flag name */
export const argAliases: Partial<Record<Noun, Record<string, Record<string, string>>>> = {
  task: {
    update: {
      summary: 'log',
      message: 'log',
      note: 'log',
    },
  },
}

/** Resolve a command alias. Returns the real (noun, verb, args) triplet. */
export function resolveCommand(noun: string, verb: string, args: string[]): { noun: string; verb: string; args: string[] } {
  const alias = (commandAliases as Record<string, Record<string, CommandAlias> | undefined>)[noun]?.[verb]
  if (alias) {
    const original = `${noun} ${verb} ${args.join(' ')}`.trim()
    logAlias([noun, verb, ...args], original)

    // Special handling for 'status' alias: GET (no args) vs SET (with args)
    if (verb === 'status' && noun === 'task') {
      if (args.length === 0) {
        // GET: task status → task current
        return { noun: 'task', verb: 'current', args: [] }
      } else {
        // SET: task status <value> → task update --status <value>
        const transformedArgs = joinTrailingPositionalsAsLog(args)
        return { noun: 'task', verb: 'update', args: ['--status', ...transformedArgs] }
      }
    }

    // Special handling for 'log' alias: task log <slug> <message> → log append --task <slug> <message>
    if (verb === 'log' && noun === 'task') {
      /* Separate positionals from flags. Flags were previously misinterpreted as task
         slugs, causing confusing "Option 'task' needs value: task" errors. Also convert
         --msg/--note/--message flags to positional text (agents try these instead of
         passing text positionally; log append has no such flags). */
      const textFlagNames = new Set(['msg', 'note', 'message'])
      const positionals: string[] = []
      const flags: string[] = []
      let hasExtractedText = false
      for (let i = 0; i < args.length; i++) {
        if (args[i].startsWith('--')) {
          const flagName = args[i].slice(2)
          if (textFlagNames.has(flagName) && i + 1 < args.length) {
            // Convert --msg/--note/--message value to positional text
            positionals.push(args[i + 1])
            hasExtractedText = true
            i++ // skip the value
          } else {
            flags.push(args[i])
            // Keep flag value with the flag if next arg isn't a flag
            if (i + 1 < args.length && !args[i + 1].startsWith('--')) {
              flags.push(args[i + 1])
              i++
            }
          }
        } else {
          positionals.push(args[i])
        }
      }

      if (positionals.length >= 2) {
        // Two or more positionals: first is task slug, rest is message
        const taskSlug = positionals[0]
        const message = positionals.slice(1).join(' ')
        return { noun: 'log', verb: 'append', args: ['--task', taskSlug, message, ...flags] }
      } else if (positionals.length === 1) {
        const onlyArg = positionals[0]
        // Extracted text from --msg/--note/--message is always a message, not a slug
        if (hasExtractedText || onlyArg.includes(' ')) {
          return { noun: 'log', verb: 'append', args: [onlyArg, ...flags] }
        } else {
          // Single token: treat as task slug, no message (will prompt or use default)
          return { noun: 'log', verb: 'append', args: ['--task', onlyArg, ...flags] }
        }
      }
      // No positionals: pass through flags (e.g. --help) or empty
      return { noun: 'log', verb: 'append', args: flags }
    }

    const transformedArgs = alias.joinTrailingAsLog ? joinTrailingPositionalsAsLog(args) : args
    return { noun: alias.noun, verb: alias.verb, args: [...(alias.prependArgs || []), ...transformedArgs] }
  }
  return { noun, verb, args }
}

/**
 * When a `done`/`finish`-style alias has 2+ positional args, treat the 2nd+ as a `--log` value.
 * Example: `done my-task "all done"` → update --status done my-task --log "all done"
 * Single positional (just a task slug) passes through unchanged.
 * If --log is already explicitly provided, leave positionals as-is (only one log wins).
 */
function joinTrailingPositionalsAsLog(args: string[]): string[] {
  const hasExplicitLog = args.some(a => a === '--log')
  if (hasExplicitLog) return args

  // Split into positional (no leading --) and flag (leading --) tokens, preserving flag-value pairs.
  const positionals: string[] = []
  const others: string[] = []
  let i = 0
  while (i < args.length) {
    const a = args[i]
    if (a.startsWith('--')) {
      // Flag + its value (if next isn't a flag and isn't the last), keep together.
      others.push(a)
      if (i + 1 < args.length && !args[i + 1].startsWith('--')) {
        others.push(args[i + 1])
        i += 2
        continue
      }
      i++
      continue
    }
    positionals.push(a)
    i++
  }

  if (positionals.length < 2) {
    // Single positional: if it contains spaces, it's a log message, not a task slug.
    // Agents in a task PWD run `aip task done "long message"` expecting PWD to supply the task.
    // Task slugs are single tokens (no spaces). A multi-word positional is a log message.
    if (positionals.length === 1 && positionals[0].includes(' ')) {
      const message = positionals[0]
      return ['--log', message, ...others]
    }
    return args
  }

  const task = positionals[0]
  const message = positionals.slice(1).join(' ')
  return [task, '--log', message, ...others]
}

/** Rewrite mistyped --flag names to their canonical equivalents. */
export function resolveArgAliases(noun: string, verb: string, args: string[]): string[] {
  const mappings = (argAliases as Record<string, Record<string, Record<string, string> | undefined> | undefined>)[noun]?.[verb]
  if (!mappings) return args
  return args.map((arg) => {
    if (arg.startsWith('--')) {
      const key = arg.slice(2)
      if (key in mappings) {
        return `--${mappings[key]}`
      }
    }
    return arg
  })
}

/** Convert `key=value` tokens into `--key value` so agents using positional syntax still work. */
export function resolveKeyValueArgs(args: string[]): string[] {
  const result: string[] = []
  for (const arg of args) {
    const eqIdx = arg.indexOf('=')
    if (eqIdx > 0 && !arg.startsWith('-')) {
      const key = arg.slice(0, eqIdx)
      // Only split if the key looks like a valid option name (alphanumeric, hyphens, underscores)
      // This prevents splitting on things like ">=2" which would become "--> 2"
      if (/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(key)) {
        result.push(`--${key}`, arg.slice(eqIdx + 1))
      } else {
        result.push(arg)
      }
    } else {
      result.push(arg)
    }
  }
  return result
}

/** Strip -- prefix when users mistakenly use positional arg names as flags and reorder args correctly.
 *  Example: `aip task create unbroker-scan --project privacy` → `aip task create privacy unbroker-scan`
 *  This requires knowing which args are positional (passed from command schema). */
export function resolvePositionalFlagMisuse(args: string[], positionalArgNames: Set<string>): string[] {
  const positionalArgList = Array.from(positionalArgNames)
  const slots: Array<string | undefined> = new Array(positionalArgList.length).fill(undefined)
  const otherArgs: string[] = []

  // Extract positional values from --flag misuse
  let i = 0
  while (i < args.length) {
    if (args[i].startsWith('--')) {
      const key = args[i].slice(2)
      if (positionalArgNames.has(key) && i + 1 < args.length && !args[i + 1].startsWith('--')) {
        const index = positionalArgList.indexOf(key)
        if (index !== -1) {
          slots[index] = args[i + 1]
        }
        i += 2
        continue
      }
    }
    otherArgs.push(args[i])
    i++
  }

  // Fill empty slots with other args in order
  let otherIndex = 0
  for (let i = 0; i < slots.length; i++) {
    if (slots[i] === undefined && otherIndex < otherArgs.length) {
      slots[i] = otherArgs[otherIndex++]
    }
  }

  // Return filled slots + any remaining other args
  const result = slots.filter((v): v is string => v !== undefined)
  if (otherIndex < otherArgs.length) {
    result.push(...otherArgs.slice(otherIndex))
  }

  return result
}

/** Nouns that agents commonly try via `aip help <noun>` (e.g. `help task` → `task --help`).
 *  Excludes `skill` because `aip help skill` is a valid help subcommand (shows the skill overview). */
const knownNouns = ['agent', 'help', 'hook', 'log', 'project', 'task', 'util'] as const

/** Transform raw CLI args through all alias layers: command aliases → key=value → arg aliases.
 *  Accepts the full `[noun, verb, ...rest]` array and returns the rewritten version. */
export function transformArgs(args: string[]): string[] {
  const [noun = '', verb = '', ...rest] = args

  // Handle bare verb aliases: `aip list` → `aip task list`
  if (noun === 'list' && (!verb || verb.startsWith('-'))) {
    logAlias([noun], 'task list')
    const extraArgs = verb ? [verb, ...rest] : rest
    return ['task', 'list', ...extraArgs]
  }

  // `aip help <noun>` → `aip <noun> --help` — agents naturally try `help task` etc. (recurring).
  if (noun === 'help' && verb && (knownNouns as readonly string[]).includes(verb)) {
    logAlias([noun, verb, ...rest], `${verb} --help ${rest.join(' ')}`.trim())
    return [verb, '--help', ...rest]
  }

  const cmdResult = resolveCommand(noun, verb, rest)
  const kvResult = resolveKeyValueArgs(cmdResult.args)
  const finalArgs = resolveArgAliases(cmdResult.noun, cmdResult.verb, kvResult)
  return [cmdResult.noun, cmdResult.verb, ...finalArgs]
}
