import { rows } from './db.mjs'
import { contextOf, snapshot, requireThat, uuid } from './engine.mjs'
export class DisconnectedProvider {
  name = '未连接模型'
  connected = false
  async *stream() {
    throw new Error('模型未连接')
  }
}
export const provider = new DisconnectedProvider()

export async function prepareTurn(tx, body, now) {
  requireThat(uuid(body.id) && uuid(body.anchorId), '需要回复 ID 和来源 ID')
  requireThat(['chat', 'proactive'].includes(body.mode), '对话模式无效')
  const anchorTable = body.mode === 'chat' ? 'messages' : 'alerts'
  const filter = body.mode === 'chat' ? " and role='user'" : ''
  requireThat(
    (
      await rows(
        tx,
        'select 1 from life.' + anchorTable + ' where id=$1' + filter,
        [body.anchorId],
      )
    ).length,
    '来源记录不存在',
    404,
  )
  requireThat(
    !(await rows(tx, 'select 1 from life.messages where id=$1', [body.id]))
      .length,
    '回复 ID 已使用',
    409,
  )
  const { data, state } = await snapshot(tx, now)
  const history = await rows(
    tx,
    'select role,body,at from life.messages order by at desc limit 32',
  )
  const [{ memory_summary }] = await rows(
    tx,
    'select memory_summary from life.profiles',
  )
  return {
    mode: body.mode,
    anchorId: body.anchorId,
    history: history.reverse(),
    context: contextOf(data, state),
    memory: memory_summary,
  }
}
// A disconnected provider returns 501 before opening a stream. Only complete output is saved.
export function streamTurn(model, input, signal, save) {
  const encoder = new TextEncoder(),
    controller = new AbortController()
  const combined = signal
    ? AbortSignal.any([signal, controller.signal])
    : controller.signal
  const iterator = model
    .stream({ ...input, signal: combined })
    [Symbol.asyncIterator]()
  let output = ''
  return new Response(
    new ReadableStream({
      async pull(sink) {
        try {
          const item = await iterator.next()
          if (item.done) {
            requireThat(output.trim(), '模型返回了空消息')
            await save(output)
            sink.close()
            return
          }
          requireThat(
            typeof item.value === 'string' &&
              output.length + item.value.length <= 16000,
            '生成内容超长',
          )
          output += item.value
          sink.enqueue(encoder.encode(item.value))
        } catch {
          controller.abort()
          await iterator.return?.()
          sink.error(new Error('生成中断'))
        }
      },
      async cancel() {
        controller.abort()
        await iterator.return?.()
      },
    }),
    {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  )
}
