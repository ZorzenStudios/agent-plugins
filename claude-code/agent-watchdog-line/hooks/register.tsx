// Agent Watchdog line: Watchdog's Prompt line beside Claude Code's prompt. Read-only and fail-silent.
//
// Agent Watchdog for VS Code writes the finished line to ~/.agent-watchdog/promptline (0600): expiry in
// epoch seconds, the agents whose status line is on, then one ANSI-painted line ("▲ watchdog Codex
// needs you in shop-web · 4 min"). This mod reads that file every few seconds and shows the line:
// - terminal and Desktop: a row in the band above the prompt (AbovePrompt);
// - VS Code panel: the mod's status line, which the panel stacks directly above the prompt box
//   (AbovePrompt isn't drawn there).
// Missing, unreadable, expired or odd file: nothing shows. No network, no writes, no process.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { WatchdogLine } from '../types'

const STATE = '.agent-watchdog/promptline'
const EVERY_MS = 5_000
/** The extension writes now + 180 s. An expiry further out than this isn't its file. */
const MAX_AHEAD_S = 600
/** The panel cuts a status line at 200 characters. */
const MAX_CHARS = 200

const KINDS: Record<string, WatchdogLine['kind']> = { '▲': 'needs', '◆': 'found', '◎': 'watch', '✓': 'clear' }

// The same dog as the extension's media/watchdog-tab.svg.
const DOG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><rect width="16" height="16" rx="4" fill="#b5e061"/><g transform="translate(2 2) scale(.5)"><defs><clipPath id="c"><rect width="24" height="18"/></clipPath></defs><g clip-path="url(#c)" fill="none" stroke="#14200a" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.2 18L4.6 3.6L10 8.4H14L19.4 3.6L17.8 18"/><circle cx="9.2" cy="12.4" r="1.6" fill="#14200a" stroke="none"/><circle cx="14.8" cy="12.4" r="1.6" fill="#14200a" stroke="none"/></g><path d="M2.5 18H21.5" stroke="#14200a" stroke-width="2.8" stroke-linecap="round"/></g></svg>'

/** Turns the state file's text into the line to show, or null. The file is a trust boundary. */
export function parse(text: string, nowMs: number): WatchdogLine | null {
  const [exp, , raw] = text.split(/\r?\n/)
  if (!exp || !/^\d{1,12}$/.test(exp)) return null
  const left = Number(exp) - nowMs / 1000
  if (left < 0 || left > MAX_AHEAD_S) return null
  const clean = (raw ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '') // CSI: colours, cursor moves
    // eslint-disable-next-line no-control-regex
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)?/g, '') // OSC: links, window titles
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]/g, '') // C0, DEL, C1, bidi
    .replace(/\s+/g, ' ')
    .trim()
  const shape = clean.charAt(0)
  const kind = KINDS[shape]
  const rest = clean.slice(1).trim().replace(/^watchdog\s+/i, '').slice(0, MAX_CHARS)
  return kind && rest ? { kind, shape, text: rest } : null
}

const line = atom({ plugin: 'agent-watchdog-line', key: 'line' } as const, null)

let shown = '' // what is on screen, so an unchanged file redraws nothing

async function refresh($: EngineInterface): Promise<void> {
  let next: WatchdogLine | null = null
  try {
    const home = await $.env.get('HOME')
    if (home) next = parse(await $.fs.read(`${home}/${STATE}`), await $.clock.now())
  } catch {
    next = null // no file, no access, too big: fold away
  }
  const inPanel = (await $.session.surfaces()).includes('vscode')
  const key = `${inPanel}|${next ? `${next.shape} ${next.text}` : ''}`
  if (key === shown) return
  shown = key
  await update($, line, () => next)
  // Only in the VS Code panel: in a terminal the status line sits under the prompt and would repeat the band.
  if (inPanel) $.ui.status(next ? `${next.shape} watchdog ${next.text}` : undefined)
}

export const register: Register = on => {
  on('session.start', ($, e, next) => {
    void refresh($).catch(() => undefined)
    $.clock.every(EVERY_MS, () => void refresh($).catch(() => undefined))
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const l = e.props.hasSurvey ? null : await read($, line)
    if (!l) return next(e)
    const tone = l.kind === 'needs' || l.kind === 'found' ? 'warning' : 'success'
    // Before Claude Code 2.1.323 every mod's band row was one tree: keep the rest by drawing next(e) too.
    const rest = await next(e)
    if (e.surface === 'desktop') {
      const { Box, Svg, Text } = $.ui.resolve(e)
      return (
        <Box flexDirection="column">
          <Box flexDirection="row" gap={1} alignItems="center">
            <Svg source={DOG} alt="Agent Watchdog" width={16} height={16} />
            <Text color={tone}>{l.shape}</Text>
            <Text color={l.kind === 'needs' ? tone : undefined} wrap="truncate-end">
              {l.text}
            </Text>
          </Box>
          {rest}
        </Box>
      )
    }
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Text color={tone}>{l.shape}</Text>
          <Text bold>watchdog</Text>
          <Text color={l.kind === 'needs' ? tone : undefined} wrap="truncate-end">
            {l.text}
          </Text>
        </Box>
        {rest}
      </Box>
    )
  })
}
