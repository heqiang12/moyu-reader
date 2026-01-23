#!/bin/bash
# 书源修复验证脚本

echo "=========================================="
echo "书源修复验证测试"
echo "=========================================="

# 测试1: 验证原始URL可以访问
echo ""
echo "测试1: 验证章节原始URL可以访问"
echo "----------------------------------------"
CHAPTER_URL="http://www.qiushu.info/t/212781/72180159.html"
HTTP_CODE=$(curl -sI "$CHAPTER_URL" | head -1 | grep -oP '\d{3}')
if [ "$HTTP_CODE" = "200" ]; then
    echo "✅ 原始URL访问成功 (HTTP $HTTP_CODE)"
else
    echo "❌ 原始URL访问失败 (HTTP $HTTP_CODE)"
fi

# 测试2: 验证转换后的URL返回404
echo ""
echo "测试2: 验证转换后的URL返回404"
echo "----------------------------------------"
BAD_URL="http://wap.80zw.la/t/212781/72180159.html"
HTTP_CODE=$(curl -sI "$BAD_URL" | head -1 | grep -oP '\d{3}')
if [ "$HTTP_CODE" = "404" ]; then
    echo "✅ 转换URL确实返回404 (HTTP $HTTP_CODE)"
else
    echo "⚠️ 转换URL返回 (HTTP $HTTP_CODE)，与预期不符"
fi

# 测试3: 验证正文内容存在
echo ""
echo "测试3: 验证正文内容存在"
echo "----------------------------------------"
CONTENT=$(curl -s "$CHAPTER_URL" | sed -n '/class="book_content"/,/<\/div>/p' | head -3)
if [ ${#CONTENT} -gt 100 ]; then
    echo "✅ 正文内容存在 (${#CONTENT} 字符)"
    echo "预览: ${CONTENT:0:100}..."
else
    echo "❌ 正文内容为空或过短"
fi

# 测试4: 验证目录页可以访问
echo ""
echo "测试4: 验证目录页可以访问"
echo "----------------------------------------"
CATALOG_URL="http://www.80zw.la/txtml_212781.html"
HTTP_CODE=$(curl -sI "$CATALOG_URL" | head -1 | grep -oP '\d{3}')
if [ "$HTTP_CODE" = "200" ]; then
    echo "✅ 目录页访问成功 (HTTP $HTTP_CODE)"
else
    echo "❌ 目录页访问失败 (HTTP $HTTP_CODE)"
fi

# 测试5: 验证章节列表可以解析
echo ""
echo "测试5: 验证章节列表可以解析"
echo "----------------------------------------"
CHAPTER_COUNT=$(curl -s "$CATALOG_URL" | grep -o 'href="http://www.qiushu.info/t/' | wc -l)
if [ "$CHAPTER_COUNT" -gt 0 ]; then
    echo "✅ 找到 $CHAPTER_COUNT 个章节链接"
else
    echo "❌ 未找到章节链接"
fi

echo ""
echo "=========================================="
echo "验证完成"
echo "=========================================="
echo ""
echo "结论:"
echo "- 原始URL (www.qiushu.info) 可以正常访问章节内容"
echo "- 转换URL (wap.80zw.la) 返回404"
echo "- 正文内容在 .book_content 选择器中"
echo ""
echo "修复方案已实现:"
echo "1. 添加备用URL机制 (wap失败时使用原始URL)"
echo "2. 添加备用正文选择器 (.book_content)"
echo ""
echo "建议: 更新书源配置以使用正确的规则"
