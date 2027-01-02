import type { PrimaryButtonLabel } from './game'

// 750 宽设计坐标。最后一次绘制后不再调度，迟到的回调直接跳到当前帧。
export const PRIMARY_PRESS_OFFSET = 5
const DOWN_MS = 50
const PRIMARY_BUTTON_FRAMES = [
  [0, 2], [24, 4], [DOWN_MS, PRIMARY_PRESS_OFFSET],
  [74, 2], [100, 0], [130, -2], [160, 0],
] as const

export function createPrimaryMotion(paint: (label: PrimaryButtonLabel, offset: number) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let pressedAt: number | undefined
  let releasedAt: number | undefined
  let offset = 0
  let initialOffset = 0

  function stop() {
    clearTimeout(timer)
    timer = undefined
    pressedAt = undefined
    releasedAt = undefined
    offset = 0
  }

  function play(from: PrimaryButtonLabel, to: PrimaryButtonLabel, start: number, hold: boolean) {
    clearTimeout(timer)
    const last = hold ? 2 : PRIMARY_BUTTON_FRAMES.length - 1
    function advance() {
      const elapsed = Math.max(0, Date.now() - start)
      let index = 0
      while (index < last && PRIMARY_BUTTON_FRAMES[index + 1][0] <= elapsed) index++
      const [time, depth] = PRIMARY_BUTTON_FRAMES[index]
      offset = time < DOWN_MS
        ? Math.round(initialOffset + (PRIMARY_PRESS_OFFSET - initialOffset) * depth / PRIMARY_PRESS_OFFSET)
        : depth
      paint(time < DOWN_MS ? from : to, offset)
      timer = index < last ? setTimeout(advance, PRIMARY_BUTTON_FRAMES[index + 1][0] - elapsed) : undefined
      if (index === last && !hold) stop()
    }
    advance()
  }

  return {
    stop,
    held: () => pressedAt !== undefined && releasedAt === undefined,
    press(label: PrimaryButtonLabel) {
      initialOffset = offset
      pressedAt = Date.now()
      releasedAt = undefined
      play(label, label, pressedAt, true)
    },
    release(label: PrimaryButtonLabel) {
      if (pressedAt === undefined || releasedAt !== undefined) return
      releasedAt = Date.now()
      // 手指滑出热区时可能只有 touchend，没有 click，也要自行回到原位。
      play(label, label, Math.max(pressedAt, releasedAt - DOWN_MS), false)
    },
    click(from: PrimaryButtonLabel, to: PrimaryButtonLabel, clickedAt: number) {
      if (pressedAt === undefined) initialOffset = offset
      const start = pressedAt === undefined ? clickedAt : Math.max(pressedAt, (releasedAt ?? clickedAt) - DOWN_MS)
      play(from, to, start, false)
      pressedAt = undefined
      releasedAt = undefined
    },
  }
}
