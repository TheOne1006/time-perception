# tt.getFileSystemManager

在当前卡片实例取得文件管理器，异步读取本地图片的 Base64 内容。

## 能力信息

- 原生 API：`tt.getFileSystemManager`
- OpenCard 调用入口：`useCardTaro` 回调中的 `taro.getFileSystemManager`
- 能力分类：`file`
- 最低基础库：`1.15.0`
- 是否需要用户授权：`false`
- 官网文档：https://developer.open-douyin.com/docs/resource/zh-CN/mini-app/develop/api/file/tt-get-file-system-manager

## OpenCard 调用说明

- 在 `useCardTaro` 回调中检查当前实例是否提供 `getFileSystemManager`，不要在根 Taro 上调用或跨卡片缓存。
- 调用语义：同步取得管理器。用户选图成功后用 `readFile` 异步读取 `tempFilePaths[0]`，传入 `encoding: 'base64'`。读取失败时停止提交，不记录文件内容。
- 无服务端上传图片前，按[卡面选图并检测](../../common/serverless-ttopenapi.md#卡面选图并检测)调用 `censorImage`。传入的是文件内容，不要编码路径。

## 参数

无。

## 返回值

同步返回 `CardFileSystemManager`，卡片仅使用 `readFile` 读取 Base64 内容。

## 回调

无元数据。
## 错误码

无元数据。

## Taro 代码示例

```ts
function readImage(card: openCardTaro, filePath: string) {
  return new Promise<string>((resolve, reject) => {
    card.getFileSystemManager().readFile({
      filePath,
      encoding: 'base64',
      success: ({ data }) => {
        if (typeof data === 'string' && data.trim()) resolve(data.trim())
        else reject(new Error('未读到图片内容'))
      },
      fail: reject,
    })
  })
}
```

## 验证

在真机执行能力调用：成功路径使用 `console.log` 输出返回结果，失败或异常路径使用 `console.error` 输出完整错误，并根据控制台输出确认调用结果。
