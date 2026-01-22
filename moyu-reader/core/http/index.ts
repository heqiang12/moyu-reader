import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios'
import https from 'https'

// HTTP 请求配置接口
export interface HttpConfig {
  timeout?: number
  retries?: number
  retryDelay?: number
  headers?: Record<string, string>
  withCredentials?: boolean
  httpsAgent?: https.Agent
}

// 默认配置
const defaultConfig: HttpConfig = {
  timeout: 10000, // 10秒超时
  retries: 2, // 失败重试 2 次
  retryDelay: 1000, // 重试间隔 1 秒
  withCredentials: false,
}

// HTTP 客户端类
export class HttpClient {
  private instance: AxiosInstance
  private retries: number
  private retryDelay: number

  constructor(config: HttpConfig = {}) {
    const mergedConfig = { ...defaultConfig, ...config }

    this.retries = mergedConfig.retries!
    this.retryDelay = mergedConfig.retryDelay!

    // 创建 axios 实例
    this.instance = axios.create({
      timeout: mergedConfig.timeout,
      headers: mergedConfig.headers,
      withCredentials: mergedConfig.withCredentials,
      // 忽略 SSL 证书错误
      httpsAgent: new https.Agent({  
        rejectUnauthorized: false
      }),
      transformRequest: [
        (data) => {
          // 转换请求数据
          return data
        },
        ...axios.defaults.transformRequest as any,
      ],
      transformResponse: [
        ...axios.defaults.transformResponse as any,
        (data) => {
          // 转换响应数据
          return data
        },
      ],
    })

    // 请求拦截器
    this.instance.interceptors.request.use(
      (config) => {
        // 添加 User-Agent（有些网站会检测）
        if (!config.headers['User-Agent']) {
          config.headers['User-Agent'] =
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
        return config
      },
      (error) => {
        return Promise.reject(error)
      }
    )

    // 响应拦截器
    this.instance.interceptors.response.use(
      (response) => {
        return response
      },
      async (error) => {
        const config = error.config

        // 如果没有配置，或者重试次数已用完，直接返回错误
        if (!config || config.__retryCount >= this.retries) {
          return Promise.reject(error)
        }

        // 初始化重试计数器
        config.__retryCount = config.__retryCount || 0

        // 增加重试计数
        config.__retryCount++

        // 等待指定时间后重试
        await new Promise((resolve) => setTimeout(resolve, this.retryDelay))

        // 重试请求
        return this.instance(config)
      }
    )
  }

  // GET 请求
  async get<T = any>(url: string, config?: AxiosRequestConfig): Promise<AxiosResponse<T>> {
    return this.instance.get<T>(url, config)
  }

  // POST 请求
  async post<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<AxiosResponse<T>> {
    return this.instance.post<T>(url, data, config)
  }

  // PUT 请求
  async put<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<AxiosResponse<T>> {
    return this.instance.put<T>(url, data, config)
  }

  // DELETE 请求
  async delete<T = any>(url: string, config?: AxiosRequestConfig): Promise<AxiosResponse<T>> {
    return this.instance.delete<T>(url, config)
  }

  // 获取原始 HTML 文本
  // 获取原始 HTML 文本
  async fetchHtml(url: string, config: AxiosRequestConfig = {}): Promise<string> {
    const response = await this.get(url, {
      ...config,
      responseType: 'arraybuffer', // 获取原始二进制数据
    })
    
    // 自动检测编码
    const buffer = response.data as any // ArrayBuffer
    const headers = response.headers
    let charset = 'utf-8'

    // 1. 尝试从 Content-Type 头获取编码
    const contentType = headers['content-type'] || headers['Content-Type']
    if (contentType && typeof contentType === 'string') {
      const match = contentType.match(/charset=([\w-]+)/i)
      if (match) {
        charset = match[1]
      }
    }

    // 2. 如果头信息没有编码，或者为 utf-8 (可能是默认)，尝试从 HTML meta 标签获取
    // 先用 utf-8 解码前 1024 字节来查找 meta
    if (charset.toLowerCase() === 'utf-8' || !charset) {
      try {
        const textDecoder = new TextDecoder('utf-8')
        const prefix = textDecoder.decode(new Uint8Array(buffer.slice(0, 1024)))
        
        // 匹配 <meta charset="gbk"> 或 <meta http-equiv="Content-Type" content="text/html; charset=gbk">
        const metaMatch = prefix.match(/charset=["']?([\w-]+)/i)
        if (metaMatch) {
          const detected = metaMatch[1]
          if (detected.toLowerCase() !== 'utf-8') {
            charset = detected
          }
        }
      } catch (e) {
        // 忽略检测错误
      }
    }

    // 3. 解码
    try {
      const decoder = new TextDecoder(charset)
      return decoder.decode(new Uint8Array(buffer))
    } catch (e) {
      console.warn(`Encoding decode failed (${charset}), fallback to utf-8`, e)
      return new TextDecoder('utf-8').decode(new Uint8Array(buffer))
    }
  }

  // 获取 JSON 数据
  async fetchJson<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.get<T>(url, {
      ...config,
    })
    return response.data
  }

  // 下载文件
  async downloadFile(url: string, savePath: string, onProgress?: (percent: number) => void): Promise<ArrayBuffer> {
    const response = await this.instance.get<ArrayBuffer>(url, {
      responseType: 'arraybuffer',
      onDownloadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total)
          onProgress(percent)
        }
      },
    })

    // 这里需要使用 Node.js 的 fs 模块保存文件
    // 但由于这是在渲染进程或主进程中使用的，需要在调用处处理文件保存
    return response.data
  }
}

// 创建全局 HTTP 客户端实例
export const httpClient = new HttpClient()

// 创建带自定义配置的 HTTP 客户端
export function createHttpClient(config: HttpConfig): HttpClient {
  return new HttpClient(config)
}
