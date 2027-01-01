import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  BOMB_EXPLOSION_FLASH_MS,
  PRESET_SECONDS,
  SURFACE_CONFIG,
  adjustTargetSeconds,
  computeDialStepDelta,
  createInitialState,
  evaluateChallenge,
  getDisplaySpec,
  getPrimaryLabel,
  getRemainingBombMs,
  pressPrimary,
  selectMode,
  setTargetSeconds,
  tick,
} from '../../shared/time-perception'

describe('Ticket 02: 公共核心目录与双端初始配置', () => {
  it('卡面与落地页共享五档预设，目标时长上限分别为 90 秒和 120 秒', () => {
    assert.deepEqual(PRESET_SECONDS, [5, 10, 20, 60, 90])
    assert.deepEqual(SURFACE_CONFIG.card, { minSeconds: 1, maxSeconds: 90, defaultSeconds: 10 })
    assert.deepEqual(SURFACE_CONFIG.landing, { minSeconds: 1, maxSeconds: 120, defaultSeconds: 10 })
  })

  it('首次打开默认选中计时挑战、目标时长 10 秒且处于待开局态', () => {
    const card = createInitialState('card')
    assert.equal(card.mode, 'challenge')
    assert.equal(card.phase, 'idle')
    assert.equal(card.targetSeconds, 10)
    assert.equal(getPrimaryLabel(card), '开始')
    assert.deepEqual(getDisplaySpec(card), { kind: 'digits', text: '10.00', narrowHundreds: false })

    const landing = createInitialState('landing')
    assert.equal(landing.mode, 'challenge')
    assert.equal(landing.phase, 'idle')
    assert.equal(landing.targetSeconds, 10)
    assert.equal(landing.maxSeconds, 120)
  })
})

describe('Ticket 03: 待开局配置、边界钳制、窄百位与同值幂等', () => {
  it('切换模式保留当前目标时长，且重复选中同一模式返回同一状态引用', () => {
    const s1 = setTargetSeconds(createInitialState('card'), 37)
    const s2 = selectMode(s1, 'bomb')
    assert.equal(s2.mode, 'bomb')
    assert.equal(s2.targetSeconds, 37)

    const s3 = selectMode(s2, 'bomb')
    assert.equal(s3, s2)
  })

  it('卡面限制 1–90 秒、落地页限制 1–120 秒，到达边界继续点加减返回同一引用', () => {
    const cardMin = setTargetSeconds(createInitialState('card'), 1)
    assert.equal(adjustTargetSeconds(cardMin, -1), cardMin)

    const cardMax = setTargetSeconds(createInitialState('card'), 120)
    assert.equal(cardMax.targetSeconds, 90)
    assert.equal(adjustTargetSeconds(cardMax, 1), cardMax)

    const landing100 = setTargetSeconds(createInitialState('landing'), 100)
    assert.deepEqual(getDisplaySpec(landing100), { kind: 'digits', text: '100.00', narrowHundreds: true })

    const landingMax = setTargetSeconds(createInitialState('landing'), 150)
    assert.equal(landingMax.targetSeconds, 120)
    assert.deepEqual(getDisplaySpec(landingMax), { kind: 'digits', text: '120.00', narrowHundreds: true })
    assert.equal(adjustTargetSeconds(landingMax, 1), landingMax)

    const back99 = setTargetSeconds(landing100, 99)
    assert.deepEqual(getDisplaySpec(back99), { kind: 'digits', text: '99.00', narrowHundreds: false })
  })

  it('落地页横向滑动按整秒步进，纵向滑动不触发调秒', () => {
    assert.equal(computeDialStepDelta(36, 4), 3)
    assert.equal(computeDialStepDelta(-25, 10), -2)
    assert.equal(computeDialStepDelta(15, 40), 0)
    assert.equal(computeDialStepDelta(-10, -30), 0)
  })

  it('45° 斜滑不调秒，横向位移至少为纵向的 1.5 倍才调秒', () => {
    assert.equal(computeDialStepDelta(24, 24), 0)
    assert.equal(computeDialStepDelta(-24, -17), 0)
    assert.equal(computeDialStepDelta(24, -16), 2)
    assert.equal(computeDialStepDelta(-24, 16), -2)
  })
})

describe('Ticket 04: 计时挑战隐藏规则、超时继续计时与 7 档结算', () => {
  it('目标时长 > 6 秒时，仅前 3 秒显示实时读数，3 秒后隐藏且隐藏期间不再变化', () => {
    const idle = setTargetSeconds(createInitialState('card'), 10)
    const running = pressPrimary(idle, 1000)
    assert.equal(running.phase, 'running')
    assert.equal(running.isReadoutHidden, false)
    assert.equal(getPrimaryLabel(running), '停止')
    // 开始后锁定模式与目标时长
    assert.equal(selectMode(running, 'bomb'), running)
    assert.equal(adjustTargetSeconds(running, 1), running)

    const t1 = tick(running, 2456)
    assert.deepEqual(getDisplaySpec(t1), { kind: 'digits', text: '01.45', narrowHundreds: false })

    const tHide = tick(t1, 4000)
    assert.equal(tHide.isReadoutHidden, true)
    assert.deepEqual(getDisplaySpec(tHide), { kind: 'hidden' })

    // 隐藏后继续 tick 不产生新状态对象（0 重绘）
    assert.equal(tick(tHide, 8500), tHide)
    // 超时后依然继续计时，不会自动停止
    assert.equal(tick(tHide, 25000), tHide)
  })

  it('目标时长 <= 6 秒时全程隐藏读数且 tick 不产生新状态', () => {
    const idle6 = setTargetSeconds(createInitialState('card'), 6)
    const running = pressPrimary(idle6, 500)
    assert.equal(running.isReadoutHidden, true)
    assert.deepEqual(getDisplaySpec(running), { kind: 'hidden' })
    assert.equal(tick(running, 1500), running)
    assert.equal(tick(running, 4500), running)
  })

  it('四舍五入两位小数与 7 档绝对偏差边界完全匹配业务规格', () => {
    // 10.004s -> 10.00s -> 完美命中（时间之神）
    const r0 = evaluateChallenge(10004, 10)
    assert.equal(r0.actualSecondsText, '10.00')
    assert.equal(r0.isPerfect, true)
    assert.equal(r0.deviationText, '完美命中')
    assert.equal(r0.rating.display, '👑 时间之神')

    // 9.97s -> 早了 0.03 秒（人形原子钟）
    const r1 = evaluateChallenge(9970, 10)
    assert.equal(r1.deviationText, '早了 0.03 秒')
    assert.equal(r1.rating.display, '🎯 人形原子钟')

    // 10.10s -> 晚了 0.10 秒（时间大师）
    assert.equal(evaluateChallenge(10100, 10).rating.display, '🔥 时间大师')
    // 9.70s -> 绝对偏差 0.30s（相当精准）
    assert.equal(evaluateChallenge(9700, 10).rating.display, '😎 相当精准')
    // 9.50s & 10.50s -> 均为略有偏差
    assert.equal(evaluateChallenge(9500, 10).rating.display, '🙂 略有偏差')
    assert.equal(evaluateChallenge(10500, 10).rating.display, '🙂 略有偏差')
    // 11.00s -> 差了点意思；11.01s -> 时间都去哪了
    assert.equal(evaluateChallenge(11000, 10).rating.display, '😅 差了点意思')
    assert.equal(evaluateChallenge(11010, 10).rating.display, '🤣 时间都去哪了')
  })

  it('实际用时达到 200 秒及以上时，不使用窄百位 1，并支持原位重置', () => {
    const running = pressPrimary(setTargetSeconds(createInitialState('landing'), 10), 0)
    const stopped = pressPrimary(running, 205340)
    assert.equal(stopped.phase, 'result')
    assert.equal(getPrimaryLabel(stopped), '重置')
    assert.deepEqual(getDisplaySpec(stopped), { kind: 'digits', text: '205.34', narrowHundreds: false })

    const reset = pressPrimary(stopped, 206000)
    assert.equal(reset.phase, 'idle')
    assert.equal(reset.targetSeconds, 10)
    assert.equal(reset.result, null)
  })
})

describe('Ticket 05: 时间炸弹多人轮流暂停交接与归零爆炸', () => {
  it('运行与暂停交接全程隐藏剩余时间，暂停冻结倒计时且支持多次接力直到归零爆炸', () => {
    const idle = setTargetSeconds(selectMode(createInitialState('card'), 'bomb'), 10)
    const run1 = pressPrimary(idle, 1000)
    assert.equal(run1.phase, 'running')
    assert.equal(run1.isReadoutHidden, true)
    assert.equal(getPrimaryLabel(run1), '暂停')
    assert.deepEqual(getDisplaySpec(run1), { kind: 'hidden' })

    // 倒计时未归零前 tick 返回同一引用（0 重绘）
    assert.equal(tick(run1, 4500), run1)

    // 第一位在用掉 3.5 秒后暂停交接
    const paused1 = pressPrimary(run1, 4500)
    assert.equal(paused1.phase, 'paused')
    assert.equal(paused1.isReadoutHidden, true)
    assert.equal(getPrimaryLabel(paused1), '继续')
    assert.equal(getRemainingBombMs(paused1, 99999), 6500)

    // 暂停 20 秒不减少剩余时间，第二位点击继续
    const run2 = pressPrimary(paused1, 24500)
    assert.equal(run2.phase, 'running')
    assert.equal(getRemainingBombMs(run2, 24500), 6500)

    // 再过 6.499 秒尚未爆炸
    assert.equal(tick(run2, 30999), run2)

    // 到达 6.500 秒归零瞬间爆炸并触发短促闪红
    const exploded = tick(run2, 31000)
    assert.equal(exploded.phase, 'exploded')
    assert.equal(exploded.isExplosionFlashing, true)
    assert.equal(getPrimaryLabel(exploded), '重置')
    assert.deepEqual(getDisplaySpec(exploded), { kind: 'exploded', text: '00.00' })

    // 归零后到达的旧「暂停」点击（expectedPhase='running'）不会跳过出局态
    assert.equal(pressPrimary(exploded, 31000, 'running'), exploded)

    // 闪红窗口内保持红闪，到期后自动恢复常规外壳但保留出局态
    assert.equal(tick(exploded, 31000 + BOMB_EXPLOSION_FLASH_MS - 1), exploded)
    const settled = tick(exploded, 31000 + BOMB_EXPLOSION_FLASH_MS)
    assert.equal(settled.phase, 'exploded')
    assert.equal(settled.isExplosionFlashing, false)
    assert.equal(tick(settled, 35000), settled)

    // 看到「重置」后点击主键（expectedPhase='exploded'）正常回到待开局态
    const reset = pressPrimary(settled, 32000, 'exploded')
    assert.equal(reset.phase, 'idle')
    assert.equal(reset.isExplosionFlashing, false)
    assert.equal(reset.mode, 'bomb')
    assert.equal(reset.targetSeconds, 10)
  })
})
