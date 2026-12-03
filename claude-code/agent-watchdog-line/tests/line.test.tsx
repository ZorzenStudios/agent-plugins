import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { RenderSurface } from 'claude-code'

const NOW = 1_795_000_000_000 // ms
const FRESH = String(NOW / 1000 + 120) // as the extension writes it: now + 180 s, read a minute later
const STALE = String(NOW / 1000 - 1)
const NEEDS = '\x1b[33m▲\x1b[0m \x1b[32mwatchdog\x1b[0m \x1b[33mCodex needs you in shop-web · 4 min\x1b[0m \x1b[90m│\x1b[0m 2 flags'

const band = (surface: 'terminal' | 'desktop') =>
  ({
    plugin: 'agent-watchdog-line',
    component: 'AbovePrompt',
    surface,
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 80, scroll: { offset: 0, bodyRows: 10 }, view: {} },
  }) as const

/** Starts a session whose ~/.agent-watchdog/promptline holds `file` (undefined: no file). */
async function start($: Parameters<TestBody>[0], on: Parameters<TestBody>[1], file: string | undefined, surface: RenderSurface) {
  const clock = mock.clock(on, { now: NOW })
  mock.env(on, { HOME: '/home/t' })
  const reads: string[] = []
  const status: (string | undefined)[] = []
  on('fs.read', (_, e) => {
    reads.push(e.path)
    if (file === undefined) throw new Error('ENOENT: no such file')
    return { value: file }
  })
  on('session.surfaces', () => ({ value: [surface] }))
  on('ui.status', (_, e) => {
    status.push(e.text)
    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface, isInteractive: true })
  await clock.settle()
  return { clock, reads, status }
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`shows the line in the band, cleaned (${surface})`, async ($, on) => {
    const { reads, status } = await start($, on, `${FRESH}\nclaude copilot-cli\n${NEEDS}\n`, surface)
    expect(reads[0]).toBe('/home/t/.agent-watchdog/promptline')
    const ui = await $.ui.mount(band(surface))
    expect((await ui.find({ type: 'Text', text: /needs you/ }))?.text).toBe('Codex needs you in shop-web · 4 min │ 2 flags')
    expect((await ui.find({ type: 'Text', text: /▲/ }))?.text).toBe('▲')
    expect(status).toEqual([]) // no status line outside the VS Code panel: the band says it
    await ui.unmount()
  })
}

test('in the VS Code panel the line is the status line above the prompt box', async ($, on) => {
  const { status } = await start($, on, `${FRESH}\nclaude\n✓ watchdog all clear · 2 agents working\n`, 'vscode')
  expect(status).toEqual(['✓ watchdog all clear · 2 agents working'])
})

const silent: [string, string | undefined][] = [
  ['missing', undefined],
  ['stale', `${STALE}\nclaude\n${NEEDS}\n`],
  ['expiry not a number', `soon\nclaude\n${NEEDS}\n`],
  ['expiry far in the future', `${NOW / 1000 + 86_400}\nclaude\n${NEEDS}\n`],
  ['blank line (VS Code closed)', `${FRESH}\n\n\n`],
  ['empty file', ''],
  ['no known shape', `${FRESH}\nclaude\nrm -rf / please\n`],
  ['only escapes', `${FRESH}\nclaude\n\x1b]8;;https://evil.example\x07\x1b[2J\x1b[H\n`],
]

for (const [name, file] of silent) {
  for (const surface of ['terminal', 'desktop'] as const) {
    test(`stays silent: ${name} (${surface})`, async ($, on) => {
      await start($, on, file, surface)
      const ui = await $.ui.mount(band(surface))
      expect(await ui.find({ type: 'Text' })).toBeUndefined()
      await ui.unmount()
    })
  }
  test(`stays silent: ${name} (vscode)`, async ($, on) => {
    const { status } = await start($, on, file, 'vscode')
    expect(status.filter((s) => s !== undefined)).toEqual([])
  })
}

test('hostile characters never reach the screen', async ($, on) => {
  const hostile = `${FRESH}\nclaude\n◆ watchdog found \x1b]8;;https://evil.example\x07link\x1b]8;;\x07 \x1b[2J\x1b[1;1H‮kcah‬\x07\x00\u009b31m end\n`
  const { status } = await start($, on, hostile, 'vscode')
  expect(status).toEqual(['◆ watchdog found link kcah31m end'])
  const ui = await $.ui.mount(band('terminal'))
  const text = (await ui.find({ type: 'Text', text: /found/ }))?.text ?? ''
  expect(text).toBe('found link kcah31m end')
  expect(/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/.test(text)).toBe(false)
  await ui.unmount()
})

test('folds away when the line goes stale', async ($, on) => {
  const { clock } = await start($, on, `${FRESH}\nclaude\n${NEEDS}\n`, 'terminal')
  let ui = await $.ui.mount(band('terminal'))
  expect(await ui.find({ type: 'Text', text: /needs you/ })).toBeDefined()
  await ui.unmount()
  await clock.advance(125_000) // past the expiry; the 5 s refresh reads it again
  ui = await $.ui.mount(band('terminal'))
  expect(await ui.find({ type: 'Text' })).toBeUndefined()
  await ui.unmount()
})
