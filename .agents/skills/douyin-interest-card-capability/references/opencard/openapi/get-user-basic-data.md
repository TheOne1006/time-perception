# 获取用户基础属性（getUserBasicData）

服务端通过 `@open-dy/ai_coding_sdk/openapi` 的 `getUserBasicData` 调用该能力。

## 能力信息

- SDK：`@open-dy/ai_coding_sdk/openapi@1.0.27`
- 方法：`getUserBasicData`
- 能力分类：账号
- 接口授权类型：无需用户授权
- 服务域：封闭域
- 能力 key：`dy.open.aweme.dy.user_basic_data`
- scope：`aweme.dy.user_basic_data`
- 凭证类型：`delegate_token`
- 卡片支持：支持
- 底层接口：`POST /dy_open_api/ai_platform/data/query_user_basic_info/`
- 接口记录：[OpenAPI 使用规范](../../common/openapi/guide.md#当前支持的-openapi-清单)

## 使用前检查

- 决定使用本接口后，必须在当前 AI Coding 会话中调用平台工具 `custom_component`，将 `{"capacity":{"capacity_key":"dy.open.aweme.dy.user_basic_data","interface_path":"/dy_open_api/ai_platform/data/query_user_basic_info/","capacity_name":"获取用户基础属性"}}` 传给 `component`，仅用于在对话中展示选用的能力。项目服务端只接入对应 SDK。是否需要用户授权，以接口条目的「授权类型」为准。调用凭证按接口文档处理。
- 直接依赖本能力的业务接口必须声明为封闭域，先核对实际路由的 Runtime。
- VeFaaS：在 `closed-domain-server/` 从可信平台入口读取 `x-dy-delegatetoken`，通过 `CallOptions.delegateToken` 传入 SDK；下方 SDK 示例适用于此链路。
- centralized：按配套生成 Skill 的 `references/common/managed-functions.md`，仅从平台可信上下文 `ctx.DelegateToken` 读取委托令牌，通过 `ctx.openapi.callOpenAPI(params, {delegateToken: ctx.DelegateToken})` 显式透传。
- centralized 禁止从 `input.Header`、body、Query 或 `Authorization` 读取或兜底委托令牌。`ctx.DelegateToken` 不自动填充 options。令牌缺失时报告平台注入缺失，实际宿主未部署注入时报告接入阻塞；不自行换取、不要求用户登录绕过、不记录、不返回前端、不缓存或持久化。
- 在卡片数据服务中调用本接口，由 `/api/dy_card/data` 组装 CardDataModel；前端按 `stateData → userInitialData → network` 消费结果。
- 按接口入参要求读取可信身份：VeFaaS 使用平台请求上下文的 `x-tt-openid`，centralized 使用 `ctx.OpenID`；调用失败时保留明确错误状态。

## 调用签名

```ts
getUserBasicData(params: UserBasicDataParams, options?: CallOptions): Promise<OpenAPIResponse<UserBasicDataResponse>>
```

## 入参

`uid: string`（值必须是平台用户 `open_id`）

## 返回值

`data.user_info` 含 `open_user_id`, `user_create_days`, `is_hide_location`, `register_gender`；`user_create_days` 为账号注册天数，`register_gender` 为注册性别；可出现 `signature`, `college_group_id`

## 服务端调用示例

```ts
import {
  getUserBasicData,
  type UserBasicDataParams,
  type CallOptions,
} from '@open-dy/ai_coding_sdk/openapi';

export async function callGetUserBasicData(input: {
  params: UserBasicDataParams;
  delegateToken: string;
  options?: Omit<CallOptions, 'accessToken' | 'delegateToken'>;
}) {
  const { params, delegateToken, options = {} } = input;
  try {
    const result = await getUserBasicData(
      params,
      { ...options, delegateToken },
    );
    console.log('getUserBasicData success', result);
    return result;
  } catch (error) {
    console.error('getUserBasicData fail', error);
    throw error;
  }
}
```

## 验证

调用成功时使用 `console.log` 输出 SDK 返回结果；调用失败时使用 `console.error` 输出完整错误。根据实际返回数据确认业务字段，并保留错误处理。
