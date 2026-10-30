console.log("MP-VX-Insight ==> loading content.js")

function decodeWxEscapes(str) {
    if (!str) return ''
    return String(str)
        .replace(/\\x26amp;/gi, '&')
        .replace(/\\x26quot;/gi, '"')
        .replace(/\\x26gt;/gi, '>')
        .replace(/\\x26lt;/gi, '<')
        .replace(/\\x26/gi, '&')
        .replace(/\\x0a/gi, '\n')
        .replace(/\\x22/gi, '"')
        .replace(/\\x27/gi, "'")
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&nbsp;/gi, ' ')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/?[a-zA-Z][^>]*>/g, '')
        .trim()
}

function extractBizFromUrl(urlStr) {
    if (!urlStr) return ''
    try {
        const cleanUrl = urlStr.split('#')[0]
        const queryString = cleanUrl.split('?')[1]
        if (!queryString) return ''
        const bizPrefix = '__biz='
        for (const part of queryString.split('&')) {
            if (part.startsWith(bizPrefix)) {
                return decodeURIComponent(part.substring(bizPrefix.length))
            }
        }
    } catch (e) {
        console.warn("MP-VX-Insight ==> extractBizFromUrl error:", e)
    }
    return ''
}

function getBiz(ogUrl) {
    // 1. 优先从 og:url 或当前页面 URL 参数中提取 __biz
    let biz = extractBizFromUrl(ogUrl) || extractBizFromUrl(window.location.href)
    if (biz) return biz

    // 2. 短链与贴图兜底：从页面脚本中匹配微信内置的 biz / bizuin 变量
    const scripts = document.querySelectorAll('script')
    for (const script of scripts) {
        const text = script.textContent || ''
        if (!text.includes('biz')) continue

        const varMatch = text.match(/\b(?:biz|bizuin)\s*[:=]\s*(?:["']["']\s*\|\|\s*)?["']([a-zA-Z0-9+/=]{10,})["']/)
        if (varMatch && varMatch[1]) {
            return varMatch[1]
        }

        const paramMatch = text.match(/[?&]__biz=([a-zA-Z0-9+/%=]{10,})/)
        if (paramMatch && paramMatch[1]) {
            return decodeURIComponent(paramMatch[1])
        }
    }

    return ''
}

function getPictureList() {
    // 仅当页面为微信“贴图/图片消息”（带有 page_share_img 类名、存在 #img_swiper 或不存在普通正文 #js_content）时提取贴图列表
    const isImagePost =
        document.body?.classList?.contains('page_share_img') ||
        Boolean(document.getElementById('img_swiper')) ||
        !document.getElementById('js_content')

    if (!isImagePost) {
        return []
    }

    const urls = []
    const addUrl = (raw) => {
        const clean = decodeWxEscapes(raw)
        if (clean && clean.startsWith('http') && !urls.includes(clean)) {
            urls.push(clean)
        }
    }

    // 1. 从微信贴图（小绿书）内置脚本 picture_page_info_list 中提取全部原图地址
    const scripts = document.querySelectorAll('script')
    for (const script of scripts) {
        const text = script.textContent || ''
        const listIdx = text.indexOf('picture_page_info_list')
        if (listIdx === -1) continue

        const sub = text.substring(listIdx)
        const itemRegex = /\{\s*cdn_url:\s*['"]([^'"]+)['"]\s*,\s*width:/g
        let match
        while ((match = itemRegex.exec(sub)) !== null) {
            addUrl(match[1])
        }
        if (urls.length > 0) {
            return urls
        }
    }

    // 2. DOM 兜底：如果页面脚本未匹配到，则从贴图轮播容器 DOM 中提取
    const domImgs = document.querySelectorAll(
        '.swiper_indicator_wrp_pc img, #img_list img, .wx_img_swiper img, .share_media_swiper img'
    )
    for (const img of domImgs) {
        const src = img.getAttribute('data-src') || img.getAttribute('src') || ''
        if (src && !src.startsWith('data:')) {
            addUrl(src)
        }
    }

    return urls
}

function extractBackendArticleLinks() {
    const list = []
    const seen = new Set()
    const links = document.querySelectorAll('a[href*="/s?"], a[href*="/s/"]')
    for (const a of links) {
        const href = (a.href || '').trim()
        const title = (a.innerText || a.textContent || '').replace(/\s+/g, ' ').trim()
        if (!href || !title || title.length < 2) continue
        if (!href.includes('mp.weixin.qq.com/s')) continue
        if (seen.has(href)) continue
        seen.add(href)
        list.push({ title, url: href })
        if (list.length >= 5) break
    }
    return list
}

function extractArticleMetadata() {
    let ipWording = ''
    const domIp = document.getElementById('js_ip_wording')?.textContent?.trim()
    if (domIp) {
        ipWording = domIp.replace(/^IP\s*属地[:：]\s*/i, '').trim()
    }

    let publishTime = document.getElementById('publish_time')?.textContent?.trim() || ''

    const scripts = document.querySelectorAll('script')
    for (const s of scripts) {
        const text = s.textContent || ''
        if (!ipWording && text.includes('ip_wording')) {
            const ipMatch = text.match(/ip_wording:\s*\{[\s\S]*?province_name:\s*['"]([^'"]*)['"]/)
            const countryMatch = text.match(/ip_wording:\s*\{[\s\S]*?country_name:\s*['"]([^'"]*)['"]/)
            if (ipMatch && ipMatch[1]) {
                ipWording = ipMatch[1]
            } else if (countryMatch && countryMatch[1]) {
                ipWording = countryMatch[1]
            }
        }
        if (!publishTime && (text.includes('create_time') || text.includes('create_timestamp'))) {
            const timeMatch = text.match(/create_time:\s*['"](\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})['"]/)
            if (timeMatch && timeMatch[1]) {
                publishTime = timeMatch[1]
            } else {
                const tsMatch = text.match(/var create_time = "(\d+)"/) || text.match(/create_timestamp:\s*['"]?(\d+)['"]?/)
                if (tsMatch && tsMatch[1]) {
                    const d = new Date(Number(tsMatch[1]) * 1000)
                    const yyyy = d.getFullYear()
                    const mm = String(d.getMonth() + 1).padStart(2, '0')
                    const dd = String(d.getDate()).padStart(2, '0')
                    const hh = String(d.getHours()).padStart(2, '0')
                    const min = String(d.getMinutes()).padStart(2, '0')
                    publishTime = `${yyyy}-${mm}-${dd} ${hh}:${min}`
                }
            }
        }
    }

    const contentEl = document.getElementById('js_content')
    let wordCount = 0
    if (contentEl) {
        const rawText = contentEl.innerText || contentEl.textContent || ''
        const chineseCount = (rawText.match(/[\u4e00-\u9fa5]/g) || []).length
        const englishCount = (rawText.match(/[a-zA-Z0-9_-]+/g) || []).length
        wordCount = chineseCount + englishCount
    } else {
        const desc = document.querySelector('meta[property="og:description"]')?.content || ''
        if (desc) {
            const cCount = (desc.match(/[\u4e00-\u9fa5]/g) || []).length
            const eCount = (desc.match(/[a-zA-Z0-9_-]+/g) || []).length
            wordCount = cCount + eCount
        }
    }

    const readTimeMinutes = wordCount > 0 ? Math.max(1, Math.ceil(wordCount / 350)) : 0

    return {
        ip_wording: ipWording,
        publish_time: publishTime,
        word_count: wordCount,
        read_time_minutes: readTimeMinutes
    }
}

function getContent() {
    const safeContent = (v) => {
        return v && typeof v === 'object' && v.content ? decodeWxEscapes(v.content) : ''
    }

    const title = document.querySelector('meta[property="og:title"]')
    const author = document.querySelector('meta[property="og:article:author"]')
    const url = document.querySelector('meta[property="og:url"]')
    const cover_image = document.querySelector('meta[property="og:image"]') || document.querySelector('meta[name="twitter:image"]')
    const description = document.querySelector('meta[property="og:description"]') || document.querySelector('meta[name="description"]')

    const resolvedTitle = safeContent(title) || document.getElementById('activity-name')?.textContent?.trim() || ''
    const resolvedAuthor = safeContent(author) || document.getElementById('js_name')?.textContent?.trim() || ''
    const resolvedUrl = safeContent(url) || window.location.href || ''
    const resolvedCover = safeContent(cover_image)
    const resolvedDesc = safeContent(description)
    const resolvedBiz = getBiz(resolvedUrl)
    const imageList = getPictureList()
    const metaExtra = extractArticleMetadata()

    const pathname = window.location.pathname || ''
    const isArticleUrl = pathname === '/s' || pathname.startsWith('/s/')
    const isArticlePage = Boolean(
        isArticleUrl ||
        resolvedTitle ||
        resolvedCover ||
        document.getElementById('js_content') ||
        document.getElementById('img_swiper')
    )

    const backendArticles = isArticlePage ? [] : extractBackendArticleLinks()

    return {
        is_article_page: isArticlePage,
        title: resolvedTitle,
        author: resolvedAuthor,
        url: resolvedUrl,
        cover_image: resolvedCover,
        description: resolvedDesc,
        biz: resolvedBiz,
        image_list: imageList,
        backend_articles: backendArticles,
        ip_wording: metaExtra.ip_wording,
        publish_time: metaExtra.publish_time,
        word_count: metaExtra.word_count,
        read_time_minutes: metaExtra.read_time_minutes
    }
}

const SKIP_TAGS = new Set([
    'script', 'style', 'noscript', 'svg', 'iframe', 'button',
    'mp-common-profile', 'mp-common-videosnap', 'mp-style-type',
    'mp-miniprogram', 'mp-cps', 'mp-common-product', 'mp-voicemsg'
])

const BLOCK_TAGS = new Set([
    'p', 'section', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'ul', 'ol', 'li', 'blockquote', 'pre', 'figure', 'table', 'hr'
])

function shouldSkipElement(el) {
    const tag = el.tagName.toLowerCase()
    if (SKIP_TAGS.has(tag)) return true
    if (el.id !== 'js_content' && el.style && el.style.display === 'none') return true
    if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return true
    const cls = typeof el.className === 'string' ? el.className : ''
    if (
        cls.includes('code-snippet__line-index') ||
        cls.includes('mp_profile_iframe_wrp') ||
        cls.includes('channels_iframe_wrp') ||
        cls.includes('js_uneditable')
    ) {
        return true
    }
    return false
}

const CODE_LINE_BLOCK_TAGS = new Set(['p', 'div', 'li', 'tr', 'code', 'section'])

function extractCodeText(el) {
    let result = ''
    const children = Array.from(el.childNodes)
    for (let i = 0; i < children.length; i++) {
        const child = children[i]
        if (child.nodeType === Node.TEXT_NODE) {
            result += (child.nodeValue || '').replace(/\u00a0/g, ' ')
        } else if (child.nodeType === Node.ELEMENT_NODE) {
            if (shouldSkipElement(child)) continue
            const tag = child.tagName.toLowerCase()
            if (tag === 'br') {
                result += '\n'
            } else {
                const inner = extractCodeText(child)
                result += inner
                // 当 <pre> 内部使用多个 <code>、<p>、<div> 或 <li> 分行时，确保行与行之间自动换行
                if (CODE_LINE_BLOCK_TAGS.has(tag) && i < children.length - 1) {
                    const hasNextElement = children.slice(i + 1).some(
                        n => (n.nodeType === Node.ELEMENT_NODE && !shouldSkipElement(n)) ||
                             (n.nodeType === Node.TEXT_NODE && (n.nodeValue || '').trim().length > 0)
                    )
                    if (hasNextElement && !result.endsWith('\n')) {
                        result += '\n'
                    }
                }
            }
        }
    }
    return result
}

function getRealImageUrl(imgEl) {
    if (!imgEl) return ''
    const dataSrc = (imgEl.getAttribute('data-src') || '').trim()
    if (dataSrc && !dataSrc.startsWith('data:image/svg+xml')) {
        return dataSrc
    }
    const src = (imgEl.getAttribute('src') || '').trim()
    if (src && !src.startsWith('data:image/svg+xml')) {
        return src
    }
    return ''
}

function convertTableToMarkdown(tableEl, context) {
    const rows = Array.from(tableEl.querySelectorAll('tr'))
    if (rows.length === 0) return ''

    const matrix = rows.map(row => {
        const cells = Array.from(row.querySelectorAll('th, td'))
        return cells.map(cell => childrenToMarkdown(cell, { ...context, inList: true }).replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|'))
    }).filter(r => r.length > 0)

    if (matrix.length === 0) return ''
    const colCount = Math.max(...matrix.map(r => r.length))
    const normalizeRow = r => {
        const padded = r.slice()
        while (padded.length < colCount) padded.push('')
        return `| ${padded.join(' | ')} |`
    }

    const headerLine = normalizeRow(matrix[0])
    const separatorLine = `| ${Array(colCount).fill('---').join(' | ')} |`
    const bodyLines = matrix.slice(1).map(normalizeRow)

    return `\n\n${[headerLine, separatorLine, ...bodyLines].join('\n')}\n\n`
}

function childrenToMarkdown(parentEl, context) {
    let result = ''
    for (const child of parentEl.childNodes) {
        result += nodeToMarkdown(child, context)
    }
    return result
}

function hasBlockChild(el) {
    for (const child of el.children) {
        if (BLOCK_TAGS.has(child.tagName.toLowerCase())) {
            return true
        }
    }
    return false
}

function nodeToMarkdown(node, context = { inPre: false, inList: false, listIndent: 0 }) {
    if (node.nodeType === Node.TEXT_NODE) {
        const val = node.nodeValue || ''
        if (context.inPre) {
            return val.replace(/\u00a0/g, ' ')
        }
        return val.replace(/\u00a0/g, ' ').replace(/[\r\n\t]+/g, ' ')
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
        return ''
    }

    if (shouldSkipElement(node)) {
        return ''
    }

    const tag = node.tagName.toLowerCase()

    if (tag === 'br') {
        return '\n'
    }

    if (tag === 'hr') {
        return '\n\n---\n\n'
    }

    if (tag === 'img') {
        const imgUrl = getRealImageUrl(node)
        if (!imgUrl) return ''
        const alt = (node.getAttribute('alt') || '').trim()
        return `\n\n![${alt}](${imgUrl})\n\n`
    }

    if (tag === 'figure') {
        const img = node.querySelector('img')
        const imgUrl = getRealImageUrl(img)
        if (imgUrl) {
            const figcaption = node.querySelector('figcaption')
            const caption = (figcaption ? figcaption.textContent : (img.getAttribute('alt') || '')).trim()
            return `\n\n![${caption}](${imgUrl})\n\n`
        }
        const inner = childrenToMarkdown(node, context).trim()
        return inner ? `\n\n${inner}\n\n` : ''
    }

    if (/^h[1-6]$/.test(tag)) {
        const level = parseInt(tag.substring(1), 10)
        const inner = childrenToMarkdown(node, context).replace(/\n+/g, ' ').trim()
        if (!inner) return ''
        return `\n\n${'#'.repeat(level)} ${inner}\n\n`
    }

    if (tag === 'pre') {
        const cls = typeof node.className === 'string' ? node.className : ''
        const lang = node.getAttribute('data-lang') || (cls.match(/code-snippet__([a-zA-Z0-9_-]+)/) || [])[1] || ''
        let codeText = extractCodeText(node)
        codeText = codeText.replace(/^\n+/, '').replace(/\n+$/, '')
        return `\n\n\`\`\`${lang}\n${codeText}\n\`\`\`\n\n`
    }

    if (tag === 'code') {
        if (context.inPre) {
            return extractCodeText(node)
        }
        const rawCode = extractCodeText(node)
        const styleAttr = (node.getAttribute('style') || '').toLowerCase()
        const isBlockCode = rawCode.includes('\n') || styleAttr.includes('display: block') || styleAttr.includes('display: -webkit-box')
        if (isBlockCode) {
            const cleanBlock = rawCode.replace(/^\n+/, '').replace(/\n+$/, '')
            return cleanBlock ? `\n\n\`\`\`\n${cleanBlock}\n\`\`\`\n\n` : ''
        }
        const text = rawCode.replace(/\s+/g, ' ').trim()
        if (!text) return ''
        return `\`${text}\``
    }

    if (tag === 'strong' || tag === 'b') {
        const inner = childrenToMarkdown(node, context)
        const trimmed = inner.trim()
        if (!trimmed) return ''
        const lead = /^\s/.test(inner) ? ' ' : ''
        const trail = /\s$/.test(inner) ? ' ' : ''
        return `${lead}**${trimmed}**${trail}`
    }

    if (tag === 'em' || tag === 'i') {
        const inner = childrenToMarkdown(node, context)
        const trimmed = inner.trim()
        if (!trimmed) return ''
        const lead = /^\s/.test(inner) ? ' ' : ''
        const trail = /\s$/.test(inner) ? ' ' : ''
        return `${lead}*${trimmed}*${trail}`
    }

    if (tag === 'del' || tag === 's') {
        const inner = childrenToMarkdown(node, context)
        const trimmed = inner.trim()
        if (!trimmed) return ''
        return `~~${trimmed}~~`
    }

    if (tag === 'a') {
        const href = (node.getAttribute('href') || '').trim()
        const text = childrenToMarkdown(node, context).trim()
        if (!href || href.startsWith('javascript:') || href === '#') {
            return text
        }
        return `[${text || href}](${href})`
    }

    if (tag === 'ul' || tag === 'ol') {
        const isOrdered = tag === 'ol'
        const items = []
        let idx = 1
        for (const child of node.children) {
            if (child.tagName.toLowerCase() !== 'li') continue
            const prefix = '  '.repeat(context.listIndent) + (isOrdered ? `${idx}. ` : '- ')
            idx++
            const itemContent = childrenToMarkdown(child, {
                ...context,
                inList: true,
                listIndent: context.listIndent + 1
            }).trim()
            if (itemContent) {
                items.push(`${prefix}${itemContent}`)
            }
        }
        if (items.length === 0) return ''
        return context.inList ? `\n${items.join('\n')}` : `\n\n${items.join('\n')}\n\n`
    }

    if (tag === 'blockquote') {
        const inner = childrenToMarkdown(node, { ...context, inList: false })
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim()
        if (!inner) return ''
        const quoted = inner
            .split('\n')
            .map(line => (line.trim() ? `> ${line}` : '>'))
            .join('\n')
        return `\n\n${quoted}\n\n`
    }

    if (tag === 'table') {
        return convertTableToMarkdown(node, context)
    }

    if (tag === 'p' || tag === 'section' || tag === 'div') {
        const inner = childrenToMarkdown(node, context)
        if (context.inList && !hasBlockChild(node)) {
            return inner.trim()
        }
        if (hasBlockChild(node)) {
            return inner
        }
        const trimmed = inner.trim()
        return trimmed ? `\n\n${trimmed}\n\n` : ''
    }

    return childrenToMarkdown(node, context)
}

function extractArticleMarkdown() {
    const meta = getContent()
    const contentEl = document.getElementById('js_content') || document.getElementById('js_image_desc')
    let bodyMarkdown = ''

    if (contentEl) {
        bodyMarkdown = childrenToMarkdown(contentEl, { inPre: false, inList: false, listIndent: 0 })
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim()

        if (!bodyMarkdown) {
            bodyMarkdown = (contentEl.innerText || contentEl.textContent || '').trim()
        }
    }

    // 贴图（小绿书）类型兜底：如果页面没有 #js_content，使用描述文本 + 贴图列表拼装 Markdown
    if (!bodyMarkdown && meta.description) {
        bodyMarkdown = meta.description
    }
    if (meta.image_list && meta.image_list.length > 0 && !document.getElementById('js_content')) {
        const imgsMd = meta.image_list.map((u, idx) => `![图片${idx + 1}](${u})`).join('\n\n')
        bodyMarkdown = bodyMarkdown ? `${bodyMarkdown}\n\n${imgsMd}` : imgsMd
    }

    const parts = []
    if (meta.title) {
        parts.push(`# ${meta.title}`)
    }
    if (bodyMarkdown) {
        parts.push(bodyMarkdown)
    }

    return parts.join('\n\n')
}

const RICH_SKIP_TAGS = new Set([
    'script', 'style', 'noscript', 'iframe', 'button',
    'mp-common-profile', 'mp-common-videosnap', 'mp-style-type',
    'mp-miniprogram', 'mp-cps', 'mp-common-product', 'mp-voicemsg'
])

const SEMANTIC_STYLE_TAGS = new Set([
    'blockquote', 'pre', 'code', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'table', 'thead', 'tbody', 'tr', 'th', 'td', 'ul', 'ol', 'li',
    'a', 'hr', 'figure', 'figcaption'
])

function shouldSkipRichElement(el) {
    const tag = el.tagName.toLowerCase()
    if (RICH_SKIP_TAGS.has(tag)) return true
    if (el.id !== 'js_content' && el.style && el.style.display === 'none') return true
    if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return true
    const cls = typeof el.className === 'string' ? el.className : ''
    if (
        cls.includes('code-snippet__line-index') ||
        cls.includes('mp_profile_iframe_wrp') ||
        cls.includes('channels_iframe_wrp') ||
        cls.includes('js_uneditable')
    ) {
        return true
    }
    return false
}

function normalizeHttpUrl(rawUrl) {
    if (!rawUrl) return ''
    const trimmed = rawUrl.trim()
    if (trimmed.startsWith('//')) {
        return 'https:' + trimmed
    }
    return trimmed
}

function inlineEssentialStyles(liveEl, cloneEl, parentComputed) {
    if (!liveEl || !cloneEl || !window.getComputedStyle) return null
    const computed = window.getComputedStyle(liveEl)
    const tag = liveEl.tagName.toLowerCase()
    const hasClass = typeof liveEl.className === 'string' && liveEl.className.trim().length > 0

    // 修复微信文章默认隐藏的动画或容器属性
    if (cloneEl.style.visibility === 'hidden') {
        cloneEl.style.visibility = 'visible'
    }
    if (cloneEl.style.opacity === '0') {
        cloneEl.style.opacity = '1'
    }

    // 恢复懒加载背景图
    const backSrc = normalizeHttpUrl(liveEl.getAttribute('data-backsrc') || '')
    if (backSrc && !cloneEl.style.backgroundImage) {
        cloneEl.style.backgroundImage = `url("${backSrc}")`
    }

    // 仅对语义标签或带有样式类名的节点补充计算样式，避免无意义的内联属性膨胀
    if (!SEMANTIC_STYLE_TAGS.has(tag) && !hasClass) {
        return computed
    }

    const setIfMissing = (prop, cssVal, ignoreValues = []) => {
        if (!cssVal || ignoreValues.includes(cssVal)) return
        if (!cloneEl.style[prop]) {
            cloneEl.style[prop] = cssVal
        }
    }

    if (!parentComputed || computed.color !== parentComputed.color) {
        setIfMissing('color', computed.color)
    }
    setIfMissing('backgroundColor', computed.backgroundColor, ['rgba(0, 0, 0, 0)', 'transparent'])

    if (!parentComputed || computed.fontSize !== parentComputed.fontSize) {
        setIfMissing('fontSize', computed.fontSize)
    }
    if (!parentComputed || computed.fontWeight !== parentComputed.fontWeight) {
        setIfMissing('fontWeight', computed.fontWeight, ['400', 'normal'])
    }
    if (computed.fontStyle && computed.fontStyle !== 'normal') {
        setIfMissing('fontStyle', computed.fontStyle)
    }
    if (tag === 'pre' || tag === 'code') {
        setIfMissing('fontFamily', computed.fontFamily || 'Consolas, Menlo, Monaco, monospace')
    }
    if (!parentComputed || computed.lineHeight !== parentComputed.lineHeight) {
        setIfMissing('lineHeight', computed.lineHeight, ['normal'])
    }
    if (!parentComputed || computed.letterSpacing !== parentComputed.letterSpacing) {
        setIfMissing('letterSpacing', computed.letterSpacing, ['normal', '0px'])
    }
    if (computed.textAlign && !['start', 'left'].includes(computed.textAlign)) {
        setIfMissing('textAlign', computed.textAlign)
    }

    if (SEMANTIC_STYLE_TAGS.has(tag) || (hasClass && liveEl.className.includes('code-snippet'))) {
        setIfMissing('padding', computed.padding, ['0px'])
        setIfMissing('margin', computed.margin, ['0px'])
        setIfMissing('borderRadius', computed.borderRadius, ['0px'])

        if (computed.borderLeftWidth && computed.borderLeftWidth !== '0px' && computed.borderLeftStyle !== 'none') {
            setIfMissing('borderLeft', `${computed.borderLeftWidth} ${computed.borderLeftStyle} ${computed.borderLeftColor}`)
        }
        if (tag === 'table' || tag === 'th' || tag === 'td') {
            setIfMissing('borderCollapse', computed.borderCollapse)
            if (computed.borderTopWidth && computed.borderTopWidth !== '0px' && computed.borderTopStyle !== 'none') {
                setIfMissing('border', `${computed.borderTopWidth} ${computed.borderTopStyle} ${computed.borderTopColor}`)
            }
        }
    }

    return computed
}

function cleanAndInlineRichTree(liveEl, cloneEl, parentComputed = null) {
    const currentComputed = inlineEssentialStyles(liveEl, cloneEl, parentComputed)
    const tag = liveEl.tagName.toLowerCase()

    if (tag === 'img') {
        const realUrl = normalizeHttpUrl(getRealImageUrl(liveEl))
        if (!realUrl) {
            cloneEl.remove()
            return
        }
        cloneEl.setAttribute('src', realUrl)
        cloneEl.setAttribute('data-src', realUrl)
        cloneEl.classList.remove('img_loading', '__bg_gif')
        cloneEl.style.visibility = 'visible'
        cloneEl.style.opacity = '1'
        cloneEl.style.maxWidth = '100%'
        cloneEl.style.height = 'auto'
        return
    }

    if (tag === 'pre') {
        cloneEl.style.overflowX = 'auto'
        if (!cloneEl.style.borderRadius) cloneEl.style.borderRadius = '6px'
    }

    const liveChildren = Array.from(liveEl.childNodes)
    const cloneChildren = Array.from(cloneEl.childNodes)

    for (let i = 0; i < liveChildren.length; i++) {
        const liveChild = liveChildren[i]
        const cloneChild = cloneChildren[i]
        if (!cloneChild) continue

        if (liveChild.nodeType === Node.ELEMENT_NODE) {
            if (shouldSkipRichElement(liveChild)) {
                cloneChild.remove()
                continue
            }
            cleanAndInlineRichTree(liveChild, cloneChild, currentComputed)
        }
    }

    // 针对微信代码块内多行 <code> 标签粘连或 mdnice 的 display: -webkit-box 截断问题，确保代码块完整展示全部行
    if (tag === 'pre') {
        const codeChildren = Array.from(cloneEl.querySelectorAll('code'))
        if (codeChildren.length >= 1) {
            codeChildren.forEach((codeEl) => {
                codeEl.style.display = 'block'
                codeEl.style.whiteSpace = 'pre'
                codeEl.style.overflowX = 'auto'
            })
        }
    }
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

function extractArticleRichHtml() {
    const meta = getContent()
    const contentEl = document.getElementById('js_content')

    if (contentEl) {
        const cloneRoot = contentEl.cloneNode(true)
        cleanAndInlineRichTree(contentEl, cloneRoot, null)

        const rootComputed = window.getComputedStyle ? window.getComputedStyle(contentEl) : null
        const fontFamily = (rootComputed && rootComputed.fontFamily) || '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
        const fontSize = (rootComputed && rootComputed.fontSize) || '16px'
        const lineHeight = (rootComputed && rootComputed.lineHeight && rootComputed.lineHeight !== 'normal') ? rootComputed.lineHeight : '1.75'
        const color = (rootComputed && rootComputed.color) || '#333333'
        const letterSpacing = (rootComputed && rootComputed.letterSpacing && rootComputed.letterSpacing !== 'normal') ? rootComputed.letterSpacing : '0.5px'

        const wrapperStyle = [
            `font-family: ${fontFamily}`,
            `font-size: ${fontSize}`,
            `line-height: ${lineHeight}`,
            `color: ${color}`,
            `letter-spacing: ${letterSpacing}`,
            'word-wrap: break-word',
            'visibility: visible',
            'opacity: 1'
        ].join('; ')

        const html = `<section class="mp-vx-rich-content" style="${escapeHtml(wrapperStyle)}">${cloneRoot.innerHTML}</section>`
        const plainText = (cloneRoot.innerText || cloneRoot.textContent || '').trim()
        return { html, plainText }
    }

    // 贴图（小绿书）模式兜底：生成带排版与高清大图的富文本 HTML
    const blocks = []
    if (meta.title) {
        blocks.push(`<h2 style="font-size: 20px; font-weight: 700; color: #111827; margin: 0 0 12px;">${escapeHtml(meta.title)}</h2>`)
    }
    if (meta.description) {
        const descHtml = escapeHtml(meta.description).replace(/\n/g, '<br/>')
        blocks.push(`<p style="font-size: 15px; line-height: 1.75; color: #374151; margin: 0 0 16px;">${descHtml}</p>`)
    }
    if (Array.isArray(meta.image_list) && meta.image_list.length > 0) {
        meta.image_list.forEach((imgUrl, idx) => {
            const safeUrl = escapeHtml(normalizeHttpUrl(imgUrl))
            blocks.push(`<p style="margin: 12px 0; text-align: center;"><img src="${safeUrl}" data-src="${safeUrl}" alt="图片 ${idx + 1}" style="max-width: 100%; height: auto; border-radius: 6px;" /></p>`)
        })
    }

    const html = `<section class="mp-vx-rich-content" style="font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 16px; line-height: 1.75; color: #333333;">${blocks.join('')}</section>`
    const plainText = [meta.title, meta.description].filter(Boolean).join('\n\n')
    return { html, plainText }
}

if (window.__mpVxInsightMessageHandler && chrome.runtime && chrome.runtime.onMessage) {
    try {
        chrome.runtime.onMessage.removeListener(window.__mpVxInsightMessageHandler)
    } catch (e) {
        console.debug("MP-VX-Insight ==> remove old listener warning:", e)
    }
}

window.__mpVxInsightMessageHandler = (message, sender, sendResponse) => {
    console.log("MP-VX-Insight ==> content.js ==> receive from popup2content msg -> ", message)
    let req = {
        type: "content2popup",
        version: "2.4"
    }

    if ("initData" === message.action) {
        const fetchData = getContent()
        console.log("MP-VX-Insight ==> 微信小助手获取到的数据：", fetchData)
        req.action = "afterFetchData"
        req.params = fetchData
        req.info = "抓取了页面上的数据"

        chrome.runtime.sendMessage(req, res => {
            if (chrome.runtime.lastError) {
                console.debug("MP-VX-Insight ==> content2popup message warning: ", chrome.runtime.lastError.message)
            } else {
                console.log("MP-VX-Insight ==> content2popup then res -> ", res)
            }
        })
    } else if ("pickArticleContent" === message.action) {
        const markdown = extractArticleMarkdown()
        req.action = "afterPickArticleContent"
        req.params = { markdown }
        req.info = "提取了页面上的文章 Markdown 内容"
    } else if ("pickRichArticleContent" === message.action) {
        const richData = extractArticleRichHtml()
        req.action = "afterPickRichArticleContent"
        req.params = richData
        req.info = "提取了页面上的带样式富文本内容"
    }

    sendResponse(req)
}

chrome.runtime.onMessage.addListener(window.__mpVxInsightMessageHandler)
