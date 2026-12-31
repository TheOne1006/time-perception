import { createMicroappClient } from '@open-dy/vibecoding-sdk-taro/runtime'

export { getCloudDatabase, type CloudDatabase } from '@open-dy/vibecoding-sdk-taro/runtime'

const MICROAPP_PLATFORM_CHANNEL = 'ext'

/**
 * 兴趣卡落地页网络入口。业务代码统一从 `@/network` 导入 Network。
 * 中心化相对请求由 SDK 按实际路由和方法添加 x-tt-centralized: 1。
 * 平台请求适配由 SDK Runtime 提供。
 */
const networkOptions = {
  platformChannel: MICROAPP_PLATFORM_CHANNEL,
  previewUploadEnvType: 'development',
  simulatorTos: 'development',
} as const

const client = createMicroappClient(networkOptions)


export const Network = client
