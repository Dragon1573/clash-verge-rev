import { readFileSync } from 'fs'
import { pathToFileURL } from 'node:url'

import axios from 'axios'

import { log_error, log_info, log_success } from '../lib/log.mjs'

export async function sendTelegramNotification() {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN is required')
  }
  if (!process.env.TELEGRAM_CHAT_ID) {
    throw new Error('TELEGRAM_CHAT_ID is required')
  }
  const threadId = Number(process.env.TELEGRAM_MESSAGE_THREAD_ID)
  if (
    !/^[1-9]\d*$/.test(process.env.TELEGRAM_MESSAGE_THREAD_ID || '') ||
    !Number.isSafeInteger(threadId)
  ) {
    throw new Error('TELEGRAM_MESSAGE_THREAD_ID must be a positive integer')
  }
  if (!process.env.GITHUB_REPOSITORY) {
    throw new Error('GITHUB_REPOSITORY is required')
  }

  const version =
    process.env.VERSION ||
    (() => {
      const pkg = readFileSync('package.json', 'utf-8')
      return JSON.parse(pkg).version
    })()

  const isAutobuild =
    process.env.BUILD_TYPE === 'autobuild' ||
    version.includes('autobuild') ||
    /-daily\.[1-9]\d{2,3}\+[a-f0-9]+$/.test(version)
  const chatId = process.env.TELEGRAM_CHAT_ID
  const releaseTag = isAutobuild ? 'daily' : `v${version}`
  const repositoryUrl = `${process.env.GITHUB_SERVER_URL || 'https://github.com'}/${process.env.GITHUB_REPOSITORY}`
  const releaseUrl = `${repositoryUrl}/releases/tag/${encodeURIComponent(releaseTag)}`
  const downloadUrl =
    process.env.DOWNLOAD_URL ||
    `${repositoryUrl}/releases/download/${encodeURIComponent(releaseTag)}`
  const buildType = isAutobuild ? '每日构建版' : '正式版'

  log_info(`Preparing Telegram notification for ${buildType} ${version}`)
  log_info(`Target channel: ${chatId}`)
  log_info(`Download URL: ${downloadUrl}`)

  let releaseContent
  try {
    releaseContent = readFileSync('release.txt', 'utf-8')
    log_info('成功读取 release.txt 文件')
  } catch (error) {
    log_error('无法读取 release.txt，使用默认发布说明', error)
    releaseContent = '更多新功能现已支持，详细更新日志请查看发布页面。'
  }

  function convertMarkdownToTelegramHTML(content) {
    // Strip stray HTML tags and markdown bold from heading text
    const cleanHeading = (text) =>
      text
        .replace(/<\/?[^>]+>/g, '')
        .replace(/\*\*/g, '')
        .trim()
    return content
      .split('\n')
      .map((line) => {
        if (line.trim().length === 0) {
          return ''
        } else if (line.startsWith('## ')) {
          return `<b>${cleanHeading(line.replace('## ', ''))}</b>`
        } else if (line.startsWith('### ')) {
          return `<b>${cleanHeading(line.replace('### ', ''))}</b>`
        } else if (line.startsWith('#### ')) {
          return `<b>${cleanHeading(line.replace('#### ', ''))}</b>`
        } else {
          let processedLine = line.replace(
            /\[([^\]]+)\]\(([^)]+)\)/g,
            (match, text, url) => {
              const encodedUrl = encodeURI(url)
              return `<a href="${encodedUrl}">${text}</a>`
            },
          )
          processedLine = processedLine.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
          return processedLine
        }
      })
      .join('\n')
  }

  function normalizeDetailsTags(content) {
    return content
      .replace(
        /<summary>\s*<strong>\s*(.*?)\s*<\/strong>\s*<\/summary>/g,
        '\n<b>$1</b>\n',
      )
      .replace(/<summary>\s*(.*?)\s*<\/summary>/g, '\n<b>$1</b>\n')
      .replace(/<\/?details>/g, '')
      .replace(/<\/?strong>/g, (m) => (m === '</strong>' ? '</b>' : '<b>'))
      .replace(/<br\s*\/?>/g, '\n')
  }

  function sanitizeTelegramHTML(content) {
    const allowedTag =
      /^<\/?(?:b|strong|i|em|u|ins|s|strike|del|a|code|pre|blockquote|tg-spoiler|tg-emoji)(?:\s[^<>]*)?>$/i
    // Match tags or lone brackets separately so stray changelog text cannot swallow a real tag.
    return content.replace(/<\/?[a-z][^<>]*>|[<>]/gi, (token) => {
      if (token === '<') return '&lt;'
      if (token === '>') return '&gt;'
      return allowedTag.test(token)
        ? token
        : token.replace(/</g, '&lt;').replace(/>/g, '&gt;')
    })
  }

  releaseContent = normalizeDetailsTags(releaseContent)
  const formattedContent = sanitizeTelegramHTML(
    convertMarkdownToTelegramHTML(releaseContent),
  )

  const releaseTitle = isAutobuild ? '每日构建版发布' : '正式发布'
  const content = `<b>🎉 <a href="${releaseUrl}">Clash Verge Rev v${version}</a> ${releaseTitle}</b>\n\n${formattedContent}`

  try {
    await axios.post(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        chat_id: chatId,
        message_thread_id: threadId,
        text: content,
        link_preview_options: {
          is_disabled: false,
          url: releaseUrl,
          prefer_large_media: true,
        },
        parse_mode: 'HTML',
      },
    )
    log_success(`✅ Telegram 通知发送成功到 ${chatId}`)
  } catch (error) {
    log_error(
      `❌ Telegram 通知发送失败到 ${chatId}:`,
      error.response?.data || error.message,
      error,
    )
    process.exit(1)
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  sendTelegramNotification().catch((error) => {
    log_error('脚本执行失败:', error)
    process.exit(1)
  })
}
