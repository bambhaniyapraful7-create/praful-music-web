
/* =========================================================
   PRAFUL MUSIC WEB - 3D RAINBOW PREMIUM PLAYER
   ALL SECTIONS RAINBOW GLOW
   SEARCH 30 + LOAD MORE 30
   QUEUE LOAD MORE
   PLAYER • QUALITY • RADIO • NEXT • PREVIOUS
   SHUFFLE • REPEAT • VOICE • PWA INSTALL
========================================================= */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const form = $("searchForm");
  const input = $("searchInput");
  const results = $("results");
  const statusBox = $("status");
  const playerElement = $("player");
  const placeholder = $("playerPlaceholder");

  const API_KEY = window.PRAFUL_CONFIG?.YOUTUBE_API_KEY;

  if (!form || !input || !results || !statusBox || !playerElement) {
    console.error("PRAFUL MUSIC: Required HTML elements missing.");
    return;
  }

  // ==========================================
  // GLOBAL VARIABLES
  // ==========================================

  let playbackQueue = [];
  let currentIndex = 0;
  let currentResults = [];

  // QUEUE LOAD MORE
  let queueVisibleCount = 5;
  const QUEUE_LOAD_STEP = 5;

  // SEARCH LOAD MORE
  let allSearchResults = [];
  let currentSearchQuery = "";
  let nextSearchPageToken = null;
  let searchVisibleCount = 30;
  let isLoadingMore = false;

  const SEARCH_VISIBLE_STEP = 30;

  let shuffleMode = false;
  let repeatMode = false;
  let radioMode = false;
  let radioLoading = false;

  let ytPlayer = null;
  let playerReady = false;
  let pendingVideoId = null;
  let searchRequestNumber = 0;
  let voiceRecognition = null;
  let deferredInstallPrompt = null;

  const QUALITY_LEVELS = {
    highres: "2160p / High Resolution",
    hd2160: "2160p",
    hd1440: "1440p",
    hd1080: "1080p Full HD",
    hd720: "720p HD",
    large: "480p",
    medium: "360p",
    small: "240p",
    tiny: "144p"
  };

  // ==========================================
  // STATUS
  // ==========================================

  function setStatus(message) {
    statusBox.textContent = message;
  }

  function getCurrentSong() {
    return playbackQueue[currentIndex] || null;
  }

  function getThumbnail(song) {
    return song.thumbnail ||
      `https://i.ytimg.com/vi/${encodeURIComponent(song.videoId)}/mqdefault.jpg`;
  }

  function durationSeconds(duration) {
    const match = String(duration || "").match(
      /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/
    );

    if (!match) return 0;

    return Number(match[1] || 0) * 3600 +
      Number(match[2] || 0) * 60 +
      Number(match[3] || 0);
  }

  function makeButton(symbol, title, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = symbol;
    button.title = title;
    button.setAttribute("aria-label", title);
    button.addEventListener("click", action);
    return button;
  }

  // ==========================================
  // 🌈 ALL SECTION RAINBOW GLOW DESIGN
  // ==========================================

  function add3DPlayerDesign() {
    if ($("praful3DPlayerStyle")) return;

    const style = document.createElement("style");
    style.id = "praful3DPlayerStyle";

    style.textContent = `

      :root {
        --praful-rainbow: linear-gradient(
          120deg,
          #ff005d,
          #ff9900,
          #ffee00,
          #00e676,
          #00c8ff,
          #8b00ff,
          #ff005d
        );
      }

      /* GLOBAL RAINBOW BACKGROUND EFFECT */

      body {
        background-attachment: fixed;
      }

      /* RAINBOW HEADINGS */

      h1, h2, h3,
      .library-section h2,
      #nowPlayingTitle {
        background: var(--praful-rainbow);
        background-size: 300% 300%;
        background-clip: text;
        -webkit-background-clip: text;
        color: transparent !important;
        animation: prafulAllRainbow 7s linear infinite;
        text-shadow: 0 0 12px rgba(255,0,200,.35);
      }

      /* ALL BUTTONS */

      button {
        color: #fff !important;
        font-weight: 800 !important;
        cursor: pointer;
        transition: .3s ease;
      }

      button:hover {
        transform: translateY(-2px) scale(1.02);
        box-shadow:
          0 0 12px #ff00cc,
          0 0 24px #00dfff,
          0 0 35px #8b00ff;
      }

      /* SEARCH AND INPUT */

      input, select, textarea {
        transition: .3s ease;
      }

      input:focus,
      select:focus,
      textarea:focus {
        outline: 2px solid #ff00cc !important;
        box-shadow:
          0 0 10px #ff00cc,
          0 0 20px #00dfff !important;
      }

      /* RAINBOW SECTIONS */

      .library-section,
      .video-card,
      .queue-item,
      .praful-quality-box {
        position: relative;
        border: 1px solid rgba(255,0,200,.45) !important;
        box-shadow:
          0 0 8px rgba(255,0,200,.25),
          0 0 16px rgba(0,200,255,.18);
        transition: .3s ease;
      }

      .library-section:hover,
      .video-card:hover,
      .queue-item:hover {
        box-shadow:
          0 0 14px #ff00cc,
          0 0 24px #00dfff,
          0 0 32px #8b00ff;
      }

      /* RAINBOW 3D PLAYER */

      .praful-3d-player {
        position: relative !important;
        isolation: isolate;
        perspective: 1200px;
        padding: 5px;
        margin: 14px auto;
        border-radius: 22px;
        background: var(--praful-rainbow);
        background-size: 300% 300%;
        animation: prafulAllRainbow 7s ease infinite;
        box-shadow:
          0 0 14px rgba(255,49,95,.45),
          0 0 35px rgba(139,44,255,.25),
          0 18px 45px rgba(0,0,0,.5);
        transform-style: preserve-3d;
      }

      .praful-3d-player::before {
        content: "";
        position: absolute;
        inset: -5px;
        border-radius: 26px;
        background: var(--praful-rainbow);
        filter: blur(17px);
        opacity: .45;
        z-index: -1;
        animation: praful3DPulse 3s ease-in-out infinite;
      }

      .praful-3d-player #player {
        position: relative !important;
        z-index: 1;
        width: 100% !important;
        aspect-ratio: 16 / 9 !important;
        overflow: hidden;
        border-radius: 17px;
        background: #000;
      }

      .praful-3d-player iframe {
        width: 100% !important;
        height: 100% !important;
        border: 0 !important;
        border-radius: 17px !important;
      }

      /* QUALITY BOX */

      .praful-quality-box {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        padding: 13px;
        margin: 12px 0;
        border-radius: 15px;
        background: rgba(255,49,95,.08);
      }

      .praful-quality-box label {
        font-weight: 700;
        color: inherit;
      }

      .praful-quality-box select {
        min-width: 150px;
        max-width: 100%;
        padding: 10px 14px;
        border: 2px solid #ff315f;
        border-radius: 12px;
        background: #16070d;
        color: #fff;
        font-size: 14px;
        font-weight: 700;
        outline: none;
      }

      .praful-quality-note {
        width: 100%;
        margin: 0;
        font-size: 12px;
        opacity: .75;
        line-height: 1.5;
      }

      /* QUEUE LOAD MORE */

      .load-more-queue,
      .load-more-search {
        display: block;
        width: 90%;
        max-width: 360px;
        margin: 18px auto;
        padding: 14px 20px;
        color: #fff !important;
        font-size: 15px;
        font-weight: 900;
        letter-spacing: 1px;
        border: 2px solid #fff !important;
        border-radius: 30px;
        background: var(--praful-rainbow) !important;
        background-size: 400% 400% !important;
        animation: prafulAllRainbow 4s ease infinite;
        box-shadow:
          0 0 12px #ff00cc,
          0 0 25px #8b00ff,
          0 0 35px #00dfff;
        cursor: pointer;
        transition: transform .25s ease;
      }

      .load-more-queue:hover,
      .load-more-search:hover {
        transform: scale(1.05);
      }

      .load-more-search:disabled {
        opacity: .65;
        cursor: wait;
      }

      /* RAINBOW ANIMATIONS */

      @keyframes prafulAllRainbow {
        0% { background-position: 0% 50%; }
        50% { background-position: 100% 50%; }
        100% { background-position: 0% 50%; }
      }

      @keyframes praful3DPulse {
        0%, 100% { opacity: .22; }
        50% { opacity: .55; }
      }

      @media(max-width:600px) {
        .praful-3d-player {
          border-radius: 16px;
          padding: 4px;
        }

        .praful-3d-player #player,
        .praful-3d-player iframe {
          border-radius: 12px !important;
        }

        .praful-quality-box {
          align-items: stretch;
          flex-direction: column;
        }

        .praful-quality-box select {
          width: 100%;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .praful-3d-player,
        .praful-3d-player::before,
        .load-more-queue,
        .load-more-search {
          animation: none;
        }
      }
    `;

    document.head.appendChild(style);

    const playerWrap =
      playerElement.closest(".player-wrap") ||
      playerElement.parentElement;

    if (playerWrap) {
      playerWrap.classList.add("praful-3d-player");
    }
  }

  // ==========================================
  // YOUTUBE API
  // ==========================================

  function loadYouTubeAPI() {
    if (window.YT && window.YT.Player) {
      createYouTubePlayer();
      return;
    }

    if (!window.prafulYTCallbackSet) {
      window.prafulYTCallbackSet = true;

      const previousCallback = window.onYouTubeIframeAPIReady;

      window.onYouTubeIframeAPIReady = () => {
        if (typeof previousCallback === "function") {
          try {
            previousCallback();
          } catch (error) {
            console.warn(error);
          }
        }

        createYouTubePlayer();
      };
    }

    if (!$("youtubeIframeAPI")) {
      const script = document.createElement("script");
      script.id = "youtubeIframeAPI";
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;

      script.onerror = () => {
        setStatus("❌ YouTube Player API load nahi hui.");
      };

      document.head.appendChild(script);
    }
  }

  function createYouTubePlayer() {
    if (ytPlayer || !window.YT || !window.YT.Player) return;

    try {
      ytPlayer = new YT.Player("player", {
        width: "100%",
        height: "100%",

        playerVars: {
          autoplay: 1,
          playsinline: 1,
          rel: 0,
          enablejsapi: 1,
          origin: window.location.origin
        },

        events: {
          onReady: () => {
            playerReady = true;
            setStatus("✅ YouTube Player Ready.");

            if (pendingVideoId) {
              ytPlayer.loadVideoById(pendingVideoId);
            }

            refreshQualityOptions();
          },

          onStateChange: event => {
            if (
              window.YT &&
              event.data === YT.PlayerState.ENDED
            ) {
              handleSongEnded();
            }

            if (
              window.YT &&
              (
                event.data === YT.PlayerState.PLAYING ||
                event.data === YT.PlayerState.CUED
              )
            ) {
              refreshQualityOptions();
            }
          },

          onError: event => {
            const messages = {
              2: "Video ID galat hai.",
              5: "YouTube HTML5 player error.",
              100: "Video private, unavailable ya delete ho chuka hai.",
              101: "Video owner ne embedding band ki hai.",
              150: "Video owner ne embedding band ki hai.",
              153: "YouTube ko referrer nahi mila."
            };

            setStatus(
              "❌ " +
              (messages[event.data] ||
                "YouTube playback error: " + event.data)
            );

            console.error("YouTube Error:", event.data);

            if (
              playbackQueue.length > 1 &&
              [100, 101, 150].includes(event.data)
            ) {
              playNextSong();
            }
          }
        }
      });
    } catch (error) {
      console.error(error);
      ytPlayer = null;
      playerReady = false;
      setStatus("❌ Player create nahi hua. HTML player check karein.");
    }
  }

  // ==========================================
  // QUALITY CONTROL
  // ==========================================

  function refreshQualityOptions() {
    const select = $("qualitySelect");
    if (!select || !playerReady || !ytPlayer) return;

    let available = [];

    try {
      available = ytPlayer.getAvailableQualityLevels() || [];
    } catch (error) {
      console.warn("Quality list unavailable:", error);
    }

    const previousValue = select.value;
    select.replaceChildren();

    const autoOption = document.createElement("option");
    autoOption.value = "auto";
    autoOption.textContent = "⚡ Auto";
    select.appendChild(autoOption);

    available.forEach(level => {
      if (!QUALITY_LEVELS[level]) return;

      const option = document.createElement("option");
      option.value = level;
      option.textContent = QUALITY_LEVELS[level];
      select.appendChild(option);
    });

    if (
      previousValue !== "auto" &&
      available.includes(previousValue)
    ) {
      select.value = previousValue;
    } else {
      select.value = "auto";
    }
  }

  function changeVideoQuality() {
    const select = $("qualitySelect");

    if (!select || !playerReady || !ytPlayer) {
      setStatus("Pehle video play karein.");
      return;
    }

    const quality = select.value;

    if (quality === "auto") {
      setStatus("⚡ Auto quality selected. YouTube quality khud choose karega.");
      return;
    }

    let available = [];

    try {
      available = ytPlayer.getAvailableQualityLevels() || [];
    } catch (error) {
      console.warn(error);
    }

    if (!available.includes(quality)) {
      setStatus("Ye quality is video mein available nahi hai.");
      refreshQualityOptions();
      return;
    }

    try {
      ytPlayer.setPlaybackQuality(quality);

      setStatus(
        "🎚 " + QUALITY_LEVELS[quality] +
        " quality ka request bheja gaya. YouTube ise ignore bhi kar sakta hai."
      );
    } catch (error) {
      console.error(error);
      setStatus("Quality change request available nahi hai.");
    }
  }

  // ==========================================
  // PLAY SONG
  // ==========================================

  function playSong(song, queue = null, index = 0) {
    if (!song || !song.videoId) return;

    if (queue && queue.length) {
      playbackQueue = [...queue];
      currentIndex = Math.max(
        0,
        Math.min(index, queue.length - 1)
      );
    } else {
      playbackQueue = [song];
      currentIndex = 0;
    }

    pendingVideoId = song.videoId;

    playerElement.hidden = false;
    playerElement.style.display = "block";
    playerElement.style.width = "100%";
    playerElement.style.aspectRatio = "16 / 9";

    if (placeholder) {
      placeholder.hidden = true;
      placeholder.style.display = "none";
    }

    add3DPlayerDesign();
    loadYouTubeAPI();

    if (playerReady && ytPlayer) {
      ytPlayer.loadVideoById(song.videoId);
    }

    renderQueue();
    updateNowPlaying();

    setStatus("▶ Loading: " + song.title);

    document.querySelector(".player-section")?.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
  }

  function updateNowPlaying() {
    const box = $("nowPlayingTitle");
    const song = getCurrentSong();

    if (box) {
      box.textContent = song
        ? "♫ " + song.title
        : "♫ Nothing playing";
    }
  }

  // ==========================================
  // NEXT / PREVIOUS
  // ==========================================

  function playNextSong() {
    if (!playbackQueue.length) {
      setStatus("Queue khaali hai.");
      return;
    }

    if (shuffleMode && playbackQueue.length > 1) {
      let next = currentIndex;

      while (next === currentIndex) {
        next = Math.floor(Math.random() * playbackQueue.length);
      }

      currentIndex = next;
    } else {
      currentIndex++;

      if (currentIndex >= playbackQueue.length) {
        if (radioMode) {
          loadRadioSongs();
          return;
        }

        currentIndex = 0;
      }
    }

    playSong(
      playbackQueue[currentIndex],
      playbackQueue,
      currentIndex
    );
  }

  function playPreviousSong() {
    if (!playbackQueue.length) return;

    if (
      playerReady &&
      ytPlayer &&
      ytPlayer.getCurrentTime() > 3
    ) {
      ytPlayer.seekTo(0, true);
      return;
    }

    currentIndex--;

    if (currentIndex < 0) {
      currentIndex = playbackQueue.length - 1;
    }

    playSong(
      playbackQueue[currentIndex],
      playbackQueue,
      currentIndex
    );
  }

  function handleSongEnded() {
    if (repeatMode) {
      ytPlayer.seekTo(0, true);
      ytPlayer.playVideo();
    } else if (playbackQueue.length > 1 || radioMode) {
      playNextSong();
    } else {
      setStatus("Gaana khatam ho gaya.");
    }
  }

  // ==========================================
  // QUEUE
  // ==========================================

  function addToQueue(song) {
    if (!song?.videoId) return;

    if (
      playbackQueue.some(item => item.videoId === song.videoId)
    ) {
      setStatus("Gaana queue mein pehle se hai.");
      return;
    }

    playbackQueue.push(song);
    renderQueue();
    setStatus("➕ Queue mein add ho gaya.");
  }

  function removeFromQueue(index) {
    if (index === currentIndex) {
      setStatus("Playing song ko pehle change karein.");
      return;
    }

    playbackQueue.splice(index, 1);

    if (index < currentIndex) currentIndex--;

    renderQueue();
    updateNowPlaying();
  }

  // ==========================================
  // QUEUE LOAD MORE
  // ==========================================

  function renderQueue() {
    const box = $("queueResults");
    if (!box) return;

    box.replaceChildren();

    if (!playbackQueue.length) {
      box.textContent = "♫ Queue khaali hai.";
      queueVisibleCount = 5;
      return;
    }

    const visibleSongs = playbackQueue.slice(
      0,
      queueVisibleCount
    );

    visibleSongs.forEach((song, index) => {
      const row = document.createElement("div");
      row.className = "queue-item";

      const image = document.createElement("img");
      image.src = getThumbnail(song);
      image.alt = song.title;
      image.loading = "lazy";

      const title = document.createElement("span");
      title.textContent =
        (index === currentIndex ? "▶ " : "") + song.title;

      row.append(
        image,
        title,
        makeButton("▶", "Play", () =>
          playSong(song, playbackQueue, index)
        ),
        makeButton("✕", "Remove", () =>
          removeFromQueue(index)
        )
      );

      box.appendChild(row);
    });

    if (queueVisibleCount < playbackQueue.length) {
      const loadMore = document.createElement("button");

      loadMore.type = "button";
      loadMore.className = "load-more-queue";
      loadMore.textContent = "🌈 ✨ LOAD MORE ✨";

      loadMore.addEventListener("click", () => {
        queueVisibleCount += QUEUE_LOAD_STEP;
        renderQueue();
      });

      box.appendChild(loadMore);
    }

    if (queueVisibleCount > 5) {
      const showLess = document.createElement("button");

      showLess.type = "button";
      showLess.className = "load-more-queue";
      showLess.textContent = "⬆ SHOW LESS";

      showLess.addEventListener("click", () => {
        queueVisibleCount = 5;
        renderQueue();
      });

      box.appendChild(showLess);
    }
  }

  // ==========================================
  // YOUTUBE SEARCH API + PAGINATION
  // ==========================================

  async function fetchSongs(query, pageToken = "") {
    if (!API_KEY) {
      throw new Error(
        "config.js mein PRAFUL_CONFIG.YOUTUBE_API_KEY nahi mili."
      );
    }

    const searchURL = new URL(
      "https://www.googleapis.com/youtube/v3/search"
    );

    const params = {
      part: "snippet",
      type: "video",
      maxResults: "50",
      safeSearch: "strict",
      regionCode: "IN",
      relevanceLanguage: "hi",
      q: query,
      key: API_KEY
    };

    if (pageToken) {
      params.pageToken = pageToken;
    }

    searchURL.search = new URLSearchParams(params).toString();

    const response = await fetch(searchURL);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error?.message || "YouTube search failed."
      );
    }

    const ids = (data.items || [])
      .map(item => item.id?.videoId)
      .filter(Boolean);

    if (!ids.length) {
      return {
        songs: [],
        nextPageToken: data.nextPageToken || null
      };
    }

    const detailsURL = new URL(
      "https://www.googleapis.com/youtube/v3/videos"
    );

    detailsURL.search = new URLSearchParams({
      part: "contentDetails",
      id: ids.join(","),
      key: API_KEY
    }).toString();

    const detailsResponse = await fetch(detailsURL);
    const details = await detailsResponse.json();

    if (!detailsResponse.ok) {
      throw new Error(
        details.error?.message || "Video details failed."
      );
    }

    const durations = new Map(
      (details.items || []).map(video => [
        video.id,
        durationSeconds(video.contentDetails?.duration)
      ])
    );

    const songs = (data.items || [])
      .filter(item => {
        const id = item.id?.videoId;

        // Minimum 2 minutes
        return id && (durations.get(id) || 0) >= 120;
      })
      .map(item => ({
        videoId: item.id.videoId,
        title: item.snippet?.title || "Unknown Song",
        channel: item.snippet?.channelTitle || "",
        thumbnail:
          item.snippet?.thumbnails?.medium?.url ||
          item.snippet?.thumbnails?.default?.url || ""
      }));

    return {
      songs,
      nextPageToken: data.nextPageToken || null
    };
  }

  // ==========================================
  // SEARCH FIRST 30 RESULTS
  // ==========================================

  async function searchSongs(query) {
    query = String(query || "").trim();

    if (!query) {
      setStatus("Gaane ka naam likhein.");
      return;
    }

    const requestNumber = ++searchRequestNumber;

    currentSearchQuery = query;
    nextSearchPageToken = null;
    searchVisibleCount = 30;
    isLoadingMore = false;

    allSearchResults = [];
    currentResults = [];

    setStatus("🔍 Gaane search ho rahe hain...");
    results.replaceChildren();

    try {
      const page = await fetchSongs(query);

      if (requestNumber !== searchRequestNumber) return;

      allSearchResults = page.songs;
      currentResults = allSearchResults;
      nextSearchPageToken = page.nextPageToken;

      renderResults(allSearchResults);

      setStatus(
        allSearchResults.length
          ? "✅ " +
            Math.min(30, allSearchResults.length) +
            " gaane dikh rahe hain."
          : "Koi gaana nahi mila."
      );

    } catch (error) {
      if (requestNumber !== searchRequestNumber) return;

      console.error(error);
      setStatus("❌ " + error.message);
    }
  }

  // ==========================================
  // SEARCH LOAD MORE 30
  // ==========================================

  async function loadMoreSearchResults() {
    if (isLoadingMore) return;

    if (!nextSearchPageToken) {
      setStatus("Aur naye results available nahi hain.");
      return;
    }

    const requestNumber = searchRequestNumber;
    const targetCount =
      searchVisibleCount + SEARCH_VISIBLE_STEP;

    isLoadingMore = true;
    renderResults(allSearchResults);
    setStatus("⏳ Aur gaane load ho rahe hain...");

    try {
      while (
        allSearchResults.length < targetCount &&
        nextSearchPageToken
      ) {
        const page = await fetchSongs(
          currentSearchQuery,
          nextSearchPageToken
        );

        if (requestNumber !== searchRequestNumber) return;

        nextSearchPageToken = page.nextPageToken;

        const existingIds = new Set(
          allSearchResults.map(song => song.videoId)
        );

        page.songs.forEach(song => {
          if (!existingIds.has(song.videoId)) {
            allSearchResults.push(song);
            existingIds.add(song.videoId);
          }
        });
      }

      if (requestNumber !== searchRequestNumber) return;

      searchVisibleCount = Math.min(
        targetCount,
        allSearchResults.length
      );

      currentResults = allSearchResults;

      renderResults(allSearchResults);

      setStatus(
        "✅ " + searchVisibleCount + " gaane dikh rahe hain."
      );

    } catch (error) {
      if (requestNumber !== searchRequestNumber) return;

      console.error(error);
      setStatus("❌ " + error.message);

    } finally {
      if (requestNumber === searchRequestNumber) {
        isLoadingMore = false;
        renderResults(allSearchResults);
      }
    }
  }

  // ==========================================
  // SEARCH RESULTS DISPLAY
  // ==========================================

  function renderResults(songs) {
    results.replaceChildren();

    if (!songs.length) {
      results.textContent = "Koi result nahi mila.";
      return;
    }

    const visibleSongs = songs.slice(
      0,
      searchVisibleCount
    );

    visibleSongs.forEach((song, index) => {
      const card = document.createElement("article");
      card.className = "video-card";

      const image = document.createElement("img");
      image.src = getThumbnail(song);
      image.alt = song.title;
      image.loading = "lazy";

      const info = document.createElement("div");
      info.className = "info";

      const heading = document.createElement("h3");
      heading.textContent = song.title;

      const channel = document.createElement("p");
      channel.textContent = song.channel;

      const buttons = document.createElement("div");
      buttons.className = "card-buttons";

      buttons.append(
        makeButton("▶", "Play", () =>
          playSong(song, allSearchResults, index)
        ),
        makeButton("➕", "Add to Queue", () =>
          addToQueue(song)
        )
      );

      info.append(heading, channel, buttons);
      card.append(image, info);

      results.appendChild(card);
    });

    // LOAD MORE BUTTON

    if (
      searchVisibleCount < songs.length ||
      nextSearchPageToken
    ) {
      const loadMore = document.createElement("button");

      loadMore.type = "button";
      loadMore.className = "load-more-search";
      loadMore.disabled = isLoadingMore;

      loadMore.textContent = isLoadingMore
        ? "⏳ LOADING..."
        : "🌈 ✨ LOAD MORE ✨";

      loadMore.addEventListener("click", async () => {
        if (isLoadingMore) return;

        // Show already fetched hidden results first
        if (
          songs.length - searchVisibleCount >=
          SEARCH_VISIBLE_STEP
        ) {
          searchVisibleCount += SEARCH_VISIBLE_STEP;

          renderResults(allSearchResults);

          setStatus(
            "✅ " + searchVisibleCount + " gaane dikh rahe hain."
          );

          return;
        }

        await loadMoreSearchResults();
      });

      results.appendChild(loadMore);
    }

    // SHOW LESS BUTTON

    if (searchVisibleCount > 30) {
      const showLess = document.createElement("button");

      showLess.type = "button";
      showLess.className = "load-more-search";
      showLess.textContent = "⬆ SHOW LESS";

      showLess.addEventListener("click", () => {
        searchVisibleCount = 30;
        renderResults(allSearchResults);
        setStatus("Pehle 30 gaane dikhaye ja rahe hain.");
      });

      results.appendChild(showLess);
    }
  }

  // ==========================================
  // RADIO
  // ==========================================

  async function loadRadioSongs() {
    if (radioLoading) return;

    radioLoading = true;
    setStatus("📻 Radio naye gaane search kar raha hai...");

    try {
      const query = input.value.trim() || "Hindi hit songs";

      const radioPage = await fetchSongs(query + " songs");
      const songs = radioPage.songs;

      const currentId = getCurrentSong()?.videoId;

      const newSongs = songs.filter(
        song => song.videoId !== currentId
      );

      if (!newSongs.length) {
        radioMode = false;
        updateMusicButtons();
        setStatus("Radio ke liye naye gaane nahi mile.");
        return;
      }

      playbackQueue = newSongs;
      currentIndex = 0;
      queueVisibleCount = 5;

      playSong(newSongs[0], newSongs, 0);

    } catch (error) {
      radioMode = false;
      updateMusicButtons();
      setStatus("Radio error: " + error.message);

    } finally {
      radioLoading = false;
    }
  }

  // ==========================================
  // MUSIC CONTROLS
  // ==========================================

  function addControls() {
    if ($("extraMusicControls")) return;

    const panel = document.createElement("section");
    panel.id = "extraMusicControls";
    panel.className = "library-section";

    panel.innerHTML = `
      <h2>🎛 MUSIC CONTROL</h2>
      <p id="nowPlayingTitle">♫ Nothing playing</p>

      <div class="praful-quality-box">
        <label for="qualitySelect">🎬 VIDEO QUALITY</label>

        <select id="qualitySelect">
          <option value="auto">⚡ Auto</option>
        </select>

        <p class="praful-quality-note">
          Quality options video ke hisaab se badlenge.
          YouTube final playback quality khud control kar sakta hai.
        </p>
      </div>

      <div class="feature-buttons">
        <button id="radioBtn">📻 OFF</button>
        <button id="previousBtn">⏮</button>
        <button id="nextBtn">⏭</button>
        <button id="shuffleBtn">🔀 OFF</button>
        <button id="repeatBtn">🔁 OFF</button>
        <button id="lyricsBtn">🎤</button>
        <button id="trendingBtn">🔥</button>
      </div>
    `;

    document.querySelector(".player-section")
      ?.insertAdjacentElement("afterend", panel);

    const queue = document.createElement("section");
    queue.id = "queueSection";
    queue.className = "library-section";

    queue.innerHTML = `
      <h2>📂 QUEUE</h2>
      <div id="queueResults"></div>
    `;

    panel.insertAdjacentElement("afterend", queue);

    const voice = document.createElement("section");
    voice.id = "voiceInstallSection";
    voice.className = "library-section";

    voice.innerHTML = `
      <h2>🎙 VOICE / APP</h2>

      <div class="feature-buttons">
        <button id="voiceSearchBtn">🎙</button>
        <button id="installAppBtn" hidden>📱</button>
      </div>
    `;

    document.querySelector("footer")
      ?.insertAdjacentElement("beforebegin", voice);

    $("nextBtn").addEventListener("click", playNextSong);
    $("previousBtn").addEventListener("click", playPreviousSong);

    $("qualitySelect").addEventListener(
      "change",
      changeVideoQuality
    );

    $("shuffleBtn").addEventListener("click", () => {
      shuffleMode = !shuffleMode;
      updateMusicButtons();

      setStatus(shuffleMode ? "Shuffle ON." : "Shuffle OFF.");
    });

    $("repeatBtn").addEventListener("click", () => {
      repeatMode = !repeatMode;
      updateMusicButtons();

      setStatus(repeatMode ? "Repeat ON." : "Repeat OFF.");
    });

    $("radioBtn").addEventListener("click", () => {
      radioMode = !radioMode;
      updateMusicButtons();

      if (radioMode) {
        loadRadioSongs();
      } else {
        setStatus("Radio OFF.");
      }
    });

    $("lyricsBtn").addEventListener("click", () => {
      const song = getCurrentSong() || currentResults[0];

      if (!song) {
        setStatus("Pehle gaana search karein.");
        return;
      }

      window.open(
        "https://www.google.com/search?q=" +
        encodeURIComponent(song.title + " lyrics"),
        "_blank",
        "noopener"
      );
    });

    $("trendingBtn").addEventListener("click", () => {
      input.value = "trending Hindi songs";
      searchSongs(input.value);
    });

    $("voiceSearchBtn").addEventListener(
      "click",
      startVoiceSearch
    );

    $("installAppBtn").addEventListener(
      "click",
      installApp
    );
  }

  function updateMusicButtons() {
    [
      ["shuffleBtn", shuffleMode, "🔀"],
      ["repeatBtn", repeatMode, "🔁"],
      ["radioBtn", radioMode, "📻"]
    ].forEach(([id, active, symbol]) => {
      const button = $(id);
      if (!button) return;

      button.textContent = active
        ? symbol + " ON"
        : symbol + " OFF";

      button.classList.toggle("active", active);
    });
  }

  // ==========================================
  // VOICE SEARCH
  // ==========================================

  function startVoiceSearch() {
    const Recognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!Recognition) {
      setStatus("Voice Search supported nahi hai.");
      return;
    }

    voiceRecognition = new Recognition();
    voiceRecognition.lang = "hi-IN";
    voiceRecognition.interimResults = false;

    voiceRecognition.onstart = () => {
      setStatus("🎙 Bolna shuru karein.");
    };

    voiceRecognition.onresult = event => {
      input.value = event.results[0][0].transcript;
      searchSongs(input.value);
    };

    voiceRecognition.onerror = () => {
      setStatus("Microphone permission check karein.");
    };

    voiceRecognition.onend = () => {
      voiceRecognition = null;
    };

    try {
      voiceRecognition.start();
    } catch (error) {
      setStatus("Voice Search start nahi hua.");
    }
  }

  // ==========================================
  // PWA INSTALL
  // ==========================================

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstallPrompt = event;

    const button = $("installAppBtn");

    if (button) {
      button.hidden = false;
    }
  });

  async function installApp() {
    if (!deferredInstallPrompt) {
      setStatus("Chrome menu se Install app try karein.");
      return;
    }

    deferredInstallPrompt.prompt();

    await deferredInstallPrompt.userChoice;

    deferredInstallPrompt = null;
  }

  // ==========================================
  // EVENTS
  // ==========================================

  form.addEventListener("submit", event => {
    event.preventDefault();
    searchSongs(input.value);
  });

  document.querySelectorAll("[data-query]").forEach(button => {
    button.addEventListener("click", () => {
      input.value = button.dataset.query || "";
      searchSongs(input.value);
    });
  });

  // ==========================================
  // INITIALIZE
  // ==========================================

  function initialize() {
    playerElement.hidden = false;
    playerElement.style.display = "block";
    playerElement.style.width = "100%";
    playerElement.style.aspectRatio = "16 / 9";

    if (placeholder) {
      placeholder.hidden = false;
    }

    add3DPlayerDesign();
    addControls();
    renderQueue();
    updateMusicButtons();
    updateNowPlaying();

    setStatus("🔍 Gaana search karne ke liye upar likhein.");
  }

  initialize();

})();

/* ==========================================
   PRAFUL MUSIC THEME SYSTEM
========================================== */

(function () {
  const picker = document.getElementById("prafulTheme");

  if (!picker) return;

  const themes = [
    "rainbow",
    "pink",
    "red",
    "blue",
    "purple",
    "green",
    "gold",
    "neon",
    "black"
  ];

  function applyTheme(theme) {
    if (!themes.includes(theme)) {
      theme = "rainbow";
    }

    document.body.setAttribute("data-theme", theme);

    picker.value = theme;

    try {
      localStorage.setItem("praful_music_theme", theme);
    } catch (error) {}
  }

  let savedTheme = "rainbow";

  try {
    savedTheme =
      localStorage.getItem("praful_music_theme") || "rainbow";
  } catch (error) {}

  applyTheme(savedTheme);

  picker.addEventListener("change", function () {
    applyTheme(this.value);
  });
})();
