# Moyu Reader 后端 API 接口文档

本文档整理了 Moyu Reader 后端服务（基于 Vert.x + Kotlin）的所有 API 接口，包括参数说明和返回示例。

- **基础路径**: `/reader3`
- **默认端口**: `8080`
- **响应格式**: 所有接口均返回 `ReturnData` 格式的 JSON。

```json
{
  "isSuccess": true,
  "errorMsg": "",
  "data": null
}
```

---

## 目录

1. [系统模块](#1-系统模块)
2. [书源模块](#2-书源模块)
3. [书籍/书架模块](#3-书籍书架模块)
4. [用户模块](#4-用户模块)
5. [RSS 模块](#5-rss-模块)
6. [WebDAV 模块](#6-webdav-模块)
7. [替换规则模块](#7-替换规则模块)
8. [书签模块](#8-书签模块)

---

## 1. 系统模块

### 1.1 服务检查 (Health Check)

- **URL**: `/health`
- **Method**: `GET`
- **Response**: `ok!` (Plain text)

### 1.2 获取系统信息

- **URL**: `/reader3/getSystemInfo`
- **Method**: `GET`
- **Response Data**: 系统配置及运行状态信息。

---

## 2. 书源模块

### 2.1 保存/导入单条书源

- **URL**: `/reader3/saveBookSource`
- **Method**: `POST`
- **Body**: `BookSource` 对象 (JSON)
  - `enabled`: (Boolean) 是否启用书源
- **Response Data**: `""`

### 2.2 批量保存书源

- **URL**: `/reader3/saveBookSources`
- **Method**: `POST`
- **Body**: `[BookSource, ...]` (JSON Array)
- **Response Data**: `""`

### 2.3 获取单条书源

- **URL**: `/reader3/getBookSource`
- **Method**: `GET` / `POST`
- **Query/Body Params**:
  - `bookSourceUrl`: 书源唯一标识 URL
- **Response Data**: `BookSource` 对象

### 2.4 获取所有书源

- **URL**: `/reader3/getBookSources`
- **Method**: `GET` / `POST`
- **Query/Body Params**:
  - `simple`: (Optional, Int) 为 1 时仅返回基础信息（名称、分组、URL、探索地址）
- **Response Data**: `[BookSource, ...]`

### 2.5 删除单条书源

- **URL**: `/reader3/deleteBookSource`
- **Method**: `POST`
- **Body**: `{"bookSourceUrl": "xxx"}`
- **Response Data**: `""`

### 2.6 读取远程书源文件

- **URL**: `/reader3/readRemoteSourceFile`
- **Method**: `GET` / `POST`
- **Query/Body Params**:
  - `url`: 远程书源 JSON 的链接
- **Response Data**: 包含书源内容的字符串数组。

### 2.7 批量删除书源

- **URL**: `/reader3/deleteBookSources`
- **Method**: `POST`
- **Body**: `[BookSource, ...]` (JSON Array，通常只需包含 `bookSourceUrl`)
- **Response Data**: `""`

### 2.8 清空所有书源

- **URL**: `/reader3/deleteAllBookSources`
- **Method**: `POST`
- **Body**: `{}`
- **Response Data**: `""`

---

## 3. 书籍/书架模块

### 3.1 获取书架

- **URL**: `/reader3/getBookshelf`
- **Method**: `GET`
- **Response Data**: `[Book, ...]` (书架上的书籍列表)

### 3.2 搜索书籍

- **URL**: `/reader3/searchBook`
- **Method**: `GET` / `POST`
- **Query/Body Params**:
  - `key`: 关键词
  - `page`: (Optional) 页码
- **Response Data**: `[SearchBook, ...]`

### 3.2.1 多源并发搜索 (推荐)

- **URL**: `/reader3/searchBookMulti`
- **Method**: `POST`
- **Body Params**:
  - `key`: 关键词
  - `searchSize`: (Optional) 每源搜索数量
- **Response Data**: `{"list": [SearchBook, ...], "lastIndex": Int}`

### 3.3 获取书籍详情

- **URL**: `/reader3/getBookInfo`
- **Method**: `GET` / `POST`
- **Query/Body Params**:
  - `url`: 书籍详情页链接
- **Response Data**: `Book` 对象

### 3.4 获取章节列表

- **URL**: `/reader3/getChapterList`
- **Method**: `GET` / `POST`
- **Query/Body Params**:
  - `url`: 书籍链接
  - `refresh`: (Optional, Int) 为 1 时强制从网络刷新
- **Response Data**: `[BookChapter, ...]`

### 3.5 获取章节内容

- **URL**: `/reader3/getBookContent`
- **Method**: `GET` / `POST`
- **Query/Body Params**:
  - `url`: 书籍链接
  - `index`: 章节索引
  - `cache`: (Optional) 是否使用缓存
- **Response Data**: 章节文本内容。

### 3.6 保存阅读进度

- **URL**: `/reader3/saveBookProgress`
- **Method**: `POST`
- **Body Params**:
  - `url`: 书籍链接
  - `index`: 当前阅读章节索引
- **Response Data**: `""`

### 3.7 保存书籍到书架

- **URL**: `/reader3/saveBook`
- **Method**: `POST`
- **Body**: `Book` 对象
- **Response Data**: `Book` 对象

### 3.8 删除书籍

- **URL**: `/reader3/deleteBook`
- **Method**: `POST`
- **Body**: `{"bookUrl": "xxx"}`
- **Response Data**: `""`

### 3.9 书籍分组管理

- **获取所有分组**: `GET /reader3/getBookGroups`
- **保存分组**: `POST /reader3/saveBookGroup` (Body: `BookGroup` 对象)
- **删除分组**: `POST /reader3/deleteBookGroup` (Body: `{"groupId": "xxx"}`)

### 3.10 本地书仓

- **获取文件列表**: `GET /reader3/getLocalStoreFileList`
- **下载文件**: `GET /reader3/getLocalStoreFile?path=xxx`
- **上传文件**: `POST /reader3/uploadFileToLocalStore` (Multipart Form Data)

### 3.11 批量删除书籍

- **URL**: `/reader3/deleteBooks`
- **Method**: `POST`
- **Body**: `[Book, ...]` (JSON Array，通常只需包含 `bookUrl`)
- **Response Data**: `""`

### 3.12 换源搜索 (搜索特定书籍的其它来源)

- **URL**: `/reader3/searchBookSource`
- **Method**: `GET` / `POST`
- **Query/Body Params**:
  - `name`: 书名
  - `author`: 作者
- **Response Data**: `[SearchBook, ...]` (来自不同书源的同名书籍)

---

## 4. 用户模块

### 4.1 登录/注册

- **URL**: `/reader3/login`
- **Method**: `POST`
- **Body Params**:
  - `username`: 用户名
  - `password`: 密码
  - `isLogin`: (Boolean) true 为登录，false 为注册
  - `code`: (Optional) 注册邀请码
- **Response Data**: 登录成功后的用户信息及 Token。

### 4.2 注销登录

- **URL**: `/reader3/logout`
- **Method**: `POST`
- **Response Data**: `NEED_LOGIN`

### 4.3 获取当前用户信息

- **URL**: `/reader3/getUserInfo`
- **Method**: `GET`
- **Response Data**: `{"userInfo": {...}, "secure": Boolean, "secureKey": Boolean}`

### 4.4 用户配置备份与恢复

- **保存配置**: `POST /reader3/saveUserConfig` (Body: 配置 JSON)
- **获取配置**: `GET /reader3/getUserConfig`

### 4.5 管理员功能

- **获取用户列表**: `GET /reader3/getUserList`
- **添加用户**: `POST /reader3/addUser`
- **删除用户**: `POST /reader3/deleteUsers` (Body: `["user1", "user2"]`)
- **重置密码**: `POST /reader3/resetPassword` (Body: `{"username": "xxx", "password": "new_password"}`)

---

## 5. RSS 模块

### 5.1 获取 RSS 源

- **URL**: `/reader3/getRssSources`
- **Method**: `GET`
- **Response Data**: `[RssSource, ...]`

### 5.2 保存 RSS 源

- **URL**: `/reader3/saveRssSource`
- **Method**: `POST`
- **Body**: `RssSource` 对象

### 5.3 获取 RSS 文章列表

- **URL**: `/reader3/getRssArticles`
- **Method**: `GET` / `POST`
- **Query/Body Params**:
  - `sourceUrl`: RSS 源链接
  - `page`: 页码
- **Response Data**: `[RssArticle, ...]`

### 5.4 获取 RSS 文章内容

- **URL**: `/reader3/getRssContent`
- **Method**: `GET` / `POST`
- **Query/Body Params**:
  - `sourceUrl`: RSS 源链接
  - `link`: 文章链接
  - `origin`: 来源
- **Response Data**: 文章内容文本。

---

## 6. WebDAV 模块

### 6.1 获取 WebDAV 文件列表

- **URL**: `/reader3/getWebdavFileList`
- **Method**: `GET`
- **Response Data**: `[WebdavFile, ...]`

### 6.2 备份到 WebDAV

- **URL**: `/reader3/backupToWebdav`
- **Method**: `POST`
- **Response Data**: `""`

### 6.3 从 WebDAV 恢复

- **URL**: `/reader3/restoreFromWebdav`
- **Method**: `POST`
- **Response Data**: `""`

---

## 7. 替换规则模块

### 7.1 获取替换规则

- **URL**: `/reader3/getReplaceRules`
- **Method**: `GET`
- **Response Data**: `[ReplaceRule, ...]`

### 7.2 保存替换规则

- **URL**: `/reader3/saveReplaceRule`
- **Method**: `POST`
- **Body**: `ReplaceRule` 对象

---

## 8. 书签模块

### 8.1 获取书签

- **URL**: `/reader3/getBookmarks`
- **Method**: `GET`
- **Query Params**:
  - `bookUrl`: (Optional) 指定书籍的书签
- **Response Data**: `[Bookmark, ...]`

### 8.2 保存书签

- **URL**: `/reader3/saveBookmark`
- **Method**: `POST`
- **Body**: `Bookmark` 对象
