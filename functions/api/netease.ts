interface Env {}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8'
};

interface NeteaseSong {
  id: number;
  name: string;
  al?: { picUrl?: string };
  album?: { picUrl?: string };
}

async function searchNeteaseSong(keywords: string): Promise<NeteaseSong | null> {
  const url = `https://music.163.com/api/search/get/web?csrf_token=&s=${encodeURIComponent(keywords)}&type=1&offset=0&total=true&limit=1`;
  const res = await fetch(url, {
    headers: {
      Referer: 'https://music.163.com/',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
    }
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    result?: { songs?: NeteaseSong[] };
  };
  return data.result?.songs?.[0] ?? null;
}

async function fetchNeteaseLyricById(id: number): Promise<{ lrc: string; tlyric: string }> {
  const url = `https://music.163.com/api/song/lyric?id=${id}&lv=1&kv=1&tv=-1`;
  const res = await fetch(url, {
    headers: {
      Referer: 'https://music.163.com/',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
    }
  });
  if (!res.ok) return { lrc: '', tlyric: '' };
  const json = (await res.json()) as {
    lrc?: { lyric?: string };
    tlyric?: { lyric?: string };
  };
  return {
    lrc: json.lrc?.lyric ?? '',
    tlyric: json.tlyric?.lyric ?? ''
  };
}

async function fetchNeteaseDetailCover(id: number): Promise<string> {
  const url = `https://music.163.com/api/song/detail/?id=${id}&ids=%5B${id}%5D`;
  const res = await fetch(url, {
    headers: {
      Referer: 'https://music.163.com/',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
    }
  });
  if (!res.ok) return '';
  const json = (await res.json()) as {
    songs?: Array<{ album?: { picUrl?: string } }>;
  };
  return json.songs?.[0]?.album?.picUrl ?? '';
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request } = context;
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const action = url.searchParams.get('action') || 'match';
  const keywords = url.searchParams.get('keywords') || '';

  try {
    if (action === 'translate') {
      const q = url.searchParams.get('q') || '';
      const tl = url.searchParams.get('tl') || 'zh-CN';
      if (!q.trim()) {
        return new Response(JSON.stringify({ translated: '' }), { headers: CORS_HEADERS });
      }
      const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(q)}`;
      const gRes = await fetch(gtxUrl);
      if (!gRes.ok) {
        return new Response(JSON.stringify({ translated: '' }), { status: 502, headers: CORS_HEADERS });
      }
      const raw = (await gRes.json()) as Array<Array<[string]>>;
      const translated = Array.isArray(raw?.[0])
        ? raw[0].map((seg) => seg[0] || '').join('')
        : '';
      return new Response(JSON.stringify({ translated }), { headers: CORS_HEADERS });
    }

    if (!keywords.trim()) {
      return new Response(JSON.stringify({ error: 'Missing keywords' }), {
        status: 400,
        headers: CORS_HEADERS
      });
    }

    const song = await searchNeteaseSong(keywords);
    if (!song) {
      return new Response(JSON.stringify({}), { headers: CORS_HEADERS });
    }

    if (action === 'cover') {
      const coverUrl =
        song.al?.picUrl || song.album?.picUrl || (await fetchNeteaseDetailCover(song.id));
      return new Response(JSON.stringify({ id: song.id, coverUrl }), {
        headers: CORS_HEADERS
      });
    }

    const lyricData = await fetchNeteaseLyricById(song.id);
    return new Response(
      JSON.stringify({
        id: song.id,
        name: song.name,
        lrc: lyricData.lrc,
        tlyric: lyricData.tlyric
      }),
      { headers: CORS_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error)?.message || 'Upstream request failed' }),
      { status: 500, headers: CORS_HEADERS }
    );
  }
};
