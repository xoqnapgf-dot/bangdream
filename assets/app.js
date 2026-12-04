/* ============================================================
   MyGO!!!!! × Ave Mujica 资料库  —  网页文件浏览器
   纯静态 · 零依赖
   ============================================================ */
(function () {
  'use strict';

  var LIB = '资料库';
  var $ = function (id) { return document.getElementById(id); };

  var state = {
    manifest: null,
    index: [],        // 扁平文件列表
    byPath: {},       // path -> node
    dirByPath: {},    // path -> dir node
    cache: {},        // path -> 文本内容
    videoMeta: {},    // BVID -> 播放所需 aid / cid / 封面
    scrolls: {},      // path -> 主阅读区滚动位置
    current: null
  };

  /* 角色代表色（取自各自的人设汇总） */
  var COLORS = {
    '高松灯': '#77BBDD', '千早爱音': '#FF8899', '要乐奈': '#77DD77',
    '长崎素世': '#FFDD88', '椎名立希': '#7777AA', '三角初华': '#BB9955',
    '若叶睦': '#779977', '八幡海铃': '#335566', '祐天寺若麦': '#AA4477',
    '丰川祥子': '#7799CC', '纯田真奈': '#D6A84B'
  };
  var BAND = {
    '高松灯': 'MyGO!!!!! · 主唱', '千早爱音': 'MyGO!!!!! · 节奏吉他',
    '要乐奈': 'MyGO!!!!! · 主音吉他', '长崎素世': 'MyGO!!!!! · 贝斯',
    '椎名立希': 'MyGO!!!!! · 鼓 / 作曲', '三角初华': 'Ave Mujica · 主唱兼吉他',
    '若叶睦': 'Ave Mujica · 节奏吉他', '八幡海铃': 'Ave Mujica · 贝斯',
    '祐天寺若麦': 'Ave Mujica · 鼓', '丰川祥子': 'Ave Mujica · 键盘 / 作曲',
    '纯田真奈': 'sumimi · 主唱'
  };

  function colorFor(name) {
    for (var k in COLORS) if (name.indexOf(k) >= 0) return COLORS[k];
    return null;
  }
  function roleFor(name) {
    for (var k in BAND) if (name.indexOf(k) >= 0) return BAND[k];
    return null;
  }

  /* 首页角色卡右侧的淡化立绘（官方角色图）。加载失败时整块隐藏，不显示破图。 */
  var MYGO_IMG = 'https://mygo-movie.bang-dream.com/wordpress/wp-content/themes/mygo_movie_v1/assets/images/common/character/img_';
  var AVEM_IMG = 'https://avemujica-movie.bang-dream.com/wordpress/wp-content/themes/avemujica-movie/assets/webp/common/character/img_full_';
  var PORTRAIT = {
    '高松灯': MYGO_IMG + 'tomori.png', '千早爱音': MYGO_IMG + 'anon.png',
    '要乐奈': MYGO_IMG + 'rana.png', '长崎素世': MYGO_IMG + 'soyo.png',
    '椎名立希': MYGO_IMG + 'taki.png',
    '三角初华': AVEM_IMG + 'uika.webp', '若叶睦': AVEM_IMG + 'mutsumi.webp',
    '八幡海铃': AVEM_IMG + 'umiri.webp', '祐天寺若麦': AVEM_IMG + 'nyamu.webp',
    '丰川祥子': AVEM_IMG + 'sakiko.webp',
    '纯田真奈': 'https://anime.bang-dream.com/avemujica/wordpress/wp-content/themes/avemujica_0102/assets/images/common/character/img_mana_1.png'
  };
  function portraitFor(name) {
    for (var k in PORTRAIT) if (name.indexOf(k) >= 0) return PORTRAIT[k];
    return null;
  }

  /* 对白里的说话人 → 角色代表色（剧本与正文引用块共用） */
  var SPEAKER = {};
  [['高松灯', '灯 高松灯 小灯'], ['千早爱音', '爱音 千早爱音'], ['要乐奈', '乐奈 要乐奈'],
   ['长崎素世', '素世 长崎素世 爽世'], ['椎名立希', '立希 椎名立希'],
   ['三角初华', '初华 三角初华 初音 Doloris'], ['若叶睦', '睦 若叶睦 墨缇丝 Mortis'],
   ['八幡海铃', '海铃 八幡海铃 Timoris'], ['祐天寺若麦', '若麦 祐天寺若麦 喵梦 Amoris'],
   ['丰川祥子', '祥子 丰川祥子 Oblivionis'], ['纯田真奈', '真奈 纯田真奈']
  ].forEach(function (p) { p[1].split(' ').forEach(function (n) { SPEAKER[n] = COLORS[p[0]]; }); });
  function speakerColor(who) {
    return SPEAKER[String(who).replace(/[（(].*$/, '').trim()] || null;
  }

  /* ─────────── 工具 ─────────── */

  /* 离线包（全库文本，约 5 MB）只在需要时补载：本地打开由 index.html 同步读入，
     联网时不预先下载，断网才从 Service Worker 的缓存里取。 */
  var SELF_VERSION = (function () {
    var src = document.currentScript && document.currentScript.src || '';
    var m = /[?&]v=([^&]+)/.exec(src);
    return m ? m[1] : '';
  })();
  var offlineLoading = null;
  function loadOfflinePack() {
    if (window.__BD_OFFLINE_DATA__) return Promise.resolve(window.__BD_OFFLINE_DATA__);
    if (offlineLoading) return offlineLoading;
    offlineLoading = new Promise(function (resolve, reject) {
      var el = document.createElement('script');
      el.src = 'assets/offline-data.js' + (SELF_VERSION ? '?v=' + SELF_VERSION : '');
      el.onload = function () {
        window.__BD_OFFLINE_DATA__ ? resolve(window.__BD_OFFLINE_DATA__) : reject(new Error('离线包为空'));
      };
      el.onerror = function () { offlineLoading = null; reject(new Error('离线包不可用')); };
      document.head.appendChild(el);
    });
    return offlineLoading;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function encPath(p) {
    return p.split('/').map(encodeURIComponent).join('/');
  }

  function fmtSize(b) {
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1048576).toFixed(2) + ' MB';
  }

  function prettyName(n) {
    return n.replace(/\.(md|txt)$/i, '').replace(/^\d{2}_/, '');
  }

  function displayDirName(name) {
    return name.replace(/^\d+_/, '').replace(/^次要角色_/, '').replace(/^AveMujica/, 'Ave Mujica ');
  }

  /* MyGO 动画剧本用文件名前缀表示集数；展示时明确写成“第 X 集”，
     但不改动资料库里的原始文件名和正文。 */
  function displayName(file) {
    var name = typeof file === 'string' ? file : file.name;
    var path = typeof file === 'string' ? '' : (file.path || '');
    var m = /^00_剧情区\/01_MyGO动画\/(\d{2})_(.+)\.(md|txt)$/i.exec(path);
    if (m) return '第 ' + parseInt(m[1], 10) + ' 集 · ' + m[2];
    return prettyName(name);
  }

  var SVG = {
    dir:  '<svg class="fico" viewBox="0 0 24 24"><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>',
    md:   '<svg class="fico" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5"/><path d="M8.5 16v-3l1.6 1.8L11.7 13v3"/></svg>',
    txt:  '<svg class="fico" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 16.5h4"/></svg>',
    chev: '<svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    lock: '<svg class="lock" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/>' +
          '<path d="M8 11V7.5a4 4 0 018 0V11"/></svg>',
    lockFilled: '<svg class="lock gold" viewBox="0 0 24 24"><path d="M8 11V7.5a4 4 0 018 0V11"/>' +
                '<rect x="5" y="11" width="14" height="9" rx="2" class="lock-body"/></svg>'
  };
  function fileIcon(ext) { return ext === 'txt' ? SVG.txt : SVG.md; }
  function oldTag(f) {
    return f && f.deprecated ? '<span class="tag-old" title="' + esc(f.deprecated) + '">已废弃</span>' : '';
  }

  /* 目录状态标记（只作提示，不影响点击和阅读）：
     定稿目录显示金色锁，内容固定不再修改；
     持续更新的目录显示「更新中」标签。 */
  var DIR_STATUS = {
    '00_剧情区/01_MyGO动画': 'final',
    '00_剧情区/02_AveMujica动画': 'final',
    '00_剧情区/03_剧场版': 'updating',
    '00_剧情区/04_漫画游戏': 'updating',
    '00_剧情区/05_官方访谈与设定': 'final',
    '00_剧情区/06_社区解析_推测': 'final',
    '00_剧情区/07_CP线梳理': 'updating'
  };
  var DIR_STATUS_HINT = {
    final: '已定稿 · 剧本、配图与资料均已逐项核对，内容固定，无需修改',
    locked: '原始资料 · 正在逐话核对，请勿随意修改',
    updating: '持续更新 · 内容会随新资料继续补充'
  };
  function dirStatusBadge(status) {
    if (status === 'final') return SVG.lockFilled;
    if (status === 'locked') return SVG.lock;
    if (status === 'updating') return '<span class="dir-tag updating">更新中</span>';
    return '';
  }

  /* Bilibili 视频卡片：先渲染封面占位，点击后才插入播放器。资料正文与剧本页共用。 */
  function videoFigure(bvid, titleOverride) {
    var meta = state.videoMeta[bvid] || {};
    var videoTitle = titleOverride || meta.title || 'Bilibili 视频';
    // autoplay 不写进基础参数：播放器要等用户点了封面才创建，届时再追加 autoplay=1
    var playerParams = ['isOutside=true', 'bvid=' + encodeURIComponent(bvid), 'p=1',
      'high_quality=1', 'danmaku=0'];
    // aid/cid 直接定位首个分 P，避免外链播放器仅凭 BV 号解析失败。
    if (meta.aid) playerParams.push('aid=' + encodeURIComponent(meta.aid));
    if (meta.cid) playerParams.push('cid=' + encodeURIComponent(meta.cid));
    var playerUrl = 'https://player.bilibili.com/player.html?' + playerParams.join('&');
    // 先只渲染封面占位，点击后才插入 iframe：
    // 一来站外播放器自身的封面时有时无，二来一页多个视频时可省掉成片的 iframe 开销。
    var poster = meta.cover
      ? '<img class="poster-img" src="' + esc(meta.cover) + '" alt="" loading="lazy" ' +
        'referrerpolicy="no-referrer">'
      : '';
    return '<figure class="video-embed">' +
      '<button type="button" class="video-poster" data-player="' + esc(playerUrl) +
      '" aria-label="播放：' + esc(videoTitle) + '">' + poster +
      '<span class="poster-play" aria-hidden="true"></span></button>' +
      '<figcaption><a href="https://www.bilibili.com/video/' + encodeURIComponent(bvid) +
      '/" target="_blank" rel="noopener">' + esc(videoTitle) + ' · 在 B 站打开</a>' +
      '</figcaption></figure>';
  }

  /* ─────────── Markdown 渲染 ─────────── */

  function inline(s) {
    s = esc(s);
    // 行内代码（先占位，避免内部被其它规则改写）
    var codes = [];
    s = s.replace(/`([^`]+)`/g, function (_, c) {
      codes.push(c); return '\u0000C' + (codes.length - 1) + '\u0000';
    });
    // no-referrer：部分图床按 Referer 做防盗链，去掉来源头能显著提高外链成功率
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g,
      '<img src="$2" alt="$1" loading="lazy" referrerpolicy="no-referrer">');
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, function (_, t, h) {
      var ext = /^(https?:)?\/\//.test(h) ? ' target="_blank" rel="noopener"' : '';
      // h 来自已经 esc 过的整串，这里不能再转义一次，否则 ' 和 & 会变成字面量实体
      return '<a href="' + h + '"' + ext + '>' + t + '</a>';
    });
    s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    s = s.replace(/\u0000C(\d+)\u0000/g, function (_, i) {
      return '<code>' + codes[+i] + '</code>';
    });
    return s;
  }

  function splitRow(line) {
    var t = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return t.split('|').map(function (c) { return c.trim(); });
  }

  function renderMarkdown(src) {
    var lines = src.replace(/\r\n?/g, '\n').split('\n');
    var out = [], i = 0;

    function listBlock() {
      // 收集连续的列表行（含缩进嵌套）
      var items = [];
      while (i < lines.length) {
        var m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]);
        if (!m) {
          // 允许列表项内的续行
          if (items.length && /^\s+\S/.test(lines[i]) && lines[i].trim()) {
            items[items.length - 1].text += ' ' + lines[i].trim();
            i++; continue;
          }
          break;
        }
        items.push({
          indent: m[1].replace(/\t/g, '    ').length,
          ordered: /\d/.test(m[2]),
          text: m[3]
        });
        i++;
      }
      if (!items.length) return '';

      var html = '', stack = [];
      items.forEach(function (it) {
        while (stack.length && it.indent < stack[stack.length - 1].indent) {
          html += '</li></' + stack.pop().tag + '>';
        }
        if (!stack.length || it.indent > stack[stack.length - 1].indent) {
          var tag = it.ordered ? 'ol' : 'ul';
          if (stack.length) html += '<' + tag + '>';
          else html += '<' + tag + '>';
          stack.push({ indent: it.indent, tag: tag, first: true });
        } else {
          html += '</li>';
        }
        html += '<li>' + inline(it.text);
      });
      while (stack.length) html += '</li></' + stack.pop().tag + '>';
      return html;
    }

    while (i < lines.length) {
      var line = lines[i];

      // 空行
      if (!line.trim()) { i++; continue; }

      // 围栏代码
      var fence = /^\s*(```|~~~)(.*)$/.exec(line);
      if (fence) {
        var mark = fence[1], buf = [];
        i++;
        while (i < lines.length && !new RegExp('^\\s*' + mark).test(lines[i])) {
          buf.push(lines[i]); i++;
        }
        i++;
        out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>');
        continue;
      }

      // 原文卡片：@[原文](标题 | 来源说明) … @[/原文]
      // 帖子全文太长，正文里只放一张小卡片（标题、来源、开头一句），点开弹窗看全文。
      // 相邻的几块排成一组卡片。
      if (/^@\[原文\]\(/.test(line)) {
        var posts = [];
        while (i < lines.length) {
          while (i < lines.length && !lines[i].trim()) i++;
          var pm = i < lines.length ? /^@\[原文\]\(([^)]*)\)\s*$/.exec(lines[i].trim()) : null;
          if (!pm) break;
          var pBuf = [];
          i++;
          while (i < lines.length && !/^@\[\/原文\]\s*$/.test(lines[i].trim())) { pBuf.push(lines[i]); i++; }
          if (i < lines.length) i++;
          var pHead = pm[1].split('|');
          var pText = pBuf.join('\n');
          var pPlain = pBuf.filter(function (l) {
            var t = l.trim();
            return t && !/^(\*\*#\d|---|>|https?:|@\[|\[[^\]]*\]\(|原帖)/.test(t);
          }).join(' ').replace(/[*`#>\[\]]/g, '');
          posts.push('<button type="button" class="post-card">' +
            '<span class="pc-t">' + inline(pHead[0].trim()) + '</span>' +
            (pHead[1] ? '<span class="pc-m">' + esc(pHead.slice(1).join('|').trim()) + '</span>' : '') +
            '<span class="pc-x">' + esc(pPlain.slice(0, 70)) + (pPlain.length > 70 ? '…' : '') + '</span>' +
            '<template>' + renderMarkdown(pText) + '</template></button>');
        }
        out.push('<div class="post-grid">' + posts.join('') + '</div>');
        continue;
      }

      // 可折叠区块：@[details](摘要标题) … @[/details]
      // 用于「概述 + 长篇原文折叠」，默认收起，避免大段转载淹没正文。
      // 内部内容递归走同一套 Markdown 渲染，支持嵌套。
      var fold = /^@\[(?:details|折叠)\]\(([^)]*)\)\s*$/.exec(line);
      if (fold) {
        var foldTitle = fold[1].trim() || '展开全文';
        var foldBuf = [], foldDepth = 1;
        i++;
        while (i < lines.length) {
          var foldLine = lines[i].trim();
          if (/^@\[(?:details|折叠)\]\(/.test(foldLine)) foldDepth++;
          else if (/^@\[\/(?:details|折叠)\]$/.test(foldLine)) {
            foldDepth--;
            if (!foldDepth) break;
          }
          foldBuf.push(lines[i]); i++;
        }
        if (i < lines.length) i++;
        out.push('<details class="fold"><summary>' + esc(foldTitle) + '</summary>' +
          '<div class="fold-body">' + renderMarkdown(foldBuf.join('\n')) + '</div></details>');
        continue;
      }

      // 图片画廊：围栏内只接受 HTTPS Markdown 图片，避免注入任意 HTML。
      if (/^@\[gallery\]\s*$/.test(line)) {
        var gallery = [];
        i++;
        while (i < lines.length && !/^@\[\/gallery\]\s*$/.test(lines[i].trim())) {
          var galleryImage = /^!\[([^\]]*)\]\((https:\/\/[^\s)]+)(?:\s+"([^"]+)")?\)\s*$/.exec(lines[i].trim());
          if (galleryImage) {
            gallery.push({
              alt: galleryImage[1],
              src: galleryImage[2],
              caption: galleryImage[3] || galleryImage[1]
            });
          }
          i++;
        }
        if (i < lines.length) i++;
        if (gallery.length) {
          out.push('<div class="image-gallery">' + gallery.map(function (image) {
            return '<figure class="media-card"><img src="' + esc(image.src) + '" alt="' +
              esc(image.alt) + '" loading="lazy" referrerpolicy="no-referrer">' +
              '<figcaption>' + esc(image.caption) + '</figcaption></figure>';
          }).join('') + '</div>');
        }
        continue;
      }

      // Bilibili 视频：@[bilibili](BV号 "标题")
      // 只接受 BV 号，避免把任意 HTML / iframe 注入资料正文。
      var bili = /^@\[(?:bilibili|哔哩哔哩)\]\((BV[0-9A-Za-z]+)(?:\s+"([^"]+)")?\)\s*$/.exec(line);
      if (bili) {
        out.push(videoFigure(bili[1], bili[2]));
        i++; continue;
      }

      // 标题
      var h = /^(#{1,6})\s+(.*)$/.exec(line);
      if (h) {
        var lv = h[1].length;
        out.push('<h' + lv + '>' + inline(h[2].replace(/\s*#+\s*$/, '')) + '</h' + lv + '>');
        i++; continue;
      }

      // 分隔线
      if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(line)) {
        out.push('<hr>'); i++; continue;
      }

      // 表格
      if (/\|/.test(line) && i + 1 < lines.length &&
          /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1]) && /-/.test(lines[i + 1])) {
        var head = splitRow(line);
        var align = splitRow(lines[i + 1]).map(function (c) {
          if (/^:.*:$/.test(c)) return ' style="text-align:center"';
          if (/:$/.test(c)) return ' style="text-align:right"';
          return '';
        });
        i += 2;
        var body = [];
        while (i < lines.length && /\|/.test(lines[i]) && lines[i].trim()) {
          body.push(splitRow(lines[i])); i++;
        }
        /* 五列及以上的宽表：窄屏改成「栏目名：内容」的卡片行，不用在表内横向拖动。 */
        var wide = head.length >= 5;
        /* 「作品 | 作者 | 播放 | 日期」这类作品表：窄屏每行改成「标题 / 作者 · 播放 · 日期」两行 */
        var works = !wide && /^作品$/.test(head[0].trim());
        var t = '<table' + (wide ? ' class="stack-sm"' : works ? ' class="tbl-works"' : '') + '><thead><tr>';
        head.forEach(function (c, k) { t += '<th' + (align[k] || '') + '>' + inline(c) + '</th>'; });
        t += '</tr></thead><tbody>';
        body.forEach(function (r) {
          t += '<tr>';
          for (var k = 0; k < head.length; k++) {
            t += '<td' + (align[k] || '') +
              (wide || works ? ' data-label="' + esc(head[k].replace(/[*`_]/g, '')) + '"' : '') +
              '>' + inline(r[k] || '') + '</td>';
          }
          t += '</tr>';
        });
        out.push(t + '</tbody></table>');
        continue;
      }

      // 引用
      if (/^\s*>/.test(line)) {
        var q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) {
          var ql = lines[i].replace(/^\s*>\s?/, '');
          /* 对白一人一行：「说话人：」开头的行另起一段，不与上一行拼成同一段 */
          if (q.length && q[q.length - 1].trim() && /^[^：:\s]{1,12}[：:]/.test(ql)) q.push('');
          q.push(ql); i++;
        }
        out.push('<blockquote>' + renderMarkdown(q.join('\n')) + '</blockquote>');
        continue;
      }

      // 列表
      if (/^(\s*)([-*+]|\d+[.)])\s+/.test(line)) {
        out.push(listBlock());
        continue;
      }

      // 段落
      var p = [];
      while (i < lines.length && lines[i].trim() &&
             !/^(#{1,6}\s|\s*>|\s*([-*+]|\d+[.)])\s|\s*(```|~~~)|@\[(?:bilibili|哔哩哔哩)\]\(|@\[gallery\]\s*$|@\[原文\]\()/.test(lines[i]) &&
             !/^\s*([-*_])\s*(\1\s*){2,}$/.test(lines[i])) {
        p.push(lines[i].trim()); i++;
      }
      if (p.length) out.push('<p>' + inline(p.join(' ')) + '</p>');
      else i++;
    }
    return out.join('\n');
  }

  /* 引用块里「说话人：台词」的说话人加角色色 */
  function markSpeakers(box) {
    box.querySelectorAll('blockquote > p').forEach(function (p) {
      var first = p.firstChild;
      if (!first || first.nodeType !== 3) return;
      var m = /^([^：:\s]{1,12})([：:])/.exec(first.nodeValue);
      if (!m) return;
      var c = speakerColor(m[1]);
      if (!c) return;
      var span = document.createElement('span');
      span.className = 'who';
      span.style.setProperty('--who', c);
      span.textContent = m[1] + m[2];
      first.nodeValue = first.nodeValue.slice(m[0].length);
      p.insertBefore(span, first);
      p.classList.add('line');
    });
  }

  /* ─────────── 索引 ─────────── */

  function buildIndex(node, parentPath) {
    if (node.type === 'file') {
      state.index.push(node);
      state.byPath[node.path] = node;
      return;
    }
    if (node.path !== undefined) state.dirByPath[node.path] = node;
    (node.children || []).forEach(function (c) { buildIndex(c, node.path); });
  }

  /* 把正文中的资料文件名和裸 URL 变成可点链接。 */
  function linkifyRefs(container) {
    var baseMap = {};
    state.index.forEach(function (f) {
      baseMap[f.name] = f.path;
      baseMap[f.stem] = f.path;
    });

    container.querySelectorAll('code').forEach(function (el) {
      var t = el.textContent.trim();
      var target = null;
      if (state.byPath[t]) target = t;
      else if (baseMap[t]) target = baseMap[t];
      else {
        var cleaned = t.replace(/^[《`]|[》`]$/g, '');
        if (baseMap[cleaned]) target = baseMap[cleaned];
      }
      if (target) {
        var a = document.createElement('a');
        a.href = '#/' + target;
        a.textContent = t;
        a.className = 'ref-link';
        el.replaceWith(a);
      }
    });

    var names = Object.keys(baseMap).filter(function (name) {
      return /\.(?:md|txt)$/i.test(name);
    }).sort(function (a, b) { return b.length - a.length; });
    var escapeRe = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    var filePart = names.map(escapeRe).join('|');
    /* 正文里的 B 站 BV 号、专栏 cv 号、NGA tid 也直接做成外链 */
    var plainRef = new RegExp('https?:\\/\\/[^\\s<>"”）)\\]}，。；、]+|\\bBV[0-9A-Za-z]{10}\\b|\\bcv\\d{5,}\\b|\\btid=\\d{5,}\\b|' + filePart, 'g');
    var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    var textNodes = [];
    while (walker.nextNode()) {
      var parent = walker.currentNode.parentElement;
      if (!parent || parent.closest('a, code, pre, script, style')) continue;
      if (plainRef.test(walker.currentNode.nodeValue)) textNodes.push(walker.currentNode);
      plainRef.lastIndex = 0;
    }
    textNodes.forEach(function (node) {
      var text = node.nodeValue;
      var frag = document.createDocumentFragment();
      var last = 0;
      text.replace(plainRef, function (match, offset) {
        frag.appendChild(document.createTextNode(text.slice(last, offset)));
        var a = document.createElement('a');
        a.textContent = match;
        var ext = /^https?:\/\//i.test(match) ? match
          : /^BV/.test(match) ? 'https://www.bilibili.com/video/' + match
          : /^cv/.test(match) ? 'https://www.bilibili.com/read/' + match
          : /^tid=/.test(match) ? 'https://bbs.nga.cn/read.php?' + match : null;
        if (ext) {
          a.href = ext;
          a.target = '_blank';
          a.rel = 'noopener';
        } else {
          a.href = '#/' + baseMap[match];
          a.className = 'ref-link';
        }
        frag.appendChild(a);
        last = offset + match.length;
        return match;
      });
      frag.appendChild(document.createTextNode(text.slice(last)));
      node.replaceWith(frag);
      plainRef.lastIndex = 0;
    });
  }

  function normalizeRelativePath(baseFile, href) {
    var raw = href.split('#')[0].split('?')[0];
    try { raw = decodeURIComponent(raw); } catch (_) {}
    if (raw.indexOf('资料库/') === 0) return raw.slice('资料库/'.length);
    var parts = baseFile.split('/');
    parts.pop();
    raw.split('/').forEach(function (part) {
      if (!part || part === '.') return;
      if (part === '..') parts.pop();
      else parts.push(part);
    });
    return parts.join('/');
  }

  function repositoryFilePath(href) {
    if (!/^https?:\/\//i.test(href)) return '';
    var url;
    try { url = new URL(href); } catch (_) { return ''; }
    var path = url.pathname;
    try { path = decodeURIComponent(path); } catch (_) {}
    var marker = '/资料库/';
    var at = path.indexOf(marker);
    if (at < 0) return '';
    var target = path.slice(at + marker.length);
    return /\.(?:md|txt)$/i.test(target) ? target : '';
  }

  /* 库内资料一律走站内路由；即使旧正文留下 GitHub Raw 地址，也不离开当前网站。 */
  function resolveContentLinks(container, currentPath) {
    container.querySelectorAll('a[href]').forEach(function (a) {
      var href = a.getAttribute('href') || '';
      if (!href || /^(?:mailto:|#\/|\/\/)/i.test(href)) return;
      if (href.charAt(0) === '#') return;
      var target = repositoryFilePath(href);
      if (!target && !/^https?:\/\//i.test(href)) target = normalizeRelativePath(currentPath, href);
      if (!target) return;
      if (state.byPath[target]) {
        a.href = '#/' + target;
        a.removeAttribute('target');
        a.removeAttribute('rel');
        a.classList.add('ref-link');
      } else if (!/^https?:\/\//i.test(href)) {
        a.removeAttribute('href');
        a.classList.add('broken-ref');
        a.title = '资料库中未找到目标文件：' + target;
      }
    });
  }

  /* 把配图铺到正文里：优先落在场景切换处，避免一次性堆在开头。 */
  function spreadImages(blocks, breaks, images, anchors) {
    if (!images || !images.length) return blocks.join('');
    var slots = [], used = {};
    /* 带 after 的图/视频（after=剧本里的整行原文，nth=该行第几次出现，默认第 1 次）
       直接落在那一行之后；图找不到锚点就退回均匀分布，视频找不到锚点放到全文末尾。 */
    var free = [];
    images.forEach(function (img) {
      var obj = img && typeof img === 'object';
      var hit = obj && img.after && anchors && anchors[img.after];
      var at = hit ? hit[(img.nth || 1) - 1] : undefined;
      if (at !== undefined) { slots.push({ at: at + 1, img: img, ord: slots.length }); return; }
      if (obj && img.bv) { slots.push({ at: blocks.length, img: img, ord: slots.length }); return; }
      free.push(img);
    });
    images = free;
    for (var n = 0; n < images.length; n++) {
      var want = Math.round(blocks.length * (n + 1) / (images.length + 1));
      var limit = Math.max(6, Math.round(blocks.length * 0.08));   // 就近吸附，但不许跑太远
      var best = -1, dist = Infinity;
      for (var k = 0; k < breaks.length; k++) {
        var d = Math.abs(breaks[k] - want);
        if (!used[breaks[k]] && d < dist) { dist = d; best = breaks[k]; }
      }
      if (best < 0 || dist > limit) best = want;
      used[best] = 1;
      slots.push({ at: best, img: images[n], ord: slots.length });
    }
    // 位置相同的按原顺序：先插后面的，前面的就会排在更前
    slots.sort(function (x, y) { return (y.at - x.at) || (y.ord - x.ord); });
    slots.forEach(function (sl) {
      var html;
      if (sl.img && sl.img.bv) {
        html = videoFigure(sl.img.bv, sl.img.title);
      } else {
        var src = typeof sl.img === 'string' ? sl.img : sl.img.src;
        var cap = typeof sl.img === 'string' ? '' : (sl.img.caption || '');
        html = '<figure class="sc-figure"><img src="' + esc(src) + '" alt="' + esc(cap || '场面图') +
          '" loading="lazy" referrerpolicy="no-referrer">' +
          (cap ? '<figcaption>' + esc(cap) + '</figcaption>' : '') + '</figure>';
      }
      blocks.splice(Math.max(0, Math.min(sl.at, blocks.length)), 0, html);
    });
    return blocks.join('');
  }

  /* 视角叙述 txt：整段整段的长文，按段落排，短行当阶段小标题。 */
  function renderProse(src, images) {
    var lines = String(src).replace(/\r\n?/g, '\n').split('\n'), out = [], breaks = [];
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].trim();
      if (!t) continue;
      if (t.length <= 16 && !/[。！？，、]/.test(t)) {
        breaks.push(out.length);
        out.push('<h2 class="pr-h">' + esc(t) + '</h2>');
      } else {
        breaks.push(out.length);
        out.push('<p class="pr-p">' + esc(t) + '</p>');
      }
    }
    return '<div class="prose">' + spreadImages(out, breaks, images) + '</div>';
  }

  /* 剧本 txt：说话人、场景提示与旁注分开排版。不改动资料库里的原文，
     只是把「姓名：台词」这样的纯文本行渲染成可读的对白。 */
  function renderScript(src, images) {
    var lines = String(src).replace(/\r\n?/g, '\n').split('\n');
    var out = [], breaks = [], gap = false, anchors = {};
    function push(cls, html) {
      out.push('<p class="' + cls + (gap ? ' is-break' : '') + '">' + html + '</p>');
      gap = false;
    }
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/\s+$/, '');
      if (!line.trim()) { gap = true; continue; }
      var t = line.trim(), m, before = out.length;
      if ((m = /^\*{2,3}(.+?)\*{2,3}$/.exec(t))) {            // ***整段说明***
        push('sc-note', esc(m[1]));
      } else if ((m = /^#\s*(.+)$/.exec(t))) {                 // 行首 # ：独白
        push('sc-aside', esc(m[1]));
      } else if ((m = /^\*\s*(.+)$/.exec(t))) {                // 行首 * ：笔记本上的字
        push('sc-memo', esc(m[1]));
      } else if (/^[（(]/.test(t)) {                           // （动作、镜头、画面内文字）
        if (gap) breaks.push(out.length);
        push('sc-act', esc(t));
      } else if ((m = /^([^：:，。！？\s]{1,24})[：:](.*)$/.exec(line))) {
        var body = m[2].trim(), inner = '';
        /* 「姓名：#……」「姓名：（动作）#……」是心里话。
           注意 F# 这类和弦不能误伤——# 必须紧跟在冒号或右括号之后。 */
        var mono = /^([（(][^）)]*[）)])?\s*#\s*(.+)$/.exec(body);
        if (mono) { inner = ' is-inner'; body = (mono[1] || '') + mono[2]; }
        var wc = speakerColor(m[1]);
        out.push('<p class="sc-line' + inner + (gap ? ' is-break' : '') + '"><span class="sc-who"' +
          (wc ? ' style="--who:' + wc + '"' : '') + '>' + esc(m[1]) + '</span><span class="sc-say">' + esc(body) + '</span></p>');
        gap = false;
      } else {                                                 // 场景、时间、地点
        if (gap) breaks.push(out.length);
        push('sc-scene', esc(t));
      }
      if (out.length > before) (anchors[t] = anchors[t] || []).push(before);
    }
    return '<div class="script">' + spreadImages(out, breaks, images, anchors) + '</div>';
  }

  /* 剧本文件的头部：官方场面图、话数标题、梗概与制作名单。
     数据来自 assets/episode-meta.json。 */
  function renderEpisodeHead(meta, title) {
    if (!meta) return '';
    var cover = (meta.images || [])[0];
    var shots = '';
    if (cover) {
      var coverSrc = typeof cover === 'string' ? cover : cover.src;
      shots = '<figure class="ep-cover"><img src="' + esc(coverSrc) + '" alt="' +
        esc(title) + '" loading="lazy" referrerpolicy="no-referrer"></figure>';
    }
    var links = (meta.links || []).map(function (l) {
      return '<a class="ep-link" href="' + esc(l.href) + '">' + esc(l.text) + '</a>';
    }).join('');
    var staff = '';
    if (meta.staff) {
      staff = Object.keys(meta.staff).map(function (k) {
        return '<div><dt>' + esc(k) + '</dt><dd>' + esc(meta.staff[k]) + '</dd></div>';
      }).join('');
      staff = '<dl class="ep-staff">' + staff + '</dl>';
    }
    return '<header class="ep-head">' +
      (meta.deprecated ? '<div class="ep-deprecated">⚠ ' + esc(meta.deprecated) + '</div>' : '') +
      (meta.ep ? '<div class="ep-no">第 ' + esc(String(meta.ep)) + ' 集</div>' : '') +
      '<h1 class="ep-title">' + esc(title) + '</h1>' +
      (meta.titleJa ? '<div class="ep-title-ja">' + esc(meta.titleJa) + '</div>' : '') +
      shots +
      (meta.synopsis ? '<p class="ep-syn">' + esc(meta.synopsis) + '</p>' : '') +
      (meta.quote ? '<blockquote class="ep-quote">' + esc(meta.quote) + '</blockquote>' : '') +
      staff +
      (links ? '<nav class="ep-links">' + links + '</nav>' : '') +
      (meta.bili ? '<a class="ep-src" href="https://www.bilibili.com/bangumi/play/ep' +
        encodeURIComponent(meta.bili.ep) + '" target="_blank" rel="noopener">B 站观看正片' +
        (meta.bili.badge ? '（' + esc(meta.bili.badge) + '）' : '') + '</a>' : '') +
      (meta.source ? '<a class="ep-src" href="' + esc(meta.source) +
        '" target="_blank" rel="noopener">官方网站 Story 页</a>' : '') +
      '</header>';
  }

  function guardImages(container) {
    container.querySelectorAll('img').forEach(function (img) {
      // 视频封面在 <button> 里，替换掉会破坏点击播放；它自身有底板兜底。
      if (img.closest('.video-poster')) return;
      img.addEventListener('error', function () {
        if (img.dataset.failed) return;
        img.dataset.failed = '1';
        // 原地址已经失败，再给一个指向它的链接只会得到同一个错误；只留一行说明。
        var a = document.createElement('span');
        a.className = 'media-fallback';
        // 带上图注，图挂了也知道这里本来是什么
        var label = (img.getAttribute('alt') || '').trim();
        a.textContent = label ? label + '（图片暂不可用）' : '配图暂不可用';
        img.replaceWith(a);
      });
    });
  }

  /* ─────────── 侧栏树 ─────────── */

  /*
   * manifest 已由 build_manifest.py 按自然顺序和专题策划顺序生成。
   * 前端必须原样使用该顺序；若再次按文件名排序，会把 AveMujica
   * 排到 MyGO!!!!! 前面，并破坏同类型资料的相邻关系。
   */
  function orderedChildren(children) {
    return (children || []).slice();
  }

  function buildTree() {
    var root = $('tree');
    root.innerHTML = '';
    orderedChildren(state.manifest.tree.children).forEach(function (c) {
      root.appendChild(nodeEl(c, 0));
    });
  }

  function nodeEl(node, depth) {
    var wrap = document.createElement('div');
    wrap.className = 'node';
    wrap.dataset.path = node.path;

    /* 文件行是真正的链接（可聚焦、Enter 打开、可在新标签页打开）；目录行是可操作的按钮。 */
    var row = document.createElement(node.type === 'dir' ? 'div' : 'a');
    row.className = 'row ' + (node.type === 'dir' ? 'dir' : 'file');
    row.dataset.path = node.path;
    if (node.type === 'file') row.href = '#/' + encPath(node.path);

    if (node.type === 'dir') {
      var n = countFiles(node);
      var status = DIR_STATUS[node.path] || '';
      var hint = status ? DIR_STATUS_HINT[status] : '';
      row.innerHTML = SVG.chev + SVG.dir +
        '<span class="label">' + esc(node.name) + '</span>' +
        (status ? '<span class="lock-wrap ' + status + '" title="' + hint + '" aria-label="' + hint + '">' +
                  dirStatusBadge(status) + '</span>' : '') +
        '<span class="count">' + n + '</span>';
      var dc = depth === 0 ? colorFor(node.name) : null;
      if (dc) { row.classList.add('char'); row.style.setProperty('--cc', dc); }
      if (status) {
        row.classList.add('status-' + status);
        row.title = node.name + ' — ' + hint;
      }
      var kids = document.createElement('div');
      kids.className = 'children';
      orderedChildren(node.children).forEach(function (c) { kids.appendChild(nodeEl(c, depth + 1)); });
      row.setAttribute('role', 'button');
      row.tabIndex = 0;
      row.setAttribute('aria-expanded', 'false');
      function toggleDir(e) {
        e.stopPropagation();
        wrap.classList.toggle('open');
        row.setAttribute('aria-expanded', wrap.classList.contains('open') ? 'true' : 'false');
        go(node.path);
      }
      row.addEventListener('click', toggleDir);
      row.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleDir(e); }
      });
      wrap.appendChild(row);
      wrap.appendChild(kids);
      if (depth === 0 && /^00_/.test(node.name)) wrap.classList.add('open');
    } else {
      row.innerHTML = '<span style="width:13px;flex:none"></span>' + fileIcon(node.ext) +
        '<span class="label' + (node.deprecated ? ' is-old' : '') + '">' + esc(displayName(node)) + '</span>' + oldTag(node);
      row.title = node.title || node.name;
      row.addEventListener('click', function (e) {
        e.stopPropagation();
        if (window.matchMedia('(max-width:860px)').matches) closeNav();
      });
      wrap.appendChild(row);
    }
    return wrap;
  }

  function countFiles(node) {
    var n = 0;
    (node.children || []).forEach(function (c) {
      n += c.type === 'file' ? 1 : countFiles(c);
    });
    return n;
  }

  function highlightTree(path) {
    document.querySelectorAll('.row.active').forEach(function (r) {
      r.classList.remove('active');
    });
    if (!path) return;
    var row = Array.prototype.find.call(document.querySelectorAll('.row[data-path]'), function (el) {
      return el.dataset.path === path;
    });
    if (!row) return;
    row.classList.add('active');
    var p = row.closest('.node');
    while (p) {
      if (p.classList.contains('node')) {
        p.classList.add('open');
        var pr = p.querySelector(':scope > .row.dir');
        if (pr) pr.setAttribute('aria-expanded', 'true');
      }
      p = p.parentElement ? p.parentElement.closest('.node') : null;
    }
    var box = $('tree'), r = row.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (r.top < b.top + 8 || r.bottom > b.bottom - 8) {
      row.scrollIntoView({ block: 'center' });
    }
  }

  /* ─────────── 搜索 ─────────── */

  var SEARCH_ALIAS = { '长崎爽世': '长崎素世', '爽世': '素世' };

  function runSearch(q) {
    q = q.trim().toLowerCase();
    var tree = $('tree');
    $('clearBtn').hidden = !q;

    if (!q) { buildTree(); highlightTree(state.current); return; }

    var qs = [q];
    // 译名别名：说话人映射里已有的「爽世」写法，也要能搜到「素世」
    Object.keys(SEARCH_ALIAS).forEach(function (a) {
      if (q.indexOf(a) >= 0) qs.push(q.split(a).join(SEARCH_ALIAS[a]));
    });
    var hits = state.index.filter(function (f) {
      var hay = (f.name + ' ' + f.path + ' ' + (f.title || '')).toLowerCase();
      return qs.some(function (x) { return hay.indexOf(x) >= 0; });
    });

    tree.innerHTML = '';
    if (!hits.length) {
      tree.innerHTML = '<div class="empty">没有匹配「' + esc(q) + '」的文件名或标题。搜索只查文件名与标题，不查正文。</div>';
      return;
    }

    hits.slice(0, 120).forEach(function (f) {
      var row = document.createElement('a');
      row.className = 'row file';
      row.dataset.path = f.path;
      row.href = '#/' + encPath(f.path);
      var nm = displayName(f);
      var k = nm.toLowerCase().indexOf(q);
      var label = k >= 0
        ? esc(nm.slice(0, k)) + '<span class="hit">' + esc(nm.slice(k, k + q.length)) +
          '</span>' + esc(nm.slice(k + q.length))
        : esc(nm);
      row.innerHTML = '<span style="width:13px;flex:none"></span>' + fileIcon(f.ext) +
        '<span class="label">' + label + '</span>';
      row.title = f.path;
      row.addEventListener('click', function () {
        if (window.matchMedia('(max-width:860px)').matches) closeNav();
      });
      tree.appendChild(row);
    });

    if (hits.length > 120) {
      var more = document.createElement('div');
      more.className = 'empty';
      more.textContent = '还有 ' + (hits.length - 120) + ' 条结果…';
      tree.appendChild(more);
    }
  }

  /* ─────────── 面包屑 ─────────── */

  function crumb(path, extra) {
    var el = $('crumb');
    var html = '<a href="#/">' + esc(LIB) + '</a>';
    if (path) {
      var parts = path.split('/'), acc = [];
      parts.forEach(function (p, k) {
        acc.push(p);
        var last = k === parts.length - 1;
        html += '<span class="sep">/</span>';
        html += last
          ? '<span class="cur">' + esc(last && /\.(md|txt)$/i.test(p) ? p : p) + '</span>'
          : '<a href="#/' + esc(acc.join('/')) + '">' + esc(p) + '</a>';
      });
    }
    if (extra) html += '<span class="meta">' + esc(extra) + '</span>';
    el.innerHTML = html;
  }

  function restoreScroll(path) {
    var key = path || '';
    var pos = Object.prototype.hasOwnProperty.call(state.scrolls, key) ? state.scrolls[key] : 0;
    requestAnimationFrame(function () {
      if (state.current === key) restorePos(pos);
    });
  }

  /* ─────────── 视图：首页 ─────────── */

  function viewHome() {
    crumb('', '北京时间 ' + state.manifest.generated + ' 生成');
    var s = state.manifest.stats;
    var kids = state.manifest.tree.children || [];
    var dirs = kids.filter(function (c) { return c.type === 'dir'; });
    var files = kids.filter(function (c) { return c.type === 'file'; });

    var chars = dirs.filter(function (d) { return colorFor(d.name); });
    var others = dirs.filter(function (d) { return !colorFor(d.name); });

    var h = '<div class="hero home-hero">' +
      '<div class="hero-art" aria-hidden="true">' +
      '<img src="' + PORTRAIT['高松灯'] + '" alt="" loading="lazy" onerror="this.remove()">' +
      '<img src="' + PORTRAIT['丰川祥子'] + '" alt="" loading="lazy" onerror="this.remove()">' +
      '</div>' +
      '<p class="kicker">角色 · 剧情 · 设定 · 解析</p>' +
      '<h1><span class="h-mygo">MyGO!!!!!</span><span class="h-x">×</span>' +
      '<span class="h-mujica">Ave Mujica</span><span class="h-lib">资料库</span></h1>' +
      '<p class="lede">角色人设、剧情逐集、官方设定与社区解析 —— 按文件夹结构浏览。</p>' +
      '</div>' +
      '<div class="stats">' +
      '<div class="stat"><b>' + s.files + '</b><span>个文件</span></div>' +
      '<div class="stat"><b>' + s.dirs + '</b><span>个目录</span></div>' +
      '<div class="stat"><b>' + (s.bytes / 1048576).toFixed(1) + '</b><span>MB 文本</span></div>' +
      '<div class="stat"><b>' + chars.length + '</b><span>位角色</span></div>' +
      '</div>';

    function cards(list) {
      return '<div class="cards">' + list.map(function (d) {
        var c = colorFor(d.name);
        var role = roleFor(d.name);
        var img = portraitFor(d.name);
        return '<a class="card' + (c ? ' char-card' : '') + '" href="#/' + esc(d.path) + '"' +
          (c ? ' style="--cc:' + c + '"' : '') + '>' +
          (img ? '<img class="card-art" src="' + img + '" alt="" loading="lazy" onerror="this.remove()">' : '') +
          '<span class="cn">' + esc(displayDirName(d.name)) + '</span>' +
          '<span class="cs">' + (role ? esc(role) + ' · ' : '') + countFiles(d) + ' 个文件</span>' +
          '</a>';
      }).join('') + '</div>';
    }

    if (others.length) h += '<div class="sec-h">剧情与总览</div>' + cards(others);
    if (chars.length) h += '<div class="sec-h">角色</div>' + cards(chars);

    if (files.length) {
      h += '<div class="sec-h">根目录文件</div><ul class="filelist">' +
        files.map(fileRow).join('') + '</ul>';
    }

    $('content').innerHTML = h;
    $('toc').innerHTML = '';
    highlightTree(null);
    restoreScroll('');
  }

  function fileRow(f) {
    return '<li><a href="#/' + esc(f.path) + '">' + fileIcon(f.ext) +
      '<span class="fn"><b' + (f.deprecated ? ' class="is-old"' : '') + '>' + esc(displayName(f)) + '</b>' + oldTag(f) +
      (f.summary ? '<span>' + esc(f.summary) + '</span>' : '') +
      '</span><span class="fsz"><span>' + fmtSize(f.size) + '</span>' +
      (f.updated ? '<span>北京时间 ' + esc(f.updated) + '</span>' : '') +
      '</span></a></li>';
  }

  /* ─────────── 视图：文件夹 ─────────── */

  function viewDir(node) {
    crumb(node.path, countFiles(node) + ' 个文件');
    var c = colorFor(node.name);
    var role = roleFor(node.name);

    var h = '<div class="hero"><h1>' + esc(displayDirName(node.name)) + '</h1>';
    if (role) h += '<p class="lede">' + esc(role) + '</p>';
    h += '</div>';

    var dirs = orderedChildren((node.children || []).filter(function (x) { return x.type === 'dir'; }));
    var files = orderedChildren((node.children || []).filter(function (x) { return x.type === 'file'; }));

    if (dirs.length) {
      h += '<div class="sec-h">子目录</div><div class="cards">' + dirs.map(function (d) {
        return '<a class="card" href="#/' + esc(d.path) + '"' +
          (c ? ' style="--cc:' + c + '"' : '') + '>' +
          '<span class="cn">' + esc(displayDirName(d.name)) + '</span>' +
          '<span class="cs">' + countFiles(d) + ' 个文件</span></a>';
      }).join('') + '</div>';
    }
    if (files.length) {
      h += '<div class="sec-h">文件</div><ul class="filelist">' +
        files.map(fileRow).join('') + '</ul>';
    }

    $('content').innerHTML = h;
    $('toc').innerHTML = '';
    highlightTree(node.path);
    restoreScroll(node.path);
  }

  /* ─────────── 视图：文件 ─────────── */

  /* 每个文件页的标题下方写明最后更新时间（北京时间，精确到分钟）。
     数据来自 manifest 的 updated 字段，由 tools/build_manifest.py 按 Git 历史生成。 */
  function addStamp(box, node) {
    if (!node.updated) return;
    var html = '<p class="file-stamp">更新于北京时间 ' + esc(node.updated) +
      (node.changed ? ' · 最近改动：' + esc(node.changed) : '') + '</p>';
    var anchor = box.querySelector('.ep-head') || box.querySelector('h1');
    if (anchor) anchor.insertAdjacentHTML('afterend', html);
    else box.insertAdjacentHTML('afterbegin', html);
  }

  function viewFile(node) {
    crumb(node.path, fmtSize(node.size) + ' · ' + node.chars.toLocaleString() + ' 字' +
      (node.updated ? ' · 更新于北京时间 ' + node.updated : ''));
    highlightTree(node.path);

    function paint(text) {
      var box = $('content');
      if (node.ext === 'md') {
        box.className = 'content md';
        box.innerHTML = renderMarkdown(text);
        markSpeakers(box);
        linkifyRefs(box);
        resolveContentLinks(box, node.path);
        guardImages(box);
        buildToc(box);
        resolveHeadingLinks(box);
      } else {
        var epMeta = (state.episodeMeta || {})[node.path];
        var plainTitle = displayName(node).replace(/^第\s*\d+\s*集\s*·\s*/, '');
        if (epMeta) {
          var prose = epMeta.layout === 'prose';
          box.className = 'content script-view' + (prose ? ' prose-view' : '');
          var bodyImages = (epMeta.images || []).slice(1).concat(epMeta.videos || []);
          box.innerHTML = renderEpisodeHead(epMeta, epMeta.title || plainTitle) +
            (prose ? renderProse(text, bodyImages) : renderScript(text, bodyImages));
          guardImages(box);
          resolveContentLinks(box, node.path);
        } else {
          box.className = 'content';
          box.innerHTML = '<h1 style="font-size:22px;margin:4px 0 14px">' +
            esc(displayName(node)) + '</h1>' +
            '<div class="txt">' + esc(text) + '</div>';
        }
        $('toc').innerHTML = '';
      }
      /* 已废弃的文件：整篇加删除线并在顶部提示，只作素材来源。 */
      if (node.deprecated) {
        box.classList.add('is-deprecated');
        if (!box.querySelector('.ep-deprecated')) {
          box.insertAdjacentHTML('afterbegin', '<div class="ep-deprecated">⚠ ' + esc(node.deprecated) + '</div>');
        }
      }
      addStamp(box, node);
      restoreScroll(node.path);
    }

    if (state.cache[node.path]) { paint(state.cache[node.path]); return; }
    var offlineContent = window.__BD_OFFLINE_DATA__ && window.__BD_OFFLINE_DATA__.content;
    if (offlineContent && Object.prototype.hasOwnProperty.call(offlineContent, node.path)) {
      state.cache[node.path] = offlineContent[node.path];
      paint(offlineContent[node.path]);
      return;
    }

    $('main').scrollTop = 0;
    $('content').className = 'content';
    $('content').innerHTML = '<div class="loading"><i class="spin"></i>载入中…</div>';
    $('toc').innerHTML = '';

    fetch(LIB + '/' + encPath(node.path))
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      })
      .catch(function (err) {
        // 断网时从离线包取这一篇
        return loadOfflinePack().then(function (d) {
          var c = d.content && d.content[node.path];
          if (typeof c !== 'string') throw err;
          return c;
        }, function () { throw err; });
      })
      .then(function (t) {
        state.cache[node.path] = t;
        if (state.current === node.path) paint(t);
      })
      .catch(function (e) {
        if (state.current !== node.path) return;
        $('content').innerHTML = '<div class="errbox">载入失败：' + esc(e.message) +
          '<br><small style="color:var(--tx-faint)">' + esc(node.path) + '</small></div>';
      });
  }

  /* ─────────── 右侧大纲 ─────────── */

  var tocLinks = [], tocHeads = [];

  function buildToc(box) {
    var hs = box.querySelectorAll('h2, h3, h4');
    var toc = $('toc');
    closeOutline();
    $('outlineFab').hidden = true;
    if (hs.length < 2) { toc.innerHTML = ''; tocLinks = []; $('outlineList').innerHTML = ''; return; }

    var html = '<div class="toc-h">本文大纲</div>';
    tocHeads = [];
    hs.forEach(function (h, k) {
      var id = 'h-' + k;
      h.id = id;
      tocHeads.push(h);
      var lv = h.tagName === 'H2' ? '' : (h.tagName === 'H3' ? ' lv3' : ' lv4');
      html += '<a href="#' + id + '" class="t' + lv + '" data-i="' + k + '">' +
        esc(h.textContent) + '</a>';
    });
    toc.innerHTML = html;
    tocLinks = Array.prototype.slice.call(toc.querySelectorAll('a'));

    tocLinks.forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var t = tocHeads[+a.dataset.i];
        if (t) scrollToHead(t);
      });
    });
    /* 右栏在 1180px 以下被隐藏：同一份大纲另给一个浮动入口，点开是底部抽屉。 */
    $('outlineList').innerHTML = html.replace('<div class="toc-h">本文大纲</div>', '');
    $('outlineList').querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var t = tocHeads[+a.dataset.i];
        closeOutline();
        if (t) scrollToHead(t);
      });
    });
    $('outlineFab').hidden = false;
    spy();
  }

  var outlineOpener = null;
  function isOutlineOpen() { return $('outlineSheet').classList.contains('open'); }
  function closeOutline() {
    var sheet = $('outlineSheet');
    if (!sheet || !sheet.classList.contains('open')) return;
    sheet.classList.remove('open');
    sheet.setAttribute('aria-hidden', 'true');
    $('outlineScrim').classList.remove('show');
    $('outlineFab').setAttribute('aria-expanded', 'false');
    if (outlineOpener) outlineOpener.focus();
  }
  function openOutline() {
    var sheet = $('outlineSheet');
    outlineOpener = $('outlineFab');
    var cur = tocLinks.findIndex(function (a) { return a.classList.contains('on'); });
    $('outlineList').querySelectorAll('a').forEach(function (a, k) { a.classList.toggle('on', k === cur); });
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
    $('outlineScrim').classList.add('show');
    $('outlineFab').setAttribute('aria-expanded', 'true');
    var on = $('outlineList').querySelector('a.on');
    if (on) on.scrollIntoView({ block: 'center' });
    $('outlineClose').focus();
  }

  // 跳到某个位置：上方的懒加载图片会在跳转后才撑开，iOS Safari 没有滚动锚定，
  // 落点会被顶偏。所以直接跳过去，再跟着目标位置校正，直到连续一段时间不再变化；
  // 用户一碰屏幕就停。wantTop 每次重新计算目标 scrollTop
  var keepToken = 0;
  function keepScroll(wantTop) {
    var m = $('main'), start = Date.now(), stableSince = start, token = ++keepToken;
    function stop() { if (token === keepToken) keepToken++; }
    m.addEventListener('touchstart', stop, { once: true, passive: true });
    m.addEventListener('wheel', stop, { once: true, passive: true });
    // .main 设了 scroll-behavior: smooth，这里必须显式用 instant，否则每次校正都会重新起一段动画
    var first = wantTop();
    if (first !== null) m.scrollTo({ top: first, behavior: 'instant' });
    (function fix() {
      var now = Date.now();
      if (token !== keepToken || now - start > 8000 || now - stableSince > 1000) return;
      var want = wantTop();
      // 目标在页底之下时滚不过去，按滚到底算作到位
      if (want !== null) want = Math.max(0, Math.min(want, m.scrollHeight - m.clientHeight));
      if (want !== null && Math.abs(want - m.scrollTop) > 2) {
        stableSince = now;
        m.scrollTo({ top: want, behavior: 'instant' });
      }
      setTimeout(fix, 100);
    })();
  }

  /* 落点按粘顶路径栏的实际下缘算：路径栏换行变高、字号放大后标题也不会被盖住。 */
  function scrollToHead(t) {
    keepScroll(function () {
      var m = $('main'), bar = $('crumb');
      return m.scrollTop + t.getBoundingClientRect().top - bar.getBoundingClientRect().bottom - 12;
    });
  }

  /* 记住当前阅读位置：不存像素，存视口顶部第一个元素的序号和偏移，
     这样重新渲染、图片尚未加载时也能回到同一段内容 */
  function savePos() {
    var m = $('main'), viewTop = m.getBoundingClientRect().top;
    var els = $('content').querySelectorAll('*');
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      if (r.height && r.top >= viewTop - 1) return { top: m.scrollTop, idx: i, delta: r.top - viewTop };
    }
    return { top: m.scrollTop };
  }

  function restorePos(pos) {
    var m = $('main');
    keepToken++;   // 先停掉上一个页面还在进行的位置校正
    if (pos === undefined || pos === null) pos = 0;
    if (typeof pos === 'number') pos = { top: pos };
    if (pos.idx === undefined) { m.scrollTo({ top: pos.top, behavior: 'instant' }); return; }
    keepScroll(function () {
      var el = $('content').querySelectorAll('*')[pos.idx];
      if (!el) return pos.top;
      return m.scrollTop + el.getBoundingClientRect().top - m.getBoundingClientRect().top - pos.delta;
    });
  }

  function resolveHeadingLinks(box) {
    var heads = Array.prototype.slice.call(box.querySelectorAll('h2, h3, h4'));
    function key(s) {
      // 只留字母和数字：目录链接的 slug 往往去掉了全部标点（包括 、《》「」），标题里却带着。
      return (s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    }
    var contentsHead = heads.find(function (h) { return key(h.textContent) === '目录'; });
    // 行内目录条目多时会占掉大半屏，给它挂个类，宽屏下分栏排版
    if (contentsHead) {
      var tocList = contentsHead.nextElementSibling;
      if (tocList && tocList.tagName === 'UL') tocList.classList.add('inline-toc');
    }
    var contentsFab = $('contentsFab');
    contentsFab.hidden = !contentsHead;
    contentsFab.onclick = contentsHead ? function () {
      dropSameDocJumps();
      scrollToHead(contentsHead);
    } : null;
    box.querySelectorAll('a[href^="#"]:not([href^="#/"])').forEach(function (a) {
      var wanted = key(a.textContent);
      function findHead(needle) {
        if (!needle) return null;
        return heads.find(function (h) { return key(h.textContent) === needle; }) ||
          heads.find(function (h) {
            var heading = key(h.textContent);
            return heading.indexOf(needle) === 0 || needle.indexOf(heading) === 0;
          });
      }
      var target = findHead(wanted);
      if (!target) {
        var raw = a.getAttribute('href').slice(1);
        try { raw = decodeURIComponent(raw); } catch (_) {}
        target = findHead(key(raw));
      }
      if (!target) {
        // 找不到章节就不要留着一个会改写网址 hash 的死链接
        a.removeAttribute('href');
        a.classList.add('broken-ref');
        a.title = '章节未找到';
        return;
      }
      a.href = '#' + target.id;
      a.addEventListener('click', function (e) {
        e.preventDefault();
        pushJump(true);
        scrollToHead(target);
      });
      if (contentsHead && target !== contentsHead && !target.querySelector('.section-return')) {
        var back = document.createElement('button');
        back.type = 'button';
        back.className = 'section-return';
        back.textContent = '返回目录';
        back.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          dropSameDocJumps();
          scrollToHead(contentsHead);
        });
        target.appendChild(back);
      }
    });
  }

  function spy() {
    if (!tocLinks.length) return;
    var top = $('main').scrollTop + 70, cur = 0;
    for (var k = 0; k < tocHeads.length; k++) {
      if (tocHeads[k].offsetTop <= top) cur = k; else break;
    }
    tocLinks.forEach(function (a, k) { a.classList.toggle('on', k === cur); });
  }

  /* ─────────── 右下角按需返回 ───────────
     正文里发生跳转时才记一笔，供窄屏右下角的返回按钮使用：
       · 本页跳转（目录 → 章节）→「返回」，回到跳转前的滚动位置
       · 跨文件跳转（交叉引用）→「上一页」，回到来源文件及其滚动位置
     从侧栏、搜索、面包屑或浏览器后退进入的页面不算跳转，记录随即清空。 */

  var jumpStack = [];   // { path, top, label, sameDoc }
  var navByRef = false; // 本次 route() 是否由正文跳转链接触发

  function currentLabel() {
    var f = state.byPath[state.current];
    return f ? displayName(f) : (state.current || '首页');
  }

  function updateBackFab() {
    var fab = $('backFab');
    if (!fab) return;
    var last = jumpStack[jumpStack.length - 1];
    if (!last) { fab.hidden = true; return; }
    var tip = last.sameDoc ? '返回跳转前的位置' : '返回上一页：' + last.label;
    fab.hidden = false;
    fab.textContent = last.sameDoc ? '返回' : '上一页';
    fab.title = tip;
    fab.setAttribute('aria-label', tip);
  }

  function pushJump(sameDoc) {
    jumpStack.push({
      path: state.current,
      pos: savePos(),
      label: currentLabel(),
      sameDoc: !!sameDoc
    });
    if (jumpStack.length > 20) jumpStack.shift();
    updateBackFab();
  }

  /* 已用行内「返回目录」或目录按钮回到原处，同文件的跳转记录就失效了 */
  function dropSameDocJumps() {
    while (jumpStack.length && jumpStack[jumpStack.length - 1].sameDoc) jumpStack.pop();
    updateBackFab();
  }

  function popJump() {
    var last = jumpStack.pop();
    updateBackFab();
    if (!last) return;
    if (last.path === state.current) {
      restorePos(last.pos);
    } else {
      state.scrolls[last.path] = last.pos;
      navByRef = true;   // 返回本身不应清空更早的跳转记录
      go(last.path);
    }
  }

  /* ─────────── 路由 ─────────── */

  function go(path) {
    location.hash = path ? '#/' + path : '#/';
  }

  function route() {
    /* 页内标题锚点不属于文件路由；避免旧目录链接把正文误判成文件路径。 */
    if (location.hash && location.hash.indexOf('#/') !== 0) {
      if (state.current !== null) return;
      // 刷新时网址里只剩一个裸锚点（没有文件路径），按首页处理，不留空白正文
      try { history.replaceState(null, '', location.pathname + location.search + '#/'); } catch (_) {}
    }
    closePost();
    $('contentsFab').hidden = true;
    $('outlineFab').hidden = true;
    closeOutline();
    keepToken++;
    if (!navByRef) jumpStack.length = 0;
    navByRef = false;
    updateBackFab();
    if (state.current !== null) state.scrolls[state.current] = savePos();
    var raw = location.hash.replace(/^#\/?/, '');
    var path = '';
    try { path = decodeURIComponent(raw); } catch (e) { path = raw; }
    path = path.replace(/\/+$/, '');
    state.current = path;
    var cc = path ? colorFor(path.split('/')[0]) : null;
    if (cc) $('content').style.setProperty('--cc', cc);
    else $('content').style.removeProperty('--cc');
    $('content').classList.remove('is-deprecated');   // 废弃标记只属于当前这篇文件

    if (!path) { viewHome(); document.title = 'MyGO!!!!! × Ave Mujica 资料库'; return; }

    if (state.byPath[path]) {
      var f = state.byPath[path];
      viewFile(f);
      document.title = displayName(f) + ' — 资料库';
      return;
    }
    if (state.dirByPath[path]) {
      var d = state.dirByPath[path];
      viewDir(d);
      document.title = displayDirName(d.name) + ' — 资料库';
      return;
    }
    crumb(path);
    $('content').className = 'content';
    $('content').innerHTML = '<div class="errbox">找不到：' + esc(path) + '</div>';
    $('toc').innerHTML = '';
  }

  /* ─────────── 侧栏开关 / 主题 ─────────── */

  function openNav()  { document.body.classList.add('nav-open');  $('menuBtn').setAttribute('aria-expanded', 'true'); }
  function closeNav() { document.body.classList.remove('nav-open'); $('menuBtn').setAttribute('aria-expanded', 'false'); }

  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem('theme'); } catch (e) {}
    var dark = saved ? saved === 'dark'
      : window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }

  /* ─────────── 阅读设置：字号 / 行距 ─────────── */

  var FS_STEPS = [0.86, 0.93, 1, 1.08, 1.17, 1.28, 1.4];
  var LH_DEFAULT = 1.9, LH_CHOICES = [1.7, 1.9, 2.1];
  var typeSet = { fs: 1, lh: LH_DEFAULT };

  function applyType() {
    var root = document.documentElement;
    root.style.setProperty('--rs', String(typeSet.fs));
    root.style.setProperty('--lh', String(typeSet.lh));
    var i = FS_STEPS.indexOf(typeSet.fs);
    var pct = Math.round(typeSet.fs * 100) + '%';
    var range = $('fsRange');
    range.value = String(i);
    range.setAttribute('aria-valuetext', pct);
    range.parentNode.style.setProperty('--p', (i / (FS_STEPS.length - 1) * 100) + '%');
    $('fsVal').textContent = pct;
    $('fsDown').disabled = i <= 0;
    $('fsUp').disabled = i >= FS_STEPS.length - 1;
    var segs = $('typePop').querySelectorAll('.tp-seg button');
    for (var k = 0; k < segs.length; k++) {
      segs[k].setAttribute('aria-checked', parseFloat(segs[k].dataset.lh) === typeSet.lh ? 'true' : 'false');
    }
  }
  function saveType() {
    try { localStorage.setItem('typeset', JSON.stringify(typeSet)); } catch (e) {}
  }
  function initType() {
    try {
      var s = JSON.parse(localStorage.getItem('typeset') || 'null');
      if (s && FS_STEPS.indexOf(s.fs) >= 0) typeSet.fs = s.fs;
      if (s && LH_CHOICES.indexOf(s.lh) >= 0) typeSet.lh = s.lh;
    } catch (e) {}
    applyType();

    var btn = $('typeBtn'), pop = $('typePop'), scrim = $('typeScrim');
    function isOpen() { return pop.classList.contains('open'); }
    function setOpen(open) {
      pop.classList.toggle('open', open);
      scrim.classList.toggle('show', open);
      pop.setAttribute('aria-hidden', open ? 'false' : 'true');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { closeNav(); }
    }
    btn.addEventListener('click', function (e) { e.stopPropagation(); setOpen(!isOpen()); });
    $('typeClose').addEventListener('click', function () { setOpen(false); btn.focus(); });
    scrim.addEventListener('click', function () { setOpen(false); });
    document.addEventListener('click', function (e) {
      if (isOpen() && !pop.contains(e.target) && !btn.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) { setOpen(false); btn.focus(); }
    });

    function setFs(i) {
      i = Math.max(0, Math.min(FS_STEPS.length - 1, i));
      if (FS_STEPS[i] === typeSet.fs) return;
      typeSet.fs = FS_STEPS[i]; applyType(); saveType();
    }
    $('fsDown').addEventListener('click', function () { setFs(FS_STEPS.indexOf(typeSet.fs) - 1); });
    $('fsUp').addEventListener('click', function () { setFs(FS_STEPS.indexOf(typeSet.fs) + 1); });
    $('fsRange').addEventListener('input', function () { setFs(parseInt(this.value, 10)); });
    pop.querySelector('.tp-seg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-lh]');
      if (!b) return;
      typeSet.lh = parseFloat(b.dataset.lh); applyType(); saveType();
    });
    $('typeReset').addEventListener('click', function () {
      typeSet = { fs: 1, lh: LH_DEFAULT }; applyType(); saveType();
    });
  }

  /* ─────────── 原文弹窗 ─────────── */

  var postBox = null, postReturn = null;
  function closePost() {
    if (!postBox || postBox.hidden) return;
    postBox.hidden = true;
    document.body.classList.remove('post-open');
    if (postReturn) postReturn.focus();
  }
  function openPost(card) {
    if (!postBox) {
      postBox = document.createElement('div');
      postBox.className = 'post-modal';
      postBox.hidden = true;
      postBox.innerHTML = '<div class="pm-scrim"></div>' +
        '<div class="pm-panel" role="dialog" aria-modal="true" aria-labelledby="pmTitle">' +
        '<div class="pm-head"><div><div class="pm-title" id="pmTitle"></div><div class="pm-meta"></div></div>' +
        '<button type="button" class="pm-close" aria-label="关闭">&times;</button></div>' +
        '<div class="pm-body md"></div></div>';
      document.body.appendChild(postBox);
      postBox.querySelector('.pm-scrim').addEventListener('click', closePost);
      postBox.querySelector('.pm-close').addEventListener('click', closePost);
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePost(); });
    }
    postReturn = card;
    var cc = $('content').style.getPropertyValue('--cc');
    if (cc) postBox.style.setProperty('--cc', cc); else postBox.style.removeProperty('--cc');
    postBox.querySelector('.pm-title').innerHTML = card.querySelector('.pc-t').innerHTML;
    var meta = card.querySelector('.pc-m');
    postBox.querySelector('.pm-meta').textContent = meta ? meta.textContent : '';
    var body = postBox.querySelector('.pm-body');
    body.innerHTML = card.querySelector('template').innerHTML;
    markSpeakers(body);
    body.querySelectorAll('a[href^="http"]').forEach(function (a) { a.target = '_blank'; a.rel = 'noopener'; });
    body.scrollTop = 0;
    postBox.hidden = false;
    document.body.classList.add('post-open');
    postBox.querySelector('.pm-close').focus();
  }

  /* ─────────── 启动 ─────────── */

  function boot() {
    initTheme();
    initType();

    $('themeBtn').addEventListener('click', function () {
      var d = document.documentElement.dataset.theme === 'dark';
      document.documentElement.dataset.theme = d ? 'light' : 'dark';
      try { localStorage.setItem('theme', d ? 'light' : 'dark'); } catch (e) {}
    });

    $('menuBtn').addEventListener('click', function () {
      document.body.classList.contains('nav-open') ? closeNav() : openNav();
    });
    $('scrim').addEventListener('click', closeNav);

    $('backFab').addEventListener('click', popJump);
    $('outlineFab').addEventListener('click', function () { isOutlineOpen() ? closeOutline() : openOutline(); });
    $('outlineClose').addEventListener('click', closeOutline);
    $('outlineScrim').addEventListener('click', closeOutline);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOutlineOpen()) closeOutline(); });

    /* 正文里跳去其它资料前记下来源；委托绑定，交叉引用与显式链接都能覆盖。 */
    // 点开原文卡片 → 弹窗看全文
    $('content').addEventListener('click', function (e) {
      var card = e.target && e.target.closest ? e.target.closest('.post-card') : null;
      if (!card) return;
      openPost(card);
    });

    // 点击视频封面 → 换成真正的播放器（带 autoplay，等同于直接点了播放）
    $('content').addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.video-poster') : null;
      if (!btn) return;
      var src = btn.getAttribute('data-player');
      if (!src) return;
      var frame = document.createElement('iframe');
      frame.src = src + '&autoplay=1';
      frame.title = btn.getAttribute('aria-label') || 'Bilibili 视频';
      frame.setAttribute('scrolling', 'no');
      frame.setAttribute('frameborder', '0');
      frame.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture');
      frame.setAttribute('allowfullscreen', '');
      btn.replaceWith(frame);
    });

    $('content').addEventListener('click', function (e) {
      var el = e.target;
      var a = el && el.closest ? el.closest('a[href^="#/"]') : null;
      if (!a || !$('content').contains(a)) return;
      var target = a.getAttribute('href').replace(/^#\//, '');
      try { target = decodeURIComponent(target); } catch (_) {}
      if (!target || target === state.current) return;
      navByRef = true;
      pushJump(false);
    });

    var t;
    $('search').addEventListener('input', function (e) {
      clearTimeout(t);
      var v = e.target.value;
      t = setTimeout(function () { runSearch(v); }, 120);
    });
    $('clearBtn').addEventListener('click', function () {
      $('search').value = ''; runSearch('');
      $('search').focus();
    });

    $('expandAll').addEventListener('click', function () {
      document.querySelectorAll('.tree .node').forEach(function (n) { n.classList.add('open'); });
    });
    $('collapseAll').addEventListener('click', function () {
      document.querySelectorAll('.tree .node').forEach(function (n) { n.classList.remove('open'); });
    });

    $('main').addEventListener('scroll', function () {
      if (tocLinks.length) requestAnimationFrame(spy);
    }, { passive: true });

    /* 搜索框里：↓ 进入结果，Enter 打开第一条 */
    $('search').addEventListener('keydown', function (e) {
      var first = $('tree').querySelector('a.row.file');
      if (e.key === 'ArrowDown' && first) { e.preventDefault(); first.focus(); }
      else if (e.key === 'Enter' && first && $('search').value.trim()) { e.preventDefault(); first.click(); }
    });
    $('tree').addEventListener('keydown', function (e) {
      var cur = document.activeElement;
      if (!cur || !cur.classList || !cur.classList.contains('row')) return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var rows = Array.prototype.filter.call($('tree').querySelectorAll('.row'), function (r) { return r.offsetParent !== null; });
      var i = rows.indexOf(cur), n = rows[i + (e.key === 'ArrowDown' ? 1 : -1)];
      if (n) { e.preventDefault(); n.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); $('search').focus(); }
    });

    document.addEventListener('keydown', function (e) {
      if ((e.key === '/' || (e.key === 'k' && (e.metaKey || e.ctrlKey))) &&
          document.activeElement !== $('search')) {
        e.preventDefault();
        // 只有手机抽屉需要先打开；桌面侧栏一直在，打开遮罩反而会挡住点击。
        if (window.matchMedia('(max-width:860px)').matches) openNav();
        $('search').focus(); $('search').select();
      }
      if (e.key === 'Escape') {
        if (document.activeElement === $('search')) { $('search').blur(); }
        closeNav();
      }
    });

    window.addEventListener('hashchange', route);

    /* file:// 等本地方式由 index.html 同步读入离线包；联网时只取清单，文章按需读取。 */
    var offlineData = window.__BD_OFFLINE_DATA__;
    var startup = offlineData
      ? Promise.resolve([offlineData.manifest, offlineData.videoMeta || {}, offlineData.episodeMeta || {}])
      : Promise.all([
          fetch('assets/manifest.json').then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
          }),
          fetch('assets/video-meta.json').then(function (r) {
            return r.ok ? r.json() : {};
          }).catch(function () { return {}; }),
          fetch('assets/episode-meta.json').then(function (r) {
            return r.ok ? r.json() : {};
          }).catch(function () { return {}; })
        ]).catch(function (err) {
          // 断网：回退到离线包（已被 Service Worker 预缓存）
          return loadOfflinePack().then(function (d) {
            return [d.manifest, d.videoMeta || {}, d.episodeMeta || {}];
          }, function () { throw err; });
        });

    startup.then(function (data) {
        var m = data[0];
        state.videoMeta = data[1];
        state.episodeMeta = data[2] || {};
        state.manifest = m;
        buildIndex(m.tree, '');
        buildTree();
        $('sidebarFoot').innerHTML =
          '<span>' + m.stats.files + ' 文件 · ' + (m.stats.bytes / 1048576).toFixed(1) + ' MB</span>' +
          '<span>按 / 搜索</span>';
        route();
      })
      .catch(function (e) {
        $('content').innerHTML = '<div class="errbox">目录清单载入失败：' + esc(e.message) +
          '<br><small style="color:var(--tx-faint)">本地阅读请完整下载项目，并保留 index.html 与 assets、资料库目录的相对位置。</small></div>';
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else { boot(); }
})();
