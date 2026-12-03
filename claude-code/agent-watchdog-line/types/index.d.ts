/** The line as the mod shows it: the state word picked from the leading shape, and clean text. */
export type WatchdogLine = { kind: 'needs' | 'found' | 'watch' | 'clear'; shape: string; text: string }

declare module 'claude-code' {
  interface PluginState {
    'agent-watchdog-line': { line: WatchdogLine | null }
  }
}
