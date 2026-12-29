---
id: SPEC-BE-order
kind: spec-be
status: draft
version: 0.1.0
requires: [ARCH-main]
covers: [FR-001, FR-002]
source: fixture
---
# SPEC-BE 订单模块（Gherkin 验收夹具）

## 验收标准

```gherkin
Scenario: 正常下单
  Given 用户已登录且购物车非空
  When 提交订单
  Then 订单创建成功且库存扣减

Scenario: 库存不足
  Given 商品库存为 0
  When 提交订单
  Then 返回库存不足错误且订单不创建
```