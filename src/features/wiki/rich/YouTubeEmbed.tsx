// YouTube 视频卡片：默认只显示海报与标题（不自动加载 iframe），点击后加载嵌入播放器。
import { useState } from 'react';

export interface YouTubeEmbedProps {
  videoId: string;
  title: string;
  channel?: string;
  url?: string;
  caption?: string;
}

export function YouTubeEmbed({ videoId, title, channel, url, caption }: YouTubeEmbedProps) {
  const [active, setActive] = useState(false);
  const href = url ?? `https://www.youtube.com/watch?v=${videoId}`;

  return (
    <figure className="wiki-youtube">
      <div className="wiki-youtube__frame">
        {active ? (
          <iframe
            className="wiki-youtube__iframe"
            src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            className="wiki-youtube__poster"
            onClick={() => setActive(true)}
            aria-label={`播放视频：${title}`}
          >
            <img
              className="wiki-youtube__thumb"
              src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
              alt=""
              loading="lazy"
              onError={(event) => {
                event.currentTarget.style.visibility = 'hidden';
              }}
            />
            <span className="wiki-youtube__shade" aria-hidden="true" />
            <span className="wiki-youtube__play" aria-hidden="true" />
            <span className="wiki-youtube__meta">
              <strong>{title}</strong>
              {channel ? <span>{channel}</span> : null}
            </span>
          </button>
        )}
      </div>
      <figcaption className="wiki-figcaption">
        {caption ? <span>{caption}</span> : null}
        <a href={href} target="_blank" rel="noreferrer">
          在 YouTube 打开
        </a>
      </figcaption>
    </figure>
  );
}
