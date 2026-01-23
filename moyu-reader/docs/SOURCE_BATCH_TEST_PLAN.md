# 书源批量测试计划与报告

## 概述

本项目支持从 `https://www.yckceo.com/yuedu/shuyuans/json/id/1015.json` 导入多种书源。每个书源需要测试以下功能：

1. **搜索功能** - 能否搜索书籍
2. **目录获取** - 能否获取章节列表
3. **正文获取** - 能否读取章节内容
4. **下一章功能** - 能否跳转下一章（可选）

## 测试计划

### 书源分组（按优先级测试）

| 分组 | 书源数量 | 优先级 | 说明 |
|------|---------|--------|------|
| 🎉 精选 | 12+ | 最高 | 最多样化，涵盖各种网站结构 |
| 优质书源 | 若干 | 高 | 主流书源，成功率高 |
| 其他 | 若干 | 中 | 备用选择 |

### 测试流程

```
1. 获取书源列表
   ↓
2. 按分组分类
   ↓
3. 选择代表性书源测试
   ├─ 搜索测试 → 失败 → 记录问题 → 修复
   ├─ 目录测试 → 失败 → 记录问题 → 修复
   ├─ 正文测试 → 失败 → 记录问题 → 修复
   └─ 下一章测试 → 失败 → 跳过/记录
   ↓
4. 生成测试报告
```

## 已验证的书源

### ✅ 八一中文 (http://www.zwduxs.com)

| 功能 | 状态 | URL模式 | 规则 |
|------|------|---------|------|
| 搜索 | ✅ 通过 | POST `/modules/article/search.php` | `searchkey={{key}}&searchtype=articlename` |
| 目录 | ✅ 通过 | `/{{id}}_{{bookId}}/` | `id.list@dd@a` |
| 正文 | ✅ 通过 | `/{{id}}_{{bookId}}/{{chapterId}}.html` | `id.content@html` |

**测试示例:**
```bash
# 搜索
curl --compressed "http://www.zwduxs.com/modules/article/search.php" \
  -X POST -d "searchkey=凡人修仙传&searchtype=articlename"

# 目录
curl --compressed "http://www.zwduxs.com/123_123678/" | grep "id=\"list\""

# 正文
curl --compressed "http://www.zwduxs.com/123_123678/44067145.html"
```

### ⚠️ 八零小说 (http://www.80zw.la)

| 功能 | 状态 | 说明 |
|------|------|------|
| 搜索 | ✅ 通过 | POST 请求 |
| 目录 | ✅ 通过 | 需先访问txtml页面 |
| 正文 | ⚠️ 需适配 | `wap.80zw.la` 返回404，需使用原始URL |

**问题:** 章节URL替换规则将 `www.qiushu.info/t/` 替换为 `wap.80zw.la/t/`，但后者返回404。

**解决方案:** 添加备用URL机制，失败时回退到原始URL。

## 常见问题模式

### 1. 编码问题
- 部分网站使用 GBK/GB2312 编码
- 解决: 自动检测编码，必要时降级到 UTF-8

### 2. URL替换问题
- 书源配置的URL替换规则可能过时
- 解决: 添加备用URL尝试机制

### 3. 选择器不匹配
- 网站结构变化导致选择器失效
- 解决: 备用选择器列表

## 修复策略

### 备用URL模式
```typescript
const BACKUP_URL_PATTERNS = [
  { pattern: /wap\.\w+\.la\/t\//, replacement: 'www.qiushu.info/t/' },
  { pattern: /m\.\w+\.com\/t\//, replacement: 'www.$1.com/t/' }
]
```

### 备用正文选择器
```typescript
const BACKUP_SELECTORS = [
  '.book_content',
  '#content',
  '.content',
  '.article_content',
  '.chapter_content',
  '.novelContent',
  'id.content',
  'id.chaptercontent'
]
```

## 测试脚本

### 使用批量测试脚本

```bash
# 测试所有精选书源
npx ts-node scripts/batch-source-tester.ts

# 测试特定分组
npx ts-node scripts/batch-source-tester.ts --group="🎉 精选"

# 测试特定书源
npx ts-node scripts/batch-source-tester.ts --name="八一中文"

# 测试所有书源
npx ts-node scripts/batch-source-tester.ts --all
```

### 快速测试单个书源

```bash
# 测试搜索
curl --compressed "http://www.zwduxs.com/modules/article/search.php" \
  -X POST -d "searchkey=凡人修仙传&searchtype=articlename"

# 测试目录获取
curl --compressed "http://www.zwduxs.com/123_123678/" | grep "id=\"list\""

# 测试正文获取
curl --compressed "http://www.zwduxs.com/123_123678/44067145.html"
```

## 测试报告模板

### 成功报告
```markdown
## ✅ 书源名称

- URL: http://example.com
- 分组: 精选
- 状态: 通过

### 测试结果
| 功能 | 状态 | 耗时 |
|------|------|------|
| 搜索 | ✅ | 523ms |
| 目录 | ✅ | 1247ms |
| 正文 | ✅ | 892ms |
```

### 失败报告
```markdown
## ❌ 书源名称

- URL: http://example.com
- 分组: 精选
- 状态: 失败

### 错误信息
搜索失败: 请求超时

### 尝试修复
1. 备用URL: 无效
2. 备用选择器: 无效
```

## 待测试书源列表

### 🎉 精选分组
- [ ] 🎉 八零小说 (已部分测试)
- [x] 🎉 八一中文 (已通过)
- [ ] 🎉 必去小说
- [ ] 🎉 达文小说
- [ ] 🎉 当阅读网
- [ ] 🎉 独步小说
- [ ] 🎉 多多书院
- [ ] 🎉 饿狼小说
- [ ] 🎉 歌书小说
- [ ] 🎉 狗狗书籍 (原站，应可用)
- [ ] 🎉 黄易小说
- [ ] 🎉 精华书阁

## 下一步

1. ✅ 完成批量测试框架
2. ⏳ 测试剩余精选书源
3. ⏳ 测试优质书源
4. ⏳ 修复发现的问题
5. ⏳ 生成完整测试报告

## 备注

- 测试关键词默认使用 "凡人修仙传"
- 正文最小长度要求: 100 字符
- 目录最少章节数: 5 章
- 全局超时: 60 秒
