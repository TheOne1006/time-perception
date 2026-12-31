import { createOpenCardClient } from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'

export { getCloudDatabase, type CloudDatabase } from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'

const MICROAPP_PLATFORM_CHANNEL = 'ext'

/**
 * 项目网络请求入口。业务代码统一从 `@/network` 导入 Network。
 * 中心化相对请求由 SDK 按实际路由和方法添加 x-tt-centralized: 1。
 * 平台请求适配与 openCardTaro 实例缓存由 SDK 提供。
 */
const networkOptions = {
  platformChannel: MICROAPP_PLATFORM_CHANNEL,
  simulatorTos: 'development',
} as const

const client = createOpenCardClient(networkOptions)


export const Network = client
