# Java 工程质量规则

## 适用范围

适用于 Maven/Gradle 构建可重现性、依赖管控、静态检查与 CI 门禁。

## 构建、依赖与门禁

- 锁定 JDK `--release` 版本、构建 Wrapper（`mvnw`/`gradlew`）与核心插件版本；本地与 CI 使用完全一致的构建命令。
- 保持最小直接依赖；生产构建严禁使用 `LATEST`/`RELEASE` 动态版本、未锁定 `SNAPSHOT` 或未审核明文 HTTP 仓库，通过 BOM 收敛传递依赖版本并扫描已知 CVE。
- CI 强制执行编译、测试、格式/静态分析与依赖安全审计；`@SuppressWarnings` 仅限最小局部作用域并注明原因。

## 正确示例

```xml
<plugin>
  <groupId>org.apache.maven.plugins</groupId>
  <artifactId>maven-compiler-plugin</artifactId>
  <version>3.13.0</version>
  <configuration><release>21</release></configuration>
</plugin>
```

```sh
./mvnw -B verify
```

## 反例

```xml
<version>LATEST</version>
<repository><url>http://unreviewed.example/maven</url></repository>
```

该反例依赖动态版本与明文非受信仓库，破坏构建可重现性并引入供应链风险。
