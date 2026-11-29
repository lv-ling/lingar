# Java 测试规则

## 适用范围

适用于单元测试、边界集成测试与高风险回归用例设计。

## 分层、确定性与断言

- 纯计算与状态机用零容器单元测试；SQL、序列化与外部协议用边界集成测试，核心链路配精简系统测试。
- 覆盖正常、边界、非法输入、越权、幂等重放与并发冲突；修复缺陷必须附带先复现后通过的回归用例。
- 严禁用 `Thread.sleep` 等待异步结果，统一注入 `Clock`、确定性执行器或用 Awaitility 有界轮询断言。
- 测试数据按用例自建隔离，Mock 仅置于外部 I/O 与时钟边界，禁止对被测类自身内部方法打桩；断言面向公开行为与稳定错误码。

## 正确示例

```java
@Test
void duplicateIdempotencyKeyDoesNotChargeTwice() {
    var cmd = new ChargeCmd("ord_1", "idem_9", new BigDecimal("88.00"));
    var first = service.charge(cmd);
    var second = service.charge(cmd);
    assertThat(second.paymentId()).isEqualTo(first.paymentId());
    assertThat(fakeGateway.chargeCount("ord_1")).isEqualTo(1);
}
```

## 反例

```java
@Test void test1() throws Exception { service.start(); Thread.sleep(3000); assertTrue(true); }
```

该反例使用硬编码休眠且无任何业务状态断言，既慢速脆弱又无法拦截回归。
