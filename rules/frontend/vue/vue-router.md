# Vue Router 规则

- 路由记录集中在 `src/router`，页面组件放在 `src/views` 并默认懒加载。
- 路由 name 全局唯一，path 使用 kebab-case，权限和标题放在类型化 meta 中。
- 守卫只负责导航决策，不在守卫中堆叠业务请求；失败必须给出可理解的去向。
- 动态参数在进入业务层前校验，不信任字符串参数或 query。
