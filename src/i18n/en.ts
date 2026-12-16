import type { TranslationSchema } from './zh';

const en: TranslationSchema = {
  appName: 'Sugar Player',
  appSubtitle: 'Cross-Platform Glassmorphic Lossless Music Player',
  nav: {
    library: 'Library',
    artists: 'Artists',
    playlists: 'Playlists',
    equalizer: 'Equalizer',
    settings: 'Settings & About'
  },
  topBar: {
    searchPlaceholder: 'Fuzzy search songs, artists, albums, filenames...',
    importFolder: 'Select Local Folder',
    importFiles: 'Add Audio Files',
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    switchLang: '中文'
  },
  permissions: {
    mobileTitle: 'Audio Storage Permission Required',
    mobileDesc: 'Please grant audio library and notification permissions to scan local lossless tracks (FLAC, OPUS, WAV, M4A, MP3) and display lock-screen controls.',
    grantBtn: 'Grant Permission',
    webRestoreTitle: 'Restore Folder Access Permission',
    webRestoreDesc: 'Previously imported folder detected. Click to re-authorize browser read access to your local music.',
    restoreBtn: 'Restore Access',
    granted: 'Permissions Ready'
  },
  library: {
    title: 'Music Library',
    countSuffix: 'tracks',
    emptyTitle: 'Your Library is Empty',
    emptyDesc: 'Click "Select Local Folder" to import FLAC, OPUS, WAV, M4A, and MP3 tracks. Matching .lrc lyrics and cover images in the same folder are automatically paired.',
    playAll: 'Play All',
    shuffleAll: 'Unbiased Shuffle',
    clearLibrary: 'Clear Library',
    addToPlaylist: 'Add to Playlist',
    setCustomCover: 'Custom Cover',
    setCustomLyric: 'Custom Lyrics',
    removeTrack: 'Remove',
    formatAll: 'All Formats',
    noSearchMatch: 'No matching tracks found. Try another keyword.',
    colTitle: 'Title',
    colArtist: 'Artist (Parsed)',
    colFormat: 'Format',
    colDuration: 'Duration',
    colActions: 'Actions'
  },
  artists: {
    title: 'Artists',
    subtitle: 'Automatically categorized from filenames and cached on your device',
    tracksCount: 'tracks',
    backToAll: 'Back to All Artists',
    empty: 'No cached artists yet. Import local music to automatically organize by artist.'
  },
  playlists: {
    title: 'Custom Playlists',
    createNew: 'New Playlist',
    namePlaceholder: 'Enter playlist name...',
    createBtn: 'Create',
    deletePlaylist: 'Delete Playlist',
    renamePlaylist: 'Rename',
    emptyPlaylists: 'No custom playlists yet. Create one to organize your favorite tracks.',
    emptyTracks: 'This playlist is empty. Use "+" in the Music Library to add tracks.',
    selectPlaylistModal: 'Add to Custom Playlist',
    addedToast: 'Added to playlist'
  },
  player: {
    noTrack: 'Nothing Playing',
    selectHint: 'Pick a track to start listening',
    modes: {
      list_loop: 'List Loop',
      no_loop: 'No Loop (Stop at End)',
      random: 'Unbiased Random',
      single_loop: 'Single Loop'
    },
    queueTitle: 'Play Queue',
    clearQueue: 'Clear Queue',
    nowPlaying: 'Now Playing',
    desktopLyrics: 'Desktop / Status Lyrics',
    unlockLyrics: 'Unlock Lyrics Position',
    lockLyrics: 'Lock Lyrics Position',
    translateLyrics: 'Translate Lyrics',
    translating: 'Translating...',
    translated: 'Translated & Cached',
    editCustomLyric: 'Paste / Upload Custom Lyrics',
    uploadCustomCover: 'Upload Custom Cover',
    lyricPriorityHint: 'Priority: Custom > Local LRC > Metadata > Cached Online > NetEase Match',
    coverPriorityHint: 'Priority: Custom > Local Image > Metadata > Cached Online > Online Match',
    sources: {
      custom: 'Custom',
      local: 'Local File',
      metadata: 'Metadata',
      cached_online: 'Cached Online',
      online: 'Online Match',
      none: 'None'
    },
    noLyrics: 'No lyrics found. Try online match, translate, or upload custom LRC.'
  },
  equalizer: {
    title: '24-Band Parametric Equalizer & Soundstage',
    masterSwitch: 'Enable Equalizer',
    enabledDesc: '24-Band IIR EQ & Soundstage Engine Active',
    disabledDesc: 'Bypassed (Bit-Direct Output)',
    presetsTitle: 'EQ Presets',
    presets: {
      flat: 'Flat',
      pop: 'Pop',
      classical: 'Classical',
      jazz: 'Jazz',
      rock: 'Rock',
      country: 'Country',
      dance: 'Dance',
      ballad: 'Ballad',
      vocal: 'Vocal',
      blues: 'Blues',
      electronic: 'Electronic'
    },
    controlsTitle: 'Tone & Spatial Controls',
    preamp: 'Preamp Gain',
    bass: 'Bass',
    mid: 'Midrange',
    treble: 'Treble',
    surround: 'Surround Width',
    balance: 'Channel Balance',
    balanceLeft: 'L',
    balanceCenter: 'C',
    balanceRight: 'R',
    resetAll: 'Reset All'
  },
  desktopLyric: {
    title: 'Desktop & Notification Bar Lyrics',
    enable: 'Show Floating / Desktop Lyrics',
    lock: 'Lock Position (Prevent Drag)',
    solidBg: 'Solid Color Background',
    bgColor: 'Background Color',
    opacity: 'Background Opacity',
    textColor: 'Lyric Text Color',
    highlightColor: 'Active Line Color',
    fontSize: 'Font Size',
    resetPos: 'Reset Position',
    dragHint: 'Drag to move · Quick lock at top-right',
    lockedToast: 'Lyrics position locked (unlock via player bar or settings)'
  },
  opusModal: {
    title: 'Opus Audio Detected (iOS Compatibility)',
    desc: 'Playing .opus audio on iOS native audio stack requires the FFmpeg WASM decoder engine. Download and cache FFmpeg components locally now (~25MB, one-time)?',
    downloadBtn: 'Download & Enable FFmpeg Driver',
    downloading: 'Downloading and initializing FFmpeg Opus core...',
    cancelBtn: 'Not Now',
    readyToast: 'FFmpeg Opus driver is ready and cached locally!'
  },
  settings: {
    title: 'Settings & About',
    appearanceTitle: 'Appearance & Language',
    themeLabel: 'Theme Mode',
    languageLabel: 'Display Language',
    apiTitle: 'Online Lyrics & Cover Service',
    apiDesc: 'Proxies NetEase Cloud Music via Cloudflare Pages Function (/api/netease) by default, or enter a custom endpoint.',
    apiPlaceholder: 'e.g. /api/netease or custom proxy URL',
    compatTitle: 'Cross-Platform & iOS Opus Engine',
    simulateIosLabel: 'Simulate iOS Opus prompt (for desktop/web verification)',
    ffmpegStatus: 'FFmpeg Opus WASM Status',
    ffmpegInstalled: 'Cached on Device',
    ffmpegNotInstalled: 'Not Downloaded (On-demand)',
    downloadFfmpegNow: 'Download / Preload FFmpeg Core',
    cacheTitle: 'Local Cache Storage',
    cacheDesc: 'Includes artist classification cache, online lyrics/translations, online covers, custom assets, and FFmpeg core.',
    clearOnlineCache: 'Clear Online Lyrics & Cover Cache',
    cacheCleared: 'Online cache cleared',
    aboutTitle: 'About Sugar Player',
    aboutDesc: 'A cross-platform glassmorphic lossless music player built with Vue 3 + TypeScript + Capacitor, supporting Windows, macOS, Linux, Android, iOS, and Cloudflare Pages.',
    authorSiteLabel: 'Author Website',
    licenseLabel: 'Open Source License',
    licenseValue: 'GNU General Public License v3.0 (GPL-3.0)',
    versionLabel: 'Version'
  },
  common: {
    save: 'Save',
    cancel: 'Cancel',
    confirm: 'Confirm',
    close: 'Close',
    customLyricPlaceholder: 'Paste LRC lyrics here (supports [00:12.34] timestamps or plain text)...',
    uploadLrcFile: 'Or pick a local .lrc/.txt file (auto-detects ANSI & UTF-8)'
  }
};

export default en;
