# Sugar Player

<p align="center">
  <img src="./public/favicon.svg" width="88" alt="Sugar Player Logo" />
</p>

<p align="center">
  <strong>跨端毛玻璃无损音乐播放器 · Cross-Platform Glassmorphic Lossless Music Player</strong>
</p>

<p align="center">
  Windows · macOS · Linux · Android · iOS · Cloudflare Pages<br/>
  Vue 3 + TypeScript + Vite + Pinia + Capacitor + Tauri v2
</p>

<p align="center">
  <a href="https://git2lains.github.io/personal-site">Author Website</a> ·
  <a href="#中文文档">中文文档</a> ·
  <a href="#english-documentation">English Documentation</a> ·
  <a href="./LICENSE">GPL-3.0 License</a>
</p>

---

## 中文文档

### 核心特性

1. **全平台与 Cloudflare Pages 直接部署**
   - Web 端开箱即可直接部署至 **Cloudflare Pages**（内置 `wrangler.toml`、`public/_redirects`、`functions/api/netease.ts` 边缘代理），用户通过选择本地文件夹（`showDirectoryPicker` / `webkitdirectory` 降级）添加音乐来源。
   - 移动端（Android / iOS）通过 **Capacitor 6** 与原生插件 `SugarNativeAudio` 实现媒体库扫描、权限申请适配、前台后台保活、锁屏封面显示及耳机线控。
   - 桌面端（Windows / macOS / Linux）通过 **Tauri v2** 共享同一套前端构建产物，体积轻量，支持全局媒体快捷键与独立透明置顶桌面歌词窗口。
2. **全格式音频支持（重点优化 Opus）**
   - 原生支持 `FLAC`、`WAV`、`M4A`、`MP3`、`OPUS`（及 `OGG`）。
   - 内置零 Node 依赖的纯浏览器二进制标签解析器，支持从上述格式直接提取内嵌标题、歌手、专辑、内嵌歌词与封面图像。
   - **iOS Opus 兼容提示与 FFmpeg 驱动**：在 iOS 设备（或设置中开启模拟开关）检测到 `.opus` 歌曲时，自动提示用户下载并缓存 FFmpeg WASM 核心，实时转码驱动 Opus 播放。
3. **音乐库、歌手自动归类与自定义歌单**
   - 音乐列表：格式徽章、格式筛选、一键全部播放/无偏随机播放、移动端存储权限横幅与 Web 历史目录一键恢复。
   - 歌手分类：自动从文件名识别单/多歌手并缓存在本地 IndexedDB (`artists_cache`) 中。
   - 自定义歌单：创建、重命名、删除歌单与增删曲目。
   - 模糊搜索：支持空格多关键词与子序列权重模糊匹配。
4. **队列与播放模式**
   - 支持 **列表循环**、**不循环（播完停止）**、**随机播放（基于 CSPRNG 拒绝采样的无偏差 Fisher-Yates 洗牌算法）**、**单曲循环**。
5. **24 段专业均衡器与声场调节**
   - 可随时总开关直通旁路；覆盖 `20Hz ~ 16kHz` 共 24 个频段。
   - 内置 10 种专业预设：`流行`、`古典`、`爵士`、`摇滚`、`乡村`、`舞曲`、`慢歌`、`人声`、`蓝调`、`电子乐`（另附默认平坦）。
   - 提供 **前级增益、低音、中音、高音、环绕强度（Haas/Mid-Side 立体声扩展）、声道平衡** 调节。
6. **五级优先级歌词与封面引擎**
   - **歌词优先级**：`自定义歌词` > `本地 .lrc 文件（自动兼容 ANSI/GB18030 与 UTF-8/UTF-16 BOM）` > `音频元数据` > `本地缓存的在线歌词` > `网易云音乐在线匹配`；支持歌词翻译并将译文缓存至本地。
   - **封面优先级**：`自定义封面` > `本地图片文件` > `音频元数据` > `本地缓存的在线封面` > `在线匹配并缓存本地`。
7. **毛玻璃双模界面 & 桌面/通知栏歌词**
   - 支持 **亮色 / 暗色模式** 与 **中英双语** 实时切换。
   - 桌面/通知栏歌词支持开关、纯色背景与颜色自定义、背景透明度调节、文字与高亮颜色、字体大小、自由拖拽坐标与**锁定位置（防误触穿透）**。

### 快速开始与构建部署

```bash
# 1. 安装依赖
npm install

# 2. 本地开发预览
npm run dev

# 3. 类型检查与单元测试
npm run typecheck
npm run test

# 4. 构建生产静态产物 (Cloudflare Pages 输出目录为 dist)
npm run build
```

#### 部署到 Cloudflare Pages
- 连接 Git 仓库：构建命令填写 `npm run build`，输出目录填写 `dist`，Cloudflare Pages 会自动识别 `functions/api/netease.ts` 作为边缘接口。
- 或使用 Wrangler CLI 直接发布：`npx wrangler pages deploy dist`。

#### 构建移动端 (Android / iOS)
```bash
npm run cap:sync
npx cap open android   # 使用 Android Studio 编译 APK/AAB
npx cap open ios       # 在 macOS 下使用 Xcode 编译 IPA
```

#### 构建桌面端 (Windows / macOS / Linux, Tauri v2)
```bash
npm run tauri:build
```

---

## English Documentation

### Key Features

1. **Cross-Platform & Cloudflare Pages Ready**
   - Deploy directly to **Cloudflare Pages** (`dist/` static bundle + `functions/api/netease.ts` edge proxy + `public/_redirects`). Users add music by selecting local folders (`showDirectoryPicker` / `webkitdirectory`).
   - Mobile (**Android / iOS**) powered by **Capacitor 6** and custom native plugin `SugarNativeAudio` (`SugarAudioService.java` Foreground Service + `MediaSession`, `SugarNativeAudioPlugin.swift` `AVAudioSession` + `MPNowPlayingInfoCenter` + `MPRemoteCommandCenter`) for runtime storage permissions, background playback, lock-screen artwork, and headset controls.
   - Desktop (**Windows / macOS / Linux**) powered by **Tauri v2** with lightweight native packaging, global media keys, and an always-on-top transparent desktop lyrics window.
2. **Lossless & Lossy Formats (First-Class Opus Support)**
   - Supports `FLAC`, `WAV`, `M4A`, `MP3`, and `OPUS` (`OGG`), with browser-native binary metadata/cover/lyric extraction.
   - **iOS Opus FFmpeg Prompt**: Automatically detects `.opus` tracks on iOS devices and prompts to download & cache FFmpeg WASM core locally to decode and drive Opus playback seamlessly.
3. **Library, Artist Cache, Custom Playlists & Fuzzy Search**
   - Automatic artist categorization parsed from filenames and cached locally in IndexedDB.
   - Custom playlists management and multi-token subsequence fuzzy search.
4. **Play Queue & Unbiased Shuffle**
   - Modes: **List Loop**, **No Loop (Stop at End)**, **Unbiased Random (CSPRNG rejection-sampled Fisher-Yates)**, and **Single Loop**.
5. **24-Band Parametric Equalizer & Soundstage**
   - Toggleable 24-band EQ (`20Hz–16kHz`) with 10 presets (**Pop, Classical, Jazz, Rock, Country, Dance, Ballad, Vocal, Blues, Electronic**) plus **Preamp, Bass, Mid, Treble, Surround Width, and Channel Balance**.
6. **5-Tier Lyrics & Cover Resolution**
   - **Lyrics**: `Custom` > `Local .lrc (ANSI/GB18030 & UTF-8/UTF-16 auto-detected)` > `Embedded Metadata` > `Cached Online` > `Online NetEase Match`, with local translation caching.
   - **Covers**: `Custom` > `Local Image` > `Embedded Picture` > `Cached Online` > `Online Match (cached locally)`.
7. **Glassmorphism UI & Desktop/Notification Lyrics**
   - Light/Dark themes, Chinese/English i18n toggle, customizable desktop/notification lyrics (solid background, color, opacity, text/highlight color, drag & position lock).

### Author & License

- **Author Website**: https://git2lains.github.io/personal-site
- **License**: [GNU General Public License v3.0 (GPL-3.0)](./LICENSE)
