console.log("MP-VX-Insight ==> loading popup.js")
const alertCVMSG = "✅ 已复制到剪贴板，可直接粘贴使用！"
const DEMO_ARTICLE_URL = "https://mp.weixin.qq.com/s?__biz=MzIzMDE2MzA3NQ==&mid=2649473678&idx=1&sn=717ffcbdc8c6243680e4315b677bd365&chksm=f0a8f562c7df7c7417ac9c6b713ee051cc10d73414390147189fabc3cb0c26b1f8782d247b14&token=2003546410&lang=zh_CN#rd"
let currentCoverImageUrl = ""
let currentImageList = []
let selectedImageIdx = 0
let toastTimer = null
let detectedWxTab = null
let currentArticleData = null
let isZipPackaging = false

function makeCrcTable() {
    const table = new Uint32Array(256)
    for (let i = 0; i < 256; i++) {
        let c = i
        for (let k = 0; k < 8; k++) {
            c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1)
        }
        table[i] = c >>> 0
    }
    return table
}
const crcTable = makeCrcTable()

function crc32(uint8Array) {
    let crc = 0xFFFFFFFF
    for (let i = 0; i < uint8Array.length; i++) {
        crc = (crc >>> 8) ^ crcTable[(crc ^ uint8Array[i]) & 0xFF]
    }
    return (crc ^ 0xFFFFFFFF) >>> 0
}

function createStoreZipBlob(files) {
    const encoder = new TextEncoder()
    const parts = []
    const cdHeaders = []
    let offset = 0

    const now = new Date()
    const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF
    const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF

    for (const file of files) {
        const nameBytes = encoder.encode(file.name)
        const dataBytes = file.data instanceof Uint8Array ? file.data : new Uint8Array(file.data)
        const crc = crc32(dataBytes)
        const size = dataBytes.length

        const localHeader = new Uint8Array(30 + nameBytes.length)
        const lv = new DataView(localHeader.buffer)
        lv.setUint32(0, 0x04034b50, true)
        lv.setUint16(4, 20, true)
        lv.setUint16(6, 0x0800, true)
        lv.setUint16(8, 0, true)
        lv.setUint16(10, dosTime, true)
        lv.setUint16(12, dosDate, true)
        lv.setUint32(14, crc, true)
        lv.setUint32(18, size, true)
        lv.setUint32(22, size, true)
        lv.setUint16(26, nameBytes.length, true)
        lv.setUint16(28, 0, true)
        localHeader.set(nameBytes, 30)

        parts.push(localHeader, dataBytes)

        const cdHeader = new Uint8Array(46 + nameBytes.length)
        const cv = new DataView(cdHeader.buffer)
        cv.setUint32(0, 0x02014b50, true)
        cv.setUint16(4, 20, true)
        cv.setUint16(6, 20, true)
        cv.setUint16(8, 0x0800, true)
        cv.setUint16(10, 0, true)
        cv.setUint16(12, dosTime, true)
        cv.setUint16(14, dosDate, true)
        cv.setUint32(16, crc, true)
        cv.setUint32(20, size, true)
        cv.setUint32(24, size, true)
        cv.setUint16(28, nameBytes.length, true)
        cv.setUint16(30, 0, true)
        cv.setUint16(32, 0, true)
        cv.setUint16(34, 0, true)
        cv.setUint16(36, 0, true)
        cv.setUint32(38, 0, true)
        cv.setUint32(42, offset, true)
        cdHeader.set(nameBytes, 46)

        cdHeaders.push(cdHeader)
        offset += localHeader.length + size
    }

    const cdOffset = offset
    let cdSize = 0
    for (const h of cdHeaders) {
        cdSize += h.length
        parts.push(h)
    }

    const eocd = new Uint8Array(22)
    const ev = new DataView(eocd.buffer)
    ev.setUint32(0, 0x06054b50, true)
    ev.setUint16(4, 0, true)
    ev.setUint16(6, 0, true)
    ev.setUint16(8, files.length, true)
    ev.setUint16(10, files.length, true)
    ev.setUint32(12, cdSize, true)
    ev.setUint32(16, cdOffset, true)
    ev.setUint16(20, 0, true)
    parts.push(eocd)

    return new Blob(parts, { type: "application/zip" })
}

function openDemoArticle() {
    if (chrome.tabs && chrome.tabs.create) {
        chrome.tabs.create({ url: DEMO_ARTICLE_URL })
    } else {
        window.open(DEMO_ARTICLE_URL, "_blank")
    }
}

function switchToWxTab() {
    if (!detectedWxTab || typeof detectedWxTab.id !== "number") return
    chrome.tabs.update(detectedWxTab.id, { active: true }, () => {
        if (detectedWxTab.windowId) {
            chrome.windows?.update?.(detectedWxTab.windowId, { focused: true })
        }
        window.close()
    })
}

function showGuideView(options = {}) {
    const { isMpBackend = false, backendArticles = [] } = options
    const guideView = document.getElementById("guideView")
    const articleView = document.getElementById("articleView")
    const refreshBtn = document.getElementById("noticeTitle")
    if (guideView) guideView.style.display = "flex"
    if (articleView) articleView.style.display = "none"
    if (refreshBtn) refreshBtn.style.display = "none"

    const badgeTextEl = document.getElementById("guideBadgeText")
    const titleTextEl = document.getElementById("guideTitleText")
    const descTextEl = document.getElementById("guideDescText")
    const backendBoxEl = document.getElementById("backendArticleBox")
    const backendListEl = document.getElementById("backendArticleList")
    const featuresEl = document.getElementById("guideFeatures")

    if (isMpBackend) {
        if (badgeTextEl) badgeTextEl.textContent = "当前位于微信公众号后台（非单篇文章页）"
        if (titleTextEl) titleTextEl.textContent = "请进入任意单篇文章详情页后使用"
        if (descTextEl) {
            descTextEl.innerHTML = "您当前在公众号后台管理页，请点击任意文章进入详情页（<code>mp.weixin.qq.com/s/...</code>）后再打开本扩展。"
        }
    }

    if (backendBoxEl && backendListEl && Array.isArray(backendArticles) && backendArticles.length > 0) {
        backendListEl.innerHTML = ""
        backendArticles.slice(0, 4).forEach((item) => {
            const a = document.createElement("a")
            a.className = "backendArticleItem"
            a.href = item.url
            a.target = "_blank"
            a.title = item.title

            const spanTitle = document.createElement("span")
            spanTitle.className = "backendArticleTitle"
            spanTitle.textContent = item.title

            const spanArrow = document.createElement("span")
            spanArrow.className = "backendArticleArrow"
            spanArrow.textContent = "打开 ↗"

            a.appendChild(spanTitle)
            a.appendChild(spanArrow)
            backendListEl.appendChild(a)
        })
        backendBoxEl.style.display = "block"
        if (featuresEl) featuresEl.style.display = "none"
    } else {
        if (backendBoxEl) backendBoxEl.style.display = "none"
        if (featuresEl) featuresEl.style.display = "flex"
    }

    if (chrome.tabs && chrome.tabs.query) {
        chrome.tabs.query({ url: "*://mp.weixin.qq.com/s*" }, (wxTabs) => {
            if (Array.isArray(wxTabs) && wxTabs.length > 0) {
                detectedWxTab = wxTabs[0]
                const switchBtn = document.getElementById("switchWxTabBtn")
                const switchText = document.getElementById("switchWxTabText")
                if (switchBtn && switchText) {
                    const rawTitle = (detectedWxTab.title || "公众号文章").trim()
                    const shortTitle = rawTitle.length > 14 ? rawTitle.substring(0, 14) + "…" : rawTitle
                    switchText.textContent = `切换到已打开的「${shortTitle}」`
                    switchBtn.style.display = "inline-flex"
                }
            }
        })
    }
}

function showToast(message, isError = false) {
    const toastEl = document.getElementById("toast")
    if (!toastEl) {
        alert(message)
        return
    }
    toastEl.textContent = message
    toastEl.classList.toggle("error", Boolean(isError))
    toastEl.classList.add("show")

    if (toastTimer) {
        clearTimeout(toastTimer)
    }
    toastTimer = setTimeout(() => {
        toastEl.classList.remove("show")
    }, 2200)
}

function getUriParams(url) {
    const params = {}
    if (!url) {
        return params
    }
    const cleanUrl = url.split("#")[0]
    const queryString = cleanUrl.split("?")[1]
    const bizPrefix = "__biz"

    if (queryString) {
        const keyValuePairs = queryString.split("&")
        keyValuePairs.forEach(keyValue => {
            let [key, value] = keyValue.split("=")
            if (keyValue.startsWith(bizPrefix)) {
                key = bizPrefix
                value = keyValue.substring(bizPrefix.length + 1)
            }
            if (key) {
                params[key] = decodeURIComponent(value || "")
            }
        })
    }

    return params
}

function getValidCoverImageUrl() {
    if (currentCoverImageUrl && !currentCoverImageUrl.endsWith("icon128.png")) {
        return currentCoverImageUrl
    }
    const imageUrl = document.getElementById("articleCoverImage").src
    if (!imageUrl || imageUrl.endsWith("icon128.png")) {
        return ""
    }
    return imageUrl
}

function getSelectedGalleryImageUrl() {
    if (!Array.isArray(currentImageList) || currentImageList.length === 0) {
        return ""
    }
    return currentImageList[selectedImageIdx] || currentImageList[0] || ""
}

function getImageExtension(url, blobType) {
    if (url) {
        const fmtMatch = url.match(/[?&]wx_fmt=([a-zA-Z0-9]+)/)
        if (fmtMatch && fmtMatch[1]) {
            const fmt = fmtMatch[1].toLowerCase()
            return fmt === "jpeg" ? "jpg" : fmt
        }
    }
    if (blobType && blobType.startsWith("image/")) {
        const sub = blobType.split("/")[1].split(";")[0].toLowerCase()
        return sub === "jpeg" ? "jpg" : sub
    }
    return "png"
}

async function triggerBlobDownload(imageUrl, filenamePrefix) {
    const response = await fetch(imageUrl)
    if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
    }
    const blob = await response.blob()
    const ext = getImageExtension(imageUrl, blob.type)
    const blobUrl = window.URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = blobUrl
    a.download = `${filenamePrefix}.${ext}`
    document.body.appendChild(a)
    a.click()
    // 下载完成后，从文档中移除创建的链接元素
    document.body.removeChild(a)
    // 释放之前通过 createObjectURL 创建的 URL 关联的 Blob 对象所占用的内存
    window.URL.revokeObjectURL(blobUrl)
}

function toggleLoading(button) {
    button.disabled = !button.disabled // 切换按钮禁用状态
    button.classList.toggle("loading") // 切换加载状态样式

    const spinner = button.querySelector(".spinner") || document.createElement("div")
    if (!button.contains(spinner)) {
        spinner.classList.add("spinner")
        button.appendChild(spinner)
    } else {
        button.removeChild(spinner)
    }
}

function copyImageUrl() {
    const imageUrl = getValidCoverImageUrl()
    if (!imageUrl) {
        showToast("未获取到封面链接，请点击右上角刷新数据", true)
        return
    }

    navigator.clipboard.writeText(imageUrl).then(() => {
        showToast(alertCVMSG)
        console.log("MP-VX-Insight ==> Image URL copied to clipboard: " + imageUrl)
    }).catch(err => {
        console.error("MP-VX-Insight ==> Failed to copy: ", err)
        showToast("复制失败：" + (err.message || err), true)
    })
}

function openImageUrl() {
    const imageUrl = getValidCoverImageUrl()
    if (!imageUrl) {
        showToast("未获取到封面链接，请点击右上角刷新数据", true)
        return
    }

    window.open(imageUrl)
}

function downloadCoverImage() {
    const imageUrl = getValidCoverImageUrl()
    if (!imageUrl) {
        showToast("未获取到封面链接，请点击右上角刷新数据", true)
        return
    }

    const downloadCoverImageBtn = document.getElementById("downloadCoverImage")
    toggleLoading(downloadCoverImageBtn)

    triggerBlobDownload(imageUrl, "cover_image")
        .then(() => {
            showToast("✅ 封面下载已开始")
        })
        .catch(err => {
            console.error("MP-VX-Insight ==> downloadCoverImage Error: ", err)
            showToast("下载封面失败", true)
        })
        .finally(() => {
            toggleLoading(downloadCoverImageBtn)
        })
}

function copyAllImagesUrl() {
    if (!currentImageList || currentImageList.length === 0) {
        showToast("当前页面未检测到贴图列表", true)
        return
    }

    const text = currentImageList.join("\n")
    navigator.clipboard.writeText(text).then(() => {
        showToast(`✅ 已复制全部 ${currentImageList.length} 张图片地址！`)
        console.log("MP-VX-Insight ==> All image URLs copied to clipboard:", currentImageList.length)
    }).catch(err => {
        console.error("MP-VX-Insight ==> Failed to copy all image URLs: ", err)
        showToast("复制图片地址失败", true)
    })
}

async function downloadAllImages() {
    if (isZipPackaging) {
        showToast("⏳ 正在打包下载中，请稍候...", false)
        return
    }
    if (!currentImageList || currentImageList.length === 0) {
        showToast("当前页面未检测到贴图列表", true)
        return
    }

    const downloadAllBtn = document.getElementById("downloadAllImages")
    if (!downloadAllBtn) return

    const originalHtml = downloadAllBtn.innerHTML
    isZipPackaging = true
    downloadAllBtn.disabled = true
    downloadAllBtn.classList.add("packaging")

    const total = currentImageList.length
    let completedCount = 0

    const updateBtnProgress = (text) => {
        downloadAllBtn.innerHTML = `
            <svg class="spinnerIcon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <line x1="12" y1="2" x2="12" y2="6"></line>
                <line x1="12" y1="18" x2="12" y2="22"></line>
                <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
                <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
                <line x1="2" y1="12" x2="6" y2="12"></line>
                <line x1="18" y1="12" x2="22" y2="12"></line>
                <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
                <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
            </svg>
            <span>${text}</span>
        `
    }

    updateBtnProgress(`准备打包 (0/${total})...`)
    showToast(`📦 开始打包下载全部 ${total} 张图片...`)

    try {
        const fetchTasks = currentImageList.map(async (imgUrl, index) => {
            const res = await fetch(imgUrl)
            if (!res.ok) {
                throw new Error(`第 ${index + 1} 张图片下载失败 (HTTP ${res.status})`)
            }
            const blob = await res.blob()
            const ext = getImageExtension(imgUrl, blob.type)
            const arrayBuffer = await blob.arrayBuffer()
            completedCount++
            updateBtnProgress(`正在打包 (${completedCount}/${total})...`)
            const numPad = String(index + 1).padStart(2, "0")
            return {
                name: `image_${numPad}.${ext}`,
                data: new Uint8Array(arrayBuffer)
            }
        })

        const zipFiles = await Promise.all(fetchTasks)
        updateBtnProgress("正在压缩 .zip...")
        const zipBlob = createStoreZipBlob(zipFiles)

        const rawTitle = (document.getElementById("titleContent")?.textContent || "").trim()
        const cleanTitle = rawTitle && rawTitle !== "-"
            ? rawTitle.replace(/[\\/:*?"<>|\r\n]+/g, "_").trim()
            : "wechat_images"
        const zipFilename = `${cleanTitle}_贴图图集.zip`

        const blobUrl = window.URL.createObjectURL(zipBlob)
        const a = document.createElement("a")
        a.href = blobUrl
        a.download = zipFilename
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        window.URL.revokeObjectURL(blobUrl)

        updateBtnProgress("✅ 下载已启动")
        showToast(`✅ 图集压缩包已生成并开始下载！共 ${zipFiles.length} 张`)
        await new Promise(r => setTimeout(r, 1200))
    } catch (err) {
        console.error("MP-VX-Insight ==> downloadAllImages Error: ", err)
        showToast("打包下载失败：" + (err.message || err), true)
    } finally {
        isZipPackaging = false
        downloadAllBtn.disabled = false
        downloadAllBtn.classList.remove("packaging")
        downloadAllBtn.innerHTML = originalHtml
    }
}

function copyArticleHistoryUrl() {
    const articleUrlEl = document.getElementById("articleUrlContent")
    const articleUrl = articleUrlEl.textContent
    if (!articleUrl) {
        showToast("未获取到文章地址，请点击刷新数据", true)
        return
    }

    const params = getUriParams(articleUrl)
    const biz = articleUrlEl.dataset.biz || params.__biz
    if (!biz) {
        showToast("未能提取到当前公众号的 __biz 参数", true)
        return
    }

    // https://mp.weixin.qq.com/mp/profile_ext?action=home&__biz=MzIzMDE2MzA3NQ==
    const historyUrl = `https://mp.weixin.qq.com/mp/profile_ext?action=home&__biz=${encodeURIComponent(biz)}`

    navigator.clipboard.writeText(historyUrl).then(() => {
        showToast("✅ 已复制「历史文章列表」链接！请在微信中打开浏览")
        console.log("MP-VX-Insight ==> VX Home URL copied to clipboard: " + historyUrl)
    }).catch(err => {
        console.error("MP-VX-Insight ==> Failed to copy: ", err)
        showToast("复制失败", true)
    })
}

function noticeTitle() {
    initializeData(() => {
        if (!getValidCoverImageUrl()) {
            showToast("请先刷新当前浏览器页面后再打开插件", true)
        } else {
            showToast("✅ 页面数据已刷新")
        }
    })
}

function decodeText(str) {
    if (!str) return ""
    return String(str)
        .replace(/\\x26amp;/gi, "&")
        .replace(/\\x26quot;/gi, '"')
        .replace(/\\x26gt;/gi, ">")
        .replace(/\\x26lt;/gi, "<")
        .replace(/\\x26/gi, "&")
        .replace(/\\x0a/gi, "\n")
        .replace(/\\x22/gi, '"')
        .replace(/\\x27/gi, "'")
        .replace(/&amp;/gi, "&")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&nbsp;/gi, " ")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/?[a-zA-Z][^>]*>/g, "")
        .trim()
}

function renderImageList(imageList) {
    // 只有当存在多张图片（如微信贴图/小绿书）时才展示“贴图图集”，单张封面图无需重复展示
    currentImageList = Array.isArray(imageList) && imageList.length > 1 ? imageList : []
    selectedImageIdx = 0
    const container = document.getElementById("imageListContainer")
    const coverCard = document.getElementById("coverImgContainer")
    const countEl = document.getElementById("imageListCount")
    const thumbListEl = document.getElementById("imageThumbList")

    if (!container || !countEl || !thumbListEl) return

    thumbListEl.innerHTML = ""
    if (currentImageList.length === 0) {
        container.style.display = "none"
        if (coverCard) coverCard.classList.remove("hasGallery")
        countEl.textContent = "0"
        return
    }

    container.style.display = "block"
    if (coverCard) coverCard.classList.add("hasGallery")
    countEl.textContent = String(currentImageList.length)

    currentImageList.forEach((imgUrl, index) => {
        const item = document.createElement("div")
        item.className = index === 0 ? "thumbItem active" : "thumbItem"
        item.title = `第 ${index + 1} 张贴图（单击选中，双击直接在新标签页打开原图）`

        const img = document.createElement("img")
        img.src = imgUrl
        img.alt = `图片 ${index + 1}`

        const badge = document.createElement("span")
        badge.className = "thumbIndex"
        badge.textContent = String(index + 1)

        item.appendChild(img)
        item.appendChild(badge)

        item.addEventListener("click", () => {
            selectedImageIdx = index
            Array.from(thumbListEl.children).forEach(child => child.classList.remove("active"))
            item.classList.add("active")
        })

        item.addEventListener("dblclick", () => {
            window.open(imgUrl)
        })

        thumbListEl.appendChild(item)
    })
}

function coverData(data) {
    if (!data) return
    currentArticleData = data

    const isEmptyPlaceholder = !data.cover_image && !data.author && !data.description
    if (data.is_article_page === false || isEmptyPlaceholder) {
        showGuideView({
            isMpBackend: true,
            backendArticles: data.backend_articles || []
        })
        return
    }
    if (data.cover_image) {
        currentCoverImageUrl = data.cover_image
        document.getElementById("articleCoverImage").src = data.cover_image
    }
    const cleanTitle = decodeText(data.title) || "-"
    const cleanAuthor = decodeText(data.author) || "-"
    const cleanDesc = decodeText(data.description) || "-"

    const titleEl = document.getElementById("titleContent")
    const descEl = document.getElementById("descriptionContent")
    titleEl.textContent = cleanTitle
    titleEl.title = cleanTitle
    document.getElementById("authorContent").textContent = cleanAuthor
    descEl.textContent = cleanDesc
    descEl.title = cleanDesc
    const articleUrlEl = document.getElementById("articleUrlContent")
    articleUrlEl.textContent = data.url || ""
    articleUrlEl.dataset.biz = data.biz || ""

    // 渲染文章元数据看板（发布时间、IP属地、字数统计、预估阅读时长）
    const dateChip = document.getElementById("metricDateChip")
    const dateContent = document.getElementById("metricDateContent")
    if (data.publish_time && dateChip && dateContent) {
        const shortDate = data.publish_time.replace(/^\d{4}-/, '').trim()
        dateContent.textContent = shortDate
        dateChip.title = `文章公开发布时间: ${data.publish_time}`
        dateChip.style.display = "inline-flex"
    } else if (dateChip) {
        dateChip.style.display = "none"
    }

    const ipChip = document.getElementById("metricIpChip")
    const ipContent = document.getElementById("metricIpContent")
    if (data.ip_wording && ipChip && ipContent) {
        const cleanIp = data.ip_wording.replace(/^IP\s*属地[:：]\s*/i, '').trim()
        ipContent.textContent = cleanIp
        ipChip.title = `微信官方公示发文 IP 属地: ${cleanIp}`
        ipChip.style.display = "inline-flex"
    } else if (ipChip) {
        ipChip.style.display = "none"
    }

    const wordsChip = document.getElementById("metricWordsChip")
    const wordsContent = document.getElementById("metricWordsContent")
    if (data.word_count && data.word_count > 0 && wordsChip && wordsContent) {
        wordsContent.textContent = `约 ${Number(data.word_count).toLocaleString()} 字`
        wordsChip.title = `文章正文字数统计: 约 ${Number(data.word_count).toLocaleString()} 字`
        wordsChip.style.display = "inline-flex"
    } else if (wordsChip) {
        wordsChip.style.display = "none"
    }

    const timeChip = document.getElementById("metricTimeChip")
    const timeContent = document.getElementById("metricTimeContent")
    if (data.read_time_minutes && data.read_time_minutes > 0 && timeChip && timeContent) {
        timeContent.textContent = `约 ${data.read_time_minutes} 分钟`
        timeChip.title = `按均速预估阅读时长: 约 ${data.read_time_minutes} 分钟`
        timeChip.style.display = "inline-flex"
    } else if (timeChip) {
        timeChip.style.display = "none"
    }

    renderImageList(data.image_list)
}

function sendMessageToActiveTab(req, callback) {
    chrome.tabs.query({
        active: true,
        currentWindow: true
    }, (tabs) => {
        if (!tabs || tabs.length === 0) {
            if (typeof callback === "function") callback(null, new Error("未找到当前活动的标签页"))
            return
        }
        const tab = tabs[0]
        const currentUrl = tab.url
        if (!currentUrl) {
            showGuideView()
            if (typeof callback === "function") callback(null, new Error("无法获取当前页面地址"))
            return
        }
        let isWeixinMp = false
        let isMpArticlePath = false
        try {
            const parsedUrl = new URL(currentUrl)
            isWeixinMp = "mp.weixin.qq.com" === parsedUrl.hostname
            isMpArticlePath = isWeixinMp && (
                parsedUrl.pathname === "/s" ||
                parsedUrl.pathname.startsWith("/s/")
            )
        } catch (e) {
            isWeixinMp = false
        }
        if (!isWeixinMp) {
            showGuideView()
            return
        }
        if (!isMpArticlePath) {
            // 先立即展示公众号后台引导视图，再尝试从页面提取已发表文章列表快捷入口
            showGuideView({ isMpBackend: true })
        }

        const injectAndRetry = (reason) => {
            console.warn("MP-VX-Insight ==> 正在注入最新 content.js: ", reason)
            chrome.scripting.executeScript({
                target: { tabId: tab.id },
                files: ["content.js"]
            }, () => {
                if (chrome.runtime.lastError) {
                    const err = new Error(chrome.runtime.lastError.message)
                    console.error("MP-VX-Insight ==> 动态注入 content.js 失败: ", err)
                    if (typeof callback === "function") callback(null, err)
                    return
                }
                chrome.tabs.sendMessage(tab.id, req, retryRes => {
                    console.log("MP-VX-Insight ==> retry popup2content then res -> ", retryRes)
                    if (typeof callback === "function") callback(retryRes, null)
                })
            })
        }

        chrome.tabs.sendMessage(tab.id, req, res => {
            if (chrome.runtime.lastError) {
                injectAndRetry(chrome.runtime.lastError.message)
                return
            }
            if (!res || !res.action) {
                injectAndRetry("页面存在旧版 content.js，自动热更新")
                return
            }
            console.log("MP-VX-Insight ==> popup2content then res -> ", res)
            if (typeof callback === "function") callback(res, null)
        })
    })
}

function getSafeArticleFilename(ext) {
    const rawTitle = (document.getElementById("titleContent")?.textContent || "").trim()
    const cleanTitle = rawTitle && rawTitle !== "-"
        ? rawTitle.replace(/[\\/:*?"<>|\r\n]+/g, "_").trim()
        : "wechat_article"
    return `${cleanTitle}.${ext}`
}

function triggerTextFileDownload(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType })
    const blobUrl = window.URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = blobUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(blobUrl)
}

async function fetchArticleMarkdownText() {
    // 1. 优先直接从当前已打开的公众号页面 DOM 中提取并转换为 Markdown（速度极快，且不受微信反爬验证拦截）
    const localMarkdown = await new Promise((resolve) => {
        sendMessageToActiveTab({
            type: "popup2content",
            action: "pickArticleContent",
            info: "直接从页面 DOM 提取文章 Markdown 内容"
        }, (res) => {
            if (res && res.params && res.params.markdown) {
                resolve(res.params.markdown)
            } else {
                resolve("")
            }
        })
    })

    if (localMarkdown) {
        return localMarkdown
    }

    // 2. 兜底方案：通过 r.jina.ai 远程解析
    const articleUrl = document.getElementById("articleUrlContent").textContent
    if (!articleUrl) {
        throw new Error("未获取到文章地址，请先刷新数据")
    }

    const url = "https://r.jina.ai/" + articleUrl
    const response = await fetch(url, {
        method: "GET",
        headers: {
            "Content-Type": "text/plain; charset=utf-8"
        }
    })

    if (!response.ok) {
        throw new Error("网络请求失败，无法提取内容")
    }
    const text = await response.text()
    if (!text || text.includes("wappoc_appmsgcaptcha") || text.includes("当前环境异常，完成验证后即可继续访问")) {
        throw new Error("未能提取到文章正文，请确认页面已加载完成")
    }
    return text
}

function shouldInjectFrontmatter() {
    const switchEl = document.getElementById("frontmatterSwitch")
    return Boolean(switchEl && switchEl.checked)
}

function buildFrontmatter(meta) {
    const escapeYaml = (val) => {
        if (!val) return '""'
        const str = String(val).replace(/\\/g, "\\\\").replace(/"/g, '\\"')
        return `"${str}"`
    }

    const title = decodeText(meta?.title || document.getElementById("titleContent")?.textContent || "")
    const author = decodeText(meta?.author || document.getElementById("authorContent")?.textContent || "")
    const date = meta?.publish_time || ""
    const ip = meta?.ip_wording || ""
    const url = meta?.url || document.getElementById("articleUrlContent")?.textContent || ""
    const words = meta?.word_count || 0
    const readTime = meta?.read_time_minutes || 0

    const lines = [
        "---",
        `title: ${escapeYaml(title)}`,
        `author: ${escapeYaml(author)}`,
    ]
    if (date) lines.push(`date: ${date}`)
    if (ip) lines.push(`ip: ${escapeYaml(ip)}`)
    if (url) lines.push(`url: ${url}`)
    if (words > 0) lines.push(`words: ${words}`)
    if (readTime > 0) lines.push(`reading_time: ${readTime}`)
    lines.push("---", "")

    return lines.join("\n")
}

async function pickArticleContent() {
    const pickArticleContentBtn = document.getElementById("pickArticleContent")
    toggleLoading(pickArticleContentBtn)

    try {
        let mdText = await fetchArticleMarkdownText()
        if (shouldInjectFrontmatter()) {
            mdText = buildFrontmatter(currentArticleData) + "\n" + mdText
        }
        await navigator.clipboard.writeText(mdText)
        showToast("✅ 文章 Markdown 内容已复制到剪贴板！")
    } catch (err) {
        console.error("MP-VX-Insight ==> Failed to copy: ", err)
        showToast(err.message || "采集出现错误", true)
    } finally {
        toggleLoading(pickArticleContentBtn)
    }
}

async function downloadArticleMd() {
    const btn = document.getElementById("downloadArticleMd")
    toggleLoading(btn)

    try {
        let mdText = await fetchArticleMarkdownText()
        if (shouldInjectFrontmatter()) {
            mdText = buildFrontmatter(currentArticleData) + "\n" + mdText
        }
        const filename = getSafeArticleFilename("md")
        triggerTextFileDownload(mdText, filename, "text/markdown;charset=utf-8")
        showToast(`✅ 已开始下载：${filename}`)
    } catch (err) {
        console.error("MP-VX-Insight ==> downloadArticleMd Error: ", err)
        showToast(err.message || "下载 Markdown 失败", true)
    } finally {
        toggleLoading(btn)
    }
}

async function downloadArticleHtml() {
    const btn = document.getElementById("downloadArticleHtml")
    toggleLoading(btn)

    try {
        const richResult = await new Promise((resolve) => {
            sendMessageToActiveTab({
                type: "popup2content",
                action: "pickRichArticleContent",
                info: "从页面 DOM 提取带排版样式的文章富文本内容"
            }, (res) => {
                if (res && res.params && res.params.html) {
                    resolve(res.params)
                } else {
                    resolve(null)
                }
            })
        })

        if (!richResult || !richResult.html) {
            showToast("未能提取到文章样式，请确认页面已加载完成", true)
            return
        }

        const title = (document.getElementById("titleContent")?.textContent || "微信公众号文章").trim()
        const author = (document.getElementById("authorContent")?.textContent || "").trim()
        const sourceUrl = (document.getElementById("articleUrlContent")?.textContent || "").trim()
        const escapeDocHtml = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

        const fullHtmlDoc = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="referrer" content="no-referrer">
    <title>${escapeDocHtml(title)}</title>
    <style>
        body {
            margin: 0;
            padding: 32px 16px;
            background-color: #f8fafc;
            color: #1e293b;
            font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
            -webkit-font-smoothing: antialiased;
        }
        .article-container {
            max-width: 720px;
            margin: 0 auto;
            background-color: #ffffff;
            border-radius: 12px;
            box-shadow: 0 4px 20px rgba(15, 23, 42, 0.06);
            padding: 36px 32px;
        }
        .article-header {
            margin-bottom: 24px;
            padding-bottom: 16px;
            border-bottom: 1px solid #f1f5f9;
        }
        .article-title {
            font-size: 24px;
            font-weight: 700;
            line-height: 1.4;
            color: #0f172a;
            margin: 0 0 12px;
        }
        .article-meta {
            font-size: 13px;
            color: #64748b;
            display: flex;
            align-items: center;
            gap: 12px;
            flex-wrap: wrap;
        }
        .article-author {
            color: #07c160;
            font-weight: 600;
        }
        .article-source {
            color: #576b95;
            text-decoration: none;
        }
        .article-source:hover {
            text-decoration: underline;
        }
        img {
            max-width: 100% !important;
            height: auto !important;
        }
    </style>
</head>
<body>
    <article class="article-container">
        <header class="article-header">
            <h1 class="article-title">${escapeDocHtml(title)}</h1>
            <div class="article-meta">
                ${author && author !== "-" ? `<span class="article-author">${escapeDocHtml(author)}</span>` : ""}
                ${sourceUrl ? `<a class="article-source" href="${escapeDocHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">查看微信原文 ↗</a>` : ""}
            </div>
        </header>
        ${richResult.html}
    </article>
</body>
</html>`

        const filename = getSafeArticleFilename("html")
        triggerTextFileDownload(fullHtmlDoc, filename, "text/html;charset=utf-8")
        showToast(`✅ 已开始下载：${filename}`)
    } catch (err) {
        console.error("MP-VX-Insight ==> downloadArticleHtml Error: ", err)
        showToast("下载带样式文章失败：" + (err.message || err), true)
    } finally {
        toggleLoading(btn)
    }
}

async function writeRichContentToClipboard(html, plainText) {
    // 1. 优先通过原生 copy 事件写入 text/html 与纯文本（与 mdnice / 公众号后台编辑器粘贴协议完全一致）
    let copiedViaEvent = false
    const onCopy = (e) => {
        if (!e.clipboardData) return
        e.clipboardData.setData("text/html", html)
        e.clipboardData.setData("text/plain", plainText || "")
        e.preventDefault()
        copiedViaEvent = true
    }

    document.addEventListener("copy", onCopy, true)
    try {
        const tempEl = document.createElement("div")
        tempEl.contentEditable = "true"
        tempEl.innerHTML = html
        tempEl.style.position = "fixed"
        tempEl.style.left = "-99999px"
        tempEl.style.top = "0"
        tempEl.style.opacity = "0"
        document.body.appendChild(tempEl)

        const range = document.createRange()
        range.selectNodeContents(tempEl)
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)

        document.execCommand("copy")
        selection.removeAllRanges()
        document.body.removeChild(tempEl)
    } finally {
        document.removeEventListener("copy", onCopy, true)
    }

    if (copiedViaEvent) {
        return
    }

    // 2. 兜底使用 ClipboardItem API
    if (navigator.clipboard && typeof window.ClipboardItem !== "undefined") {
        const htmlBlob = new Blob([html], { type: "text/html" })
        const textBlob = new Blob([plainText || ""], { type: "text/plain" })
        const item = new ClipboardItem({
            "text/html": htmlBlob,
            "text/plain": textBlob
        })
        await navigator.clipboard.write([item])
        return
    }

    throw new Error("当前浏览器环境未能写入富文本剪贴板")
}

async function copyRichArticleContent() {
    const richBtn = document.getElementById("copyRichArticleContent")
    toggleLoading(richBtn)

    try {
        const richResult = await new Promise((resolve) => {
            sendMessageToActiveTab({
                type: "popup2content",
                action: "pickRichArticleContent",
                info: "从页面 DOM 提取带排版样式的文章富文本内容"
            }, (res) => {
                if (res && res.params && res.params.html) {
                    resolve(res.params)
                } else {
                    resolve(null)
                }
            })
        })

        if (!richResult || !richResult.html) {
            showToast("未能提取到文章样式，请确认页面已加载完成", true)
            return
        }

        await writeRichContentToClipboard(richResult.html, richResult.plainText || "")
        showToast("✅ 全文已复制（含图片与排版），可直接粘贴")
    } catch (err) {
        console.error("MP-VX-Insight ==> copyRichArticleContent Error: ", err)
        showToast("复制全文失败：" + (err.message || err), true)
    } finally {
        toggleLoading(richBtn)
    }
}

function registerButtonListener(btnID, func) {
    document.getElementById(btnID).addEventListener("click", () => {
        func()
    })
}

function updateCopyrightYear() {
    const currentYear = new Date().getFullYear()
    document.getElementById("copyright").innerHTML = `
        <a href="https://github.com/pudongping/mp-vx-insight" target="_blank" class="footerLink" title="前往 GitHub 查看项目开源仓库与版本发布">
            <svg height="13" width="13" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"></path>
            </svg>
            <span>&copy; ${currentYear} pudongping</span>
        </a>
    `
}

function initializeData( onComplete ) {
    const req = {
        type: "popup2content",
        action: "initData",
        info: "初始化 popup.html 页面数据"
    }

    sendMessageToActiveTab(req, (res) => {
        if (res && "afterFetchData" === res.action && res.params) {
            coverData(res.params)
        }
        if (typeof onComplete === "function") {
            onComplete()
        }
    })
}

document.addEventListener("DOMContentLoaded", () => {
    console.log("MP-VX-Insight ==> Start!")

    registerButtonListener("copyImageUrl", copyImageUrl)
    registerButtonListener("copyArticleHistoryUrl", copyArticleHistoryUrl)
    registerButtonListener("openImageUrl", openImageUrl)
    registerButtonListener("downloadCoverImage", downloadCoverImage)
    registerButtonListener("copyAllImagesUrl", copyAllImagesUrl)
    registerButtonListener("downloadAllImages", downloadAllImages)
    registerButtonListener("noticeTitle", noticeTitle)
    registerButtonListener("pickArticleContent", pickArticleContent)
    registerButtonListener("copyRichArticleContent", copyRichArticleContent)
    registerButtonListener("downloadArticleMd", downloadArticleMd)
    registerButtonListener("downloadArticleHtml", downloadArticleHtml)
    registerButtonListener("openDemoArticleBtn", openDemoArticle)
    registerButtonListener("switchWxTabBtn", switchToWxTab)

    // 单击封面画布直接在新标签页打开高清原图
    const coverBox = document.getElementById("coverPreviewBox")
    if (coverBox) {
        coverBox.addEventListener("click", openImageUrl)
    }

    // 点击 Sponsor 跳转到作者 GitHub 个人主页
    const sponsorLink = document.getElementById("sponsorLink")
    if (sponsorLink) {
        sponsorLink.addEventListener("click", (e) => {
            e.preventDefault()
            const targetUrl = "https://github.com/pudongping"
            if (chrome.tabs && chrome.tabs.create) {
                chrome.tabs.create({ url: targetUrl })
            } else {
                window.open(targetUrl, "_blank")
            }
        })
    }

    // 初始化 Frontmatter 开关状态（默认关闭）
    const frontmatterSwitch = document.getElementById("frontmatterSwitch")
    if (frontmatterSwitch) {
        const savedPref = localStorage.getItem("mp_vx_frontmatter_enabled")
        frontmatterSwitch.checked = savedPref === "true"
        frontmatterSwitch.addEventListener("change", (e) => {
            localStorage.setItem("mp_vx_frontmatter_enabled", String(e.target.checked))
            if (e.target.checked) {
                showToast("✅ 已开启 Markdown Frontmatter 属性注入")
            } else {
                showToast("已关闭 Frontmatter 属性注入")
            }
        })
    }

    updateCopyrightYear()
    initializeData()
})


chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log("MP-VX-Insight ==> popup.js ==> receive from content2popup msg -> ", message)

    if ("afterFetchData" === message.action) {
        coverData(message.params)
    }

    sendResponse("MP-VX-Insight ==> popup.js 收到来自 content.js 的消息")
})
