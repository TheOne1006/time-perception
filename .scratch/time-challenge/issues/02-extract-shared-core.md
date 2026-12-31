# 02: 提取公共核心目录并打通双端引用与测试基座

**What to build:** 建立独立的公共核心目录，统一收口卡面（1–90 秒）与落地页（1–120 秒）的差异配置、核心玩法状态机骨架与共享 Canvas 2D 布局绘制能力；让卡面与落地页两端同时引用该共享目录，并打通双端类型检查、编译与自动化单测链路。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [ ] 独立公共目录包含双端配置、领域状态机与共享 Canvas 2D 布局绘制接口，卡面与落地页均无重复业务代码
- [ ] 双端 TypeScript 类型检查（根目录与 opencard）全部通过
- [ ] `node --import tsx --test tests/**/*.test.ts` 跑通且至少包含一条核心状态机冒烟测试
- [ ] 卡面与落地页均可正常编译通过
