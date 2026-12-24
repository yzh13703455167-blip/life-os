export type HistoryItem = {
  role: 'user' | 'assistant_external' | 'assistant'
  body: string
  at: number
}
export type ProviderRequest = {
  mode: 'chat' | 'proactive'
  anchorId: string
  history: HistoryItem[]
  context: Record<string, unknown>
  memory: string | null
  signal?: AbortSignal
}
export interface AIProvider {
  readonly name: string
  readonly connected: boolean
  stream(input: ProviderRequest): AsyncIterable<string>
}
export declare class DisconnectedProvider implements AIProvider {
  readonly name: string
  readonly connected: false
  stream(input: ProviderRequest): AsyncGenerator<string>
}
export declare const provider: AIProvider
