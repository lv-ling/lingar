# Java 测试规则

## 适用范围

适用于 Java 单元、集成、契约和系统测试。测试目录、框架与命名沿用项目现有规则，但每个测试必须可独立、可重复且能解释业务风险。

## 分层、稳定性与断言

- 纯计算和领域不变式用单元测试；框架组装、数据库、序列化和跨边界行为用集成或契约测试。
- 关键用户流程使用少量系统测试，不用大量慢速端到端测试替代可定位的低层测试。
- 覆盖成功、边界、失败、权限、超时、重复请求和并发冲突，优先约束高风险行为。
- 修复缺陷必须增加能先复现失败再证明修复的最小回归测试。
- 时间、随机数、时区、locale、调度和外部系统必须可控；禁止用任意 sleep 等待异步结果。
- 每个用例创建自己的可变数据，不依赖顺序、真实云账号或共享环境残留状态。
- 替身放在进程、网络、时间和存储边界，不 mock 被测对象的内部方法。
- 断言面向可观察行为和稳定错误代码，不绑定私有字段或整段易变消息。

## 正确示例

```java
@Test
void rejectsDuplicateRequestWithoutChargingAgain() {
    var first = service.charge(request("same-key"));
    var repeated = service.charge(request("same-key"));
    assertThat(repeated.paymentId()).isEqualTo(first.paymentId());
    assertThat(gateway.chargeCount()).isEqualTo(1);
}
```

## 反例

```java
@Test void test1() throws Exception { service.start(); Thread.sleep(3000); assertTrue(true); }
```

该反例没有行为断言，依赖时序且使用任意等待，无法防止任何回归。

## 自检清单

- [ ] 测试类型是否与风险和边界匹配？
- [ ] 成功、边界、失败和并发路径是否覆盖？
- [ ] 时间、外部依赖和可变数据是否可控且隔离？
- [ ] 断言是否面向公开行为并能识别真实回归？
