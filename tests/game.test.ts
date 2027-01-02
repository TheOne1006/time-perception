import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  HIDDEN_DASH_TEXT,
  PRESET_SECONDS,
  SURFACE_CONFIG,
  adjustTargetSeconds,
  cancelModeSwitch,
  closeRules,
  computeChallengeReadoutAlpha,
  computeDialStepDelta,
  confirmModeSwitch,
  createInitialState,
  evaluateChallenge,
  getDisplaySpec,
  getPrimaryLabel,
  getRemainingBombMs,
  openRules,
  pressPrimary,
  quantizeReadoutAlpha,
  selectMode,
  selectRulesMode,
  setTargetSeconds,
  shouldEmitLiveReadout,
  tick,
} from '../shared'

describe('公共核心目录与双端初始配置', () => {
  it('卡面与落地页共享五档预设，目标时长上限分别为 90 秒和 120 秒', () => {
    assert.deepEqual(PRESET_SECONDS, [5, 10, 20, 60, 90])
    assert.deepEqual(SURFACE_CONFIG.card, { minSeconds: 1, maxSeconds: 90 })
    assert.deepEqual(SURFACE_CONFIG.landing, { minSeconds: 1, maxSeconds: 120 })
  })

  it('首次打开默认选中计时挑战、目标时长 8 秒且处于待开局态', () => {
    const card = createInitialState('card')
    assert.equal(card.mode, 'challenge')
    assert.equal(card.phase, 'idle')
    assert.equal(card.pendingSwitchMode, null)
    assert.equal(card.targetSeconds, 8)
    assert.equal(getPrimaryLabel(card), '开始')
    assert.deepEqual(getDisplaySpec(card), { kind: 'digits', text: '08.00', narrowHundreds: false })

    const landing = createInitialState('landing')
    assert.equal(landing.mode, 'challenge')
    assert.equal(landing.phase, 'idle')
    assert.equal(landing.targetSeconds, 8)
    assert.equal(landing.maxSeconds, 120)
  })
})

describe('待开局配置、边界钳制、窄百位与同值幂等', () => {
  it('切换模式分别记住目标时长，且重复选中同一模式返回同一状态引用', () => {
    const s1 = setTargetSeconds(createInitialState('card'), 37)
    const s2 = selectMode(s1, 'bomb')
    assert.equal(s2.mode, 'bomb')
    assert.equal(s2.targetSeconds, 10)
    const back = selectMode(setTargetSeconds(s2, 60), 'challenge')
    assert.equal(back.targetSeconds, 37)
    assert.equal(selectMode(back, 'bomb').targetSeconds, 60)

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

describe('计时挑战隐藏规则、数字柔闪、静态横线与 7 档结算', () => {
  it('目标时长 > 6 秒时，仅前 3 秒显示实时读数，3 秒后切换为静态 --.-- 且隐藏期间 0 重绘', () => {
    const idle = setTargetSeconds(createInitialState('card'), 10)
    const running = pressPrimary(idle, 1000)
    assert.equal(running.phase, 'running')
    assert.equal(running.isReadoutHidden, false)
    assert.equal(getPrimaryLabel(running), '停止')
    // 开始后仍锁定目标时长调整
    assert.equal(adjustTargetSeconds(running, 1), running)

    const t1 = tick(running, 2456)
    assert.deepEqual(getDisplaySpec(t1), { kind: 'digits', text: '01.45', narrowHundreds: false })

    const tHide = tick(t1, 4000)
    assert.equal(tHide.isReadoutHidden, true)
    assert.deepEqual(getDisplaySpec(tHide), { kind: 'dash', text: HIDDEN_DASH_TEXT })

    // 隐藏后继续 tick 不产生新状态对象（0 重绘）
    assert.equal(tick(tHide, 8500), tHide)
    // 超时后依然继续计时，不会自动停止
    assert.equal(tick(tHide, 25000), tHide)
  })

  it('前三秒数字两次柔闪并回亮，最后平滑过渡到横线，亮度量化去重', () => {
    assert.equal(computeChallengeReadoutAlpha(0), 1)
    assert.ok(computeChallengeReadoutAlpha(1510) < 0.6)
    assert.equal(computeChallengeReadoutAlpha(2000), 1)
    assert.ok(computeChallengeReadoutAlpha(2475) < 0.4)
    assert.equal(computeChallengeReadoutAlpha(2650), 1)
    assert.equal(computeChallengeReadoutAlpha(3000), 0)
    assert.equal(computeChallengeReadoutAlpha(3500), 0)

    let prev = 1
    for (let ms = 2700; ms <= 3000; ms += 50) {
      const next = computeChallengeReadoutAlpha(ms)
      assert.ok(next <= prev, `alpha 应在 ${ms}ms 单调不增`)
      prev = next
    }

    assert.equal(quantizeReadoutAlpha(0.51), 0.5)
    assert.equal(quantizeReadoutAlpha(1.2), 1)
    assert.equal(quantizeReadoutAlpha(-0.2), 0)
    assert.equal(shouldEmitLiveReadout(2000, 1, 2000, 1), false)
    assert.equal(shouldEmitLiveReadout(2000, 1, 2010, 1), true)
    assert.equal(shouldEmitLiveReadout(2000, 1, 2000, 0.95), true)
  })

  it('目标时长 <= 6 秒时全程显示静态 --.-- 且 tick 不产生新状态', () => {
    const idle6 = setTargetSeconds(createInitialState('card'), 6)
    const running = pressPrimary(idle6, 500)
    assert.equal(running.isReadoutHidden, true)
    assert.deepEqual(getDisplaySpec(running), { kind: 'dash', text: HIDDEN_DASH_TEXT })
    assert.equal(tick(running, 1500), running)
    assert.equal(tick(running, 4500), running)
  })

  it('四舍五入两位小数与 7 档绝对偏差边界完全匹配业务规格', () => {
    const r0 = evaluateChallenge(10004, 10)
    assert.equal(r0.actualSecondsText, '10.00')
    assert.equal(r0.isPerfect, true)
    assert.equal(r0.deviationText, '完美命中')
    assert.equal(r0.rating.display, '👑 时间之神')

    const r1 = evaluateChallenge(9970, 10)
    assert.equal(r1.deviationText, '早了 0.03 秒')
    assert.equal(r1.rating.display, '🎯 人形原子钟')

    assert.equal(evaluateChallenge(10100, 10).rating.display, '🔥 时间大师')
    assert.equal(evaluateChallenge(9700, 10).rating.display, '😎 相当精准')
    assert.equal(evaluateChallenge(9500, 10).rating.display, '🙂 略有偏差')
    assert.equal(evaluateChallenge(10500, 10).rating.display, '🙂 略有偏差')
    assert.equal(evaluateChallenge(11000, 10).rating.display, '😅 差了点意思')
    assert.equal(evaluateChallenge(11010, 10).rating.display, '🤣 时间都去哪了')
  })

  it('两端超时后继续计时，读数和偏差使用同一份百分之一秒结算值', () => {
    for (const surface of ['card', 'landing'] as const) {
      const running = pressPrimary(setTargetSeconds(createInitialState(surface), 120), 0)
      assert.equal(tick(running, 205340).phase, 'running')
      for (const [elapsed, text] of [
        [199500, '199.50'], [199990, '199.99'], [199994, '199.99'], [199995, '200.00'],
        [200000, '200.00'], [205340, '205.34'], [999995, '1000.00'], [1000000, '1000.00'],
      ] as const) {
        const result = pressPrimary(running, elapsed)
        assert.deepEqual(getDisplaySpec(result), { kind: 'digits', text, narrowHundreds: elapsed < 199995 })
        assert.deepEqual(result.result, evaluateChallenge(elapsed, running.targetSeconds))
      }
      const stopped = pressPrimary(running, 205340)
      assert.equal(stopped.result?.actualSecondsText, '205.34')
      assert.equal(stopped.result?.deviationText, surface === 'card' ? '晚了 115.34 秒' : '晚了 85.34 秒')
      assert.equal(getPrimaryLabel(stopped), '再来一次')

      const reset = pressPrimary(stopped, 206000)
      assert.equal(reset.phase, 'idle')
      assert.equal(reset.targetSeconds, running.targetSeconds)
      assert.equal(reset.result, null)
    }
  })
})

describe('时间炸弹多人轮流暂停交接与归零爆炸', () => {
  it('运行与暂停交接全程显示静态 --.--，暂停冻结倒计时且支持多次接力直到归零爆炸', () => {
    const idle = setTargetSeconds(selectMode(createInitialState('card'), 'bomb'), 10)
    const run1 = pressPrimary(idle, 1000)
    assert.equal(run1.phase, 'running')
    assert.equal(run1.isReadoutHidden, true)
    assert.equal(getPrimaryLabel(run1), '暂停')
    assert.deepEqual(getDisplaySpec(run1), { kind: 'dash', text: HIDDEN_DASH_TEXT })

    assert.equal(tick(run1, 4500), run1)

    const paused1 = pressPrimary(run1, 4500)
    assert.equal(paused1.phase, 'paused')
    assert.equal(paused1.isReadoutHidden, true)
    assert.equal(getPrimaryLabel(paused1), '继续')
    assert.deepEqual(getDisplaySpec(paused1), { kind: 'dash', text: HIDDEN_DASH_TEXT })
    assert.equal(getRemainingBombMs(paused1, 99999), 6500)

    const run2 = pressPrimary(paused1, 24500)
    assert.equal(run2.phase, 'running')
    assert.equal(getRemainingBombMs(run2, 24500), 6500)

    assert.equal(tick(run2, 30999), run2)

    const exploded = tick(run2, 31000)
    assert.equal(exploded.phase, 'exploded')
    assert.equal(getPrimaryLabel(exploded), '再来一次')
    assert.deepEqual(getDisplaySpec(exploded), { kind: 'exploded', text: '00.00' })

    assert.equal(pressPrimary(exploded, 31000, 'running'), exploded)

    assert.equal(tick(exploded, 35000), exploded)
    const reset = pressPrimary(exploded, 32000, 'exploded')
    assert.equal(reset.phase, 'idle')
    assert.equal(reset.mode, 'bomb')
    assert.equal(reset.targetSeconds, 10)
  })
})

describe('Ticket 03: 全阶段模式切换与局内二次确认状态机', () => {
  it('result 与 exploded 阶段点击另一模式直接切到目标模式 idle 并读取各自目标时长', () => {
    const runningChallenge = pressPrimary(setTargetSeconds(createInitialState('card'), 20), 1000)
    const result = pressPrimary(runningChallenge, 11000)
    assert.equal(result.phase, 'result')

    const switchedFromResult = selectMode(result, 'bomb')
    assert.equal(switchedFromResult.mode, 'bomb')
    assert.equal(switchedFromResult.phase, 'idle')
    assert.equal(switchedFromResult.targetSeconds, 10)
    assert.equal(switchedFromResult.pendingSwitchMode, null)
    assert.equal(switchedFromResult.result, null)

    const runningBomb = pressPrimary(switchedFromResult, 2000)
    const exploded = tick(runningBomb, 22000)
    assert.equal(exploded.phase, 'exploded')

    const switchedFromExploded = selectMode(exploded, 'challenge')
    assert.equal(switchedFromExploded.mode, 'challenge')
    assert.equal(switchedFromExploded.phase, 'idle')
    assert.equal(switchedFromExploded.targetSeconds, 20)
    assert.equal(switchedFromExploded.pendingSwitchMode, null)
  })

  it('running 与 paused 阶段点击另一模式弹出二次确认且不暂停后台计时，取消恢复、确认重置', () => {
    const idle = setTargetSeconds(createInitialState('card'), 15)
    const running = pressPrimary(idle, 1000)

    const prompting = selectMode(running, 'bomb')
    assert.equal(prompting.mode, 'challenge')
    assert.equal(prompting.phase, 'running')
    assert.equal(prompting.pendingSwitchMode, 'bomb')
    assert.equal(prompting.startedAtMs, 1000)
    // 弹窗开启期间主按钮被屏蔽
    assert.equal(pressPrimary(prompting, 5000), prompting)

    const canceled = cancelModeSwitch(prompting)
    assert.equal(canceled.pendingSwitchMode, null)
    assert.equal(canceled.phase, 'running')
    assert.equal(canceled.startedAtMs, 1000)

    const confirmed = confirmModeSwitch(prompting)
    assert.equal(confirmed.mode, 'bomb')
    assert.equal(confirmed.phase, 'idle')
    assert.equal(confirmed.targetSeconds, 10)
    assert.equal(confirmed.pendingSwitchMode, null)

    // 时间炸弹暂停态打开确认框并确认切换
    const bombPaused = pressPrimary(pressPrimary(confirmed, 2000), 5000)
    assert.equal(bombPaused.phase, 'paused')
    const bombPrompting = selectMode(bombPaused, 'challenge')
    assert.equal(bombPrompting.pendingSwitchMode, 'challenge')
    assert.equal(bombPrompting.accumulatedMs, 3000)
    const bombConfirmed = confirmModeSwitch(bombPrompting)
    assert.equal(bombConfirmed.mode, 'challenge')
    assert.equal(bombConfirmed.phase, 'idle')
    assert.equal(bombConfirmed.targetSeconds, 15)
  })

  it('时间炸弹打开确认框期间后台倒计时归零，自动关闭确认框并进入爆炸态', () => {
    const bombIdle = setTargetSeconds(selectMode(createInitialState('card'), 'bomb'), 10)
    const bombRun = pressPrimary(bombIdle, 1000)
    const prompting = selectMode(bombRun, 'challenge')
    assert.equal(prompting.pendingSwitchMode, 'challenge')

    const exploded = tick(prompting, 11000)
    assert.equal(exploded.phase, 'exploded')
    assert.equal(exploded.pendingSwitchMode, null)
  })

  it('规则弹层全阶段可打开，弹层切签不影响实际模式与对局计时，时间炸弹归零自动关窗爆炸', () => {
    const idle = setTargetSeconds(createInitialState('card'), 15)
    assert.equal(idle.rulesModalMode, null)
    const openedIdle = openRules(idle)
    assert.equal(openedIdle.rulesModalMode, 'challenge')
    assert.equal(openRules(openedIdle), openedIdle)
    const tabSwitched = selectRulesMode(openedIdle, 'bomb')
    assert.equal(tabSwitched.rulesModalMode, 'bomb')
    assert.equal(tabSwitched.mode, 'challenge')
    assert.equal(tabSwitched.targetSeconds, 15)
    assert.equal(pressPrimary(tabSwitched, 1000), tabSwitched)
    const closedIdle = closeRules(tabSwitched)
    assert.equal(closedIdle.rulesModalMode, null)
    assert.equal(closeRules(closedIdle), closedIdle)

    // 运行中打开规则并切换查看另一模式，不改变当前模式与开始时间
    const running = pressPrimary(idle, 1000)
    const runningRules = selectRulesMode(openRules(running), 'bomb')
    assert.equal(runningRules.mode, 'challenge')
    assert.equal(runningRules.phase, 'running')
    assert.equal(runningRules.startedAtMs, 1000)
    assert.equal(runningRules.rulesModalMode, 'bomb')
    assert.equal(pressPrimary(runningRules, 4000), runningRules)
    assert.equal(closeRules(runningRules).startedAtMs, 1000)

    // 时间炸弹运行中查看规则且后台归零时，自动收起弹层并触发爆炸
    const bombRun = pressPrimary(selectMode(idle, 'bomb'), 1000)
    const bombRules = openRules(bombRun)
    assert.equal(bombRules.rulesModalMode, 'bomb')
    const bombExploded = tick(bombRules, 11000)
    assert.equal(bombExploded.phase, 'exploded')
    assert.equal(bombExploded.rulesModalMode, null)

    // 暂停与已结束阶段也能查看规则
    const bombPaused = pressPrimary(bombRun, 3000)
    assert.equal(openRules(bombPaused).rulesModalMode, 'bomb')
    assert.equal(openRules(bombExploded).rulesModalMode, 'bomb')
  })
})
