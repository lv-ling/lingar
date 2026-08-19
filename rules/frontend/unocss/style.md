# UnoCSS 样式规则

## 适用范围

适用于 UnoCSS 配置、presets、theme、shortcuts、rules、variants、extractors、preflights 以及 Vue/TypeScript 模板中的原子类使用。目标是保持设计一致、静态可提取、可维护和可访问，而不是追求最短 class 字符串。

## 配置治理

- 项目必须只有清晰的主 UnoCSS 配置入口；presets、transformers、extractors 和自定义 rules 的来源、顺序和用途必须可审查。
- 优先使用官方或经过评估的 preset；新增社区 preset 前检查维护状态、规则冲突、生成体积和任意值能力。
- 配置变更属于全局设计行为，必须经过视觉回归和生产构建验证，不能只检查单个页面。
- preset、preflight 和 transformer 的顺序会影响输出时，必须固定顺序并用注释说明原因。
- 禁止在构建配置中读取业务数据库、远程设计接口或其他不稳定网络源来即时生成基础样式。

## 设计 Token 与主题

- 颜色、字体、字号、行高、间距、圆角、阴影、层级和断点应来自统一 theme token；页面不得重复散落近似魔法值。
- token 使用语义名称表达用途，例如 surface、text-muted、danger，而不是只按具体颜色命名；基础色阶可作为语义 token 的实现。
- 暗色、高对比度和品牌主题必须通过受控 token 或 variant 切换，禁止在每个组件复制一套颜色条件。
- 任意值仅用于无法纳入设计系统的一次性技术约束，并应有清晰理由；频繁出现的任意值必须提升为 token。
- CSS 变量由设计系统层声明，组件只消费其公开语义，禁止跨组件修改其他模块私有变量。

## 原子类使用

- 原子类应直接表达局部布局和视觉约束；当 class 串难以审查、跨多处重复或表达稳定组件语义时，提取 shortcut 或组件。
- class 顺序遵循项目格式化工具的稳定结果，不依靠手工顺序表达层叠优先级。
- 业务状态与视觉状态通过显式映射关联，禁止把不受信任值直接拼入 class。
- 不得用大量原子类掩盖错误 DOM 结构；语义元素、组件边界和可访问属性优先于视觉补丁。
- 共享布局原语应少而稳定，避免为每一处两三个类创建无语义 shortcut。

## Shortcuts 与自定义 Rules

- shortcut 用于稳定、重复并具有设计语义的组合，例如按钮基线和表单标签，不用于隐藏单次页面布局。
- shortcut 名称表达用途或组件角色，不把具体实现写进名称；变体通过明确前缀或参数管理。
- 动态 shortcut/rule 的正则必须锚定、限制输入空间并返回确定输出，防止匹配过宽和 CSS 体积失控。
- 自定义 rule 必须有文档、类型化 theme 访问和测试；已有 preset 能表达时不重复造规则。
- shortcut 不得包含与调用上下文冲突的定位、尺寸或高优先级覆盖，除非该约束就是组件契约。

## 静态提取与动态类

- 模板中的类名必须能被 UnoCSS 静态发现。优先使用完整字符串映射，而不是 `` `bg-${color}-500` `` 式运行时拼接。
- 有限动态状态使用显式允许映射；真正由外部内容产生的值转换为受控枚举，不直接生成 utility。
- 只有无法出现在扫描源码中的确定类名才进入 safelist；safelist 必须最小、可追踪并避免生成整个无界色阶或尺寸空间。
- 自定义 extractor 仅用于明确的新语法，必须限制扫描文件类型并有提取测试，禁止用宽泛正则扫描二进制、依赖或构建产物。
- 扫描 include/exclude 范围必须覆盖真实源码和内部包，同时排除 `node_modules`、dist、缓存和用户内容。

## Preflight、层与样式共存

- 是否启用 preflight 必须全局决定，并与组件库 reset、传统 CSS 和微前端宿主共同验证。
- 使用 layers 明确 reset、tokens、components、utilities 和 overrides 的层叠关系；禁止依靠反复增加 specificity 或 `!important` 解决未知冲突。
- 与 Element Plus 等组件库共存时优先使用主题变量和局部封装，禁止全局通配选择器破坏组件内部样式。
- scoped CSS、CSS Modules 与 UnoCSS 的职责必须清楚：utilities 处理常规样式，复杂状态机、伪元素和第三方覆盖保留在局部 CSS。
- 全局 CSS 只包含 reset、token、字体和真正全局基础样式，不放页面专属规则。

## 响应式与可访问性

- 响应式设计从内容和支持设备出发，使用统一断点；不得只为单个设备尺寸增加不可复用断点。
- hover 样式必须配套 focus-visible 和必要 active/disabled 状态；触屏关键功能不能只依赖 hover。
- 焦点轮廓不得无替代移除；颜色对比、点击目标、缩放和文本重排必须满足项目基线。
- 动画和过渡必须尊重 `prefers-reduced-motion`，装饰动画不得阻塞操作或传达唯一信息。
- 隐藏内容要区分视觉隐藏、不可见但供辅助技术读取和完全移除，禁止随意用 `display:none` 隐藏仍需朗读的提示。

## 性能与安全

- 生产构建必须验证生成 CSS 体积、重复规则和未命中类；发现膨胀时先检查 safelist、动态 rules 和扫描范围。
- 不得从用户输入、富文本、数据库字段或远程配置直接生成任意 utility，防止样式注入和资源滥用。
- 任意 URL、content、字体和 background 值必须来自受控源码或允许列表，禁止把秘密或个人信息写入 class 和生成 CSS。
- 图标 preset 仅允许受控集合，避免无界动态图标名称导致大量资源或供应链请求。

## 测试

- theme、shortcut、自定义 rule 和 safelist 必须有生成测试，断言关键输入产生预期 CSS 且非法输入不匹配。
- 生产构建应检查代表性动态状态不会丢类，并对 CSS 体积设置预算或回归报告。
- 关键组件在亮色、暗色、不同断点、键盘焦点、缩放和减少动画模式下进行视觉验证。
- 与组件库、SSR、按需加载和内部包集成时，必须验证扫描覆盖与样式顺序。

## 正确示例

```ts
// uno.config.ts
export default defineConfig({
  theme: {
    colors: {
      primary: 'var(--color-primary)',
      danger: 'var(--color-danger)',
    },
  },
  shortcuts: {
    'action-button': [
      'inline-flex items-center justify-center rounded-md px-4 py-2',
      'focus-visible:outline-2 focus-visible:outline-offset-2',
      'disabled:cursor-not-allowed disabled:opacity-50',
    ].join(' '),
  },
  safelist: ['status-success', 'status-danger'],
})
```

## 反例

```vue
<div :class="`bg-${userColor}-500 hover:${effect}`" />
```

该反例无法可靠静态提取，并允许外部数据决定生成或应用的样式。

## 自检清单

- [ ] 配置入口、preset、transformer 和扫描范围是否明确稳定？
- [ ] 颜色、间距、断点等是否来自统一语义 token？
- [ ] shortcuts 是否只承载重复且稳定的设计语义？
- [ ] 动态类是否使用有限映射，safelist 是否最小可追踪？
- [ ] preflight、layers、组件库和局部 CSS 的职责是否清楚？
- [ ] focus、触屏、对比度和减少动画是否得到处理？
- [ ] 是否阻止用户输入生成任意 utility 或 URL？
- [ ] CSS 生成正确性、体积和视觉状态是否有测试？
