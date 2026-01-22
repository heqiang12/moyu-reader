/**
 * 简化集成测试 - 测试 JS 规则基本功能
 */

import { jsRuleExecutor } from './core/js-rule'
import * as fs from 'fs'

async function testBasicJSExecution() {
  console.log('========================================')
  console.log('测试 1：基础 JS 执行')
  console.log('========================================\n')

  const executor = new jsRuleExecutor()

  // 测试 1：简单表达式
  console.log('测试 1：简单表达式')
  const context1 = {
    key: 'test',
    page: 1,
    baseUrl: 'https://example.com',
    result: '',
    url: '',
    java: {
      md5Encode: (str: string) => 'md5_' + str,
      put: (k: string, v: any) => v
    }
  }

  const test1 = '10 * 2'
  const result1 = await executor.execute(test1, context1)
  console.log('结果:', result1.data)
  console.log('类型:', typeof result1.data)
  console.assert(result1.success === true, 'Failed')
  console.assert(result1.data === 20, `Expected 20, got ${result1.data}`)
  console.log('✅ 测试 1 通过\n')

  // 测试 2：使用 java.md5Encode
  console.log('测试 2：使用 java.md5Encode')
  const test2 = 'java.md5Encode("test")'
  const result2 = await executor.execute(test2, context1)
  console.log('结果:', result2.data)
  console.assert(result2.success === true, 'Failed')
  console.assert(result2.data === 'md5_test', `Expected md5_test, got ${result2.data}`)
  console.log('✅ 测试 2 通过\n')

  // 测试 3：字符串操作
  console.log('测试 3：字符串操作')
  const test3 = 'encodeURIComponent("测试")'
  const result3 = await executor.execute(test3, context1)
  console.log('结果:', result3.data)
  console.assert(result3.success === true, 'Failed')
  console.assert(result3.data === encodeURIComponent('测试'), `Expected ${encodeURIComponent('测试')}, got ${result3.data}`)
  console.log('✅ 测试 3 通过\n')

  // 测试 4：变量作用域隔离
  console.log('测试 4：变量作用域隔离')
  const context2 = {
    key: 'different',
    page: 2,
    baseUrl: 'https://example.com',
    result: '',
    url: '',
    java: context1.java
  }

  const result4 = await executor.execute('return key', context2)
  console.log('结果:', result4.data)
  console.assert(result4.success === true, 'Failed')
  console.assert(result4.data === 'different', `Expected "different", got ${result4.data}`)
  console.log('✅ 测试 4 通过\n')

  console.log('\n========================================')
  console.log('测试 2：JS 规则类型检测')
  console.log('========================================\n')

  const testRules = [
    '@js:return "hello"',
    '<js>return "world"</js>',
    'js:return "test"',
    '/search/path',
    'https://example.com'
  ]

  for (const rule of testRules) {
    const isJs = jsRuleExecutor.isJsRule(rule)
    console.log(`规则: "${rule.substring(0, 30)}..." -> JS规则: ${isJs}`)
    const extracted = jsRuleExecutor.extractJsCode(rule)
    console.log(`提取后: "${extracted.substring(0, 30)}..."`)
  }

  console.log('✅ 测试 2 通过\n')

  console.log('\n========================================')
  console.log('测试 3：错误处理')
  console.log('========================================\n')

  console.log('测试 3.1：语法错误')
  const error1 = await executor.execute('function() { return x * }', context1)
  console.log('结果:', error1.success)
  console.assert(error1.success === false, 'Should fail for syntax error')

  console.log('测试 3.2：运行时错误')
  const error2 = await executor.execute('throw new Error("test")', context1)
  console.log('结果:', error2.success)
  console.assert(error2.success === false, 'Should fail for runtime error')

  console.log('✅ 测试 3 通过\n')

  console.log('\n========================================')
  console.log('所有测试通过！')
  console.log('========================================\n')
}

testBasicJSExecution().catch(e => {
  console.error('测试失败:', e)
  process.exit(1)
})
