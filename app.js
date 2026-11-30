
/* ==========================================
   PRAFUL BAMBHANIYA KI MUSIC WEB
   COMPLETE UPGRADE - SMART MUSIC SYSTEM
   Old Features + New Features
========================================== */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const form = $("searchForm");
  const input = $("searchInput");
  const results = $("results");
  const statusBox = $("status");
  const player = $("player");
  const placeholder = $("playerPlaceholder");

  const playlistResults = $("playlistResults");
  const favoriteResults = $("favoriteResults");
  const historyResults = $("historyResults");

  const key = window.PRAFUL_CONFIG?.YOUTUBE_API_KEY;

  if (!form || !input || !results || !statusBox || !player) {
    console.error("HTML elements missing. Check index.html.");
    return;
  }

  const STORAGE = {
    playlist: "praful_music_playlist",
    favorites: "praful_music_favorites",
    history: "praful_music_history",
    plays: "praful_music_play_counts",
    namedPlaylists: "praful_music_named_playlists",
    playLog: "praful_music_play_log",
    settings: "praful_music_settings"
  };

  let currentResults = [];
  let playbackQueue = [];
  let currentIndex = 0;
  let shuffleMode = false;
  let repeatMode = false;
  let radioMode = false;
  let ytPlayer = null;
  let pendingVideoId = null;
  let radioLoading = false;
  let deferredInstallPrompt = null;
  let sleepTimerId = null;
  let searchFilter = "all";

  // ==========================================
  // STORAGE
  // ==========================================

  function loadData(storageKey) {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey));
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  function saveData(storageKey, data) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
    } catch (error) {
      setStatus("Storage full ho sakta hai. Backup download karein.");
      console.error(error);
    }
  }

  function setStatus(message) {
    statusBox.textContent = message;
  }

  function getNamedPlaylists() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE.namedPlaylists));
      return data && typeof data === "object" && !Array.isArray(data)
        ? data
        : {};
    } catch {
      return {};
    }
  }

  function saveNamedPlaylists(data) {
    try {
      localStorage.setItem(STORAGE.namedPlaylists, JSON.stringify(data));
    } catch {
      setStatus("Playlist save nahi ho saki.");
    }
  }

  function getCurrentSong() {
    return playbackQueue[currentIndex] ||
      loadData(STORAGE.history)[0] ||
      null;
  }

  function uniqueSongs(songs) {
    const seen = new Set();

    return songs.filter(song => {
      if (!song?.videoId || seen.has(song.videoId)) return false;
      seen.add(song.videoId);
      return true;
    });
  }

  // ==========================================
  // YOUTUBE PLAYER
  // ==========================================

  function loadYouTubeAPI() {
    if (window.YT?.Player) {
      createYouTubePlayer();
      return;
    }

    if (!$("youtubeIframeAPI")) {
      const script = document.createElement("script");
      script.id = "youtubeIframeAPI";
      script.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(script);
    }

    const oldCallback = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = function () {
      if (typeof oldCallback === "function") oldCallback();
      createYouTubePlayer();
    };
  }

  function createYouTubePlayer() {
    if (ytPlayer || !window.YT?.Player) return;

    ytPlayer = new YT.Player(player, {
      events: {
        onReady: () => {
          if (pendingVideoId) {
            ytPlayer.loadVideoById(pendingVideoId);
          }
        },

        onStateChange: event => {
          if (event.data === YT.PlayerState.ENDED) {
            handleSongEnded();
          }
        },

        onError: () => {
          setStatus("Video play nahi ho saka. Agla gaana try karein.");

          if (playbackQueue.length > 1) {
            playNextSong();
          }
        }
      }
    });
  }

  // ==========================================
  // LISTENING HISTORY AND STATISTICS
  // ==========================================

  function updatePlayCount(song) {
    const counts = loadData(STORAGE.plays);
    const found = counts.find(item => item.videoId === song.videoId);

    if (found) {
      found.count = (found.count || 0) + 1;
      found.song = song;
    } else {
      counts.push({
        videoId: song.videoId,
        count: 1,
        song
      });
    }

    counts.sort((a, b) => b.count - a.count);
    saveData(STORAGE.plays, counts);
    renderTopTen();
  }

  function recordPlay(song) {
    const now = Date.now();

    const history = loadData(STORAGE.history)
      .filter(item => item.videoId !== song.videoId);

    history.unshift({
      ...song,
      playedAt: now
    });

    saveData(STORAGE.history, history.slice(0, 100));

    const log = loadData(STORAGE.playLog);

    log.push({
      videoId: song.videoId,
      title: song.title,
      playedAt: now
    });

    saveData(STORAGE.playLog, log.slice(-3000));

    updatePlayCount(song);
  }

  function getStatistics() {
    const log = loadData(STORAGE.playLog);
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;

    const today = log.filter(item =>
      now - item.playedAt < day
    );

    const week = log.filter(item =>
      now - item.playedAt < 7 * day
    );

    const unique = new Set(
      log.map(item => item.videoId)
    );

    return {
      today: today.length,
      week: week.length,
      total: log.length,
      unique: unique.size
    };
  }

  // ==========================================
  // PLAY SONG
  // ==========================================

  function playSong(song, queue = null, index = 0) {
    if (!song?.videoId) return;

    if (queue?.length) {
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

    player.style.display = "block";
    player.hidden = false;

    if (placeholder) {
      placeholder.style.display = "none";
      placeholder.hidden = true;
    }

    if (ytPlayer?.loadVideoById) {
      ytPlayer.loadVideoById(song.videoId);
    } else {
      player.src =
        "https://www.youtube-nocookie.com/embed/" +
        encodeURIComponent(song.videoId) +
        "?autoplay=1&playsinline=1&enablejsapi=1";

      loadYouTubeAPI();
    }

    player.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });

    recordPlay(song);
    renderLibraries();
    renderQueue();

    setStatus("▶ " + song.title);
  }

  function playNextSong() {
    if (!playbackQueue.length) return;

    if (shuffleMode && playbackQueue.length > 1) {
      let next = currentIndex;

      while (next === currentIndex) {
        next = Math.floor(
          Math.random() * playbackQueue.length
        );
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
      if (ytPlayer) {
        ytPlayer.seekTo(0, true);
        ytPlayer.playVideo();
      }
      return;
    }

    if (playbackQueue.length > 1 || radioMode) {
      playNextSong();
    } else {
      setStatus("Gaana khatam ho gaya.");
    }
  }

  // ==========================================
  // QUEUE MANAGEMENT
  // ==========================================

  function addToQueue(song) {
    if (!song?.videoId) return;

    if (
      playbackQueue.some(item =>
        item.videoId === song.videoId
      )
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
      setStatus("Abhi chal raha gaana queue se nahi hata sakte.");
      return;
    }

    playbackQueue.splice(index, 1);

    if (index < currentIndex) {
      currentIndex--;
    }

    renderQueue();
    setStatus("Queue update ho gayi.");
  }

  // QUEUE WITH YOUTUBE THUMBNAILS

  function renderQueue() {
    const box = $("queueResults");
    if (!box) return;

    box.replaceChildren();

    if (!playbackQueue.length) {
      box.textContent = "Queue khaali hai.";
      return;
    }

    playbackQueue.forEach((song, index) => {
      const row = document.createElement("div");
      row.className = "queue-item";

      row.style.display = "flex";
      row.style.alignItems = "center";
      row.style.gap = "12px";
      row.style.padding = "10px";
      row.style.marginBottom = "10px";
      row.style.borderRadius = "12px";
      row.style.flexWrap = "wrap";

      const image = document.createElement("img");

      image.src = song.thumbnail ||
        `https://i.ytimg.com/vi/${encodeURIComponent(song.videoId)}/mqdefault.jpg`;

      image.alt = song.title || "Song Thumbnail";
      image.loading = "lazy";

      image.style.width = "120px";
      image.style.height = "68px";
      image.style.objectFit = "cover";
      image.style.borderRadius = "10px";
      image.style.flexShrink = "0";

      image.onerror = () => {
        image.src =
          `https://i.ytimg.com/vi/${encodeURIComponent(song.videoId)}/default.jpg`;
      };

      const name = document.createElement("span");

      name.textContent =
        (index === currentIndex ? "▶ " : "") +
        song.title;

      name.style.flex = "1";
      name.style.minWidth = "140px";

      const play = makeButton("▶", "Play", () => {
        playSong(song, playbackQueue, index);
      });

      const remove = makeButton("✕", "Remove", () => {
        removeFromQueue(index);
      });

      row.append(image, name, play, remove);
      box.appendChild(row);
    });
  }

  // ==========================================
  // PLAYLIST AND FAVORITES
  // ==========================================

  function addToPlaylist(song) {
    const playlist = loadData(STORAGE.playlist);

    if (
      playlist.some(item =>
        item.videoId === song.videoId
      )
    ) {
      setStatus("Gaana playlist mein pehle se hai.");
      return;
    }

    playlist.unshift(song);

    saveData(STORAGE.playlist, playlist);
    renderLibraries();

    setStatus("📂 Playlist mein add ho gaya.");
  }

  function toggleFavorite(song) {
    let favorites = loadData(STORAGE.favorites);

    const exists = favorites.some(item =>
      item.videoId === song.videoId
    );

    if (exists) {
      favorites = favorites.filter(item =>
        item.videoId !== song.videoId
      );

      setStatus("♡ Favorite se hata diya.");
    } else {
      favorites.unshift(song);
      setStatus("♥ Favorite mein save ho gaya.");
    }

    saveData(STORAGE.favorites, favorites);

    renderLibraries();
    renderSearchResults(currentResults);
  }

  function removeSong(storageKey, videoId) {
    const updated = loadData(storageKey).filter(item =>
      item.videoId !== videoId
    );

    saveData(storageKey, updated);

    renderLibraries();
    renderSearchResults(currentResults);
  }

  // ==========================================
  // BUTTON HELPER
  // ==========================================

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
  // SONG CARDS
  // ==========================================

  function createCard(song, type = "search", queue = null, index = 0) {
    const card = document.createElement("article");
    card.className = "video-card";

    const image = document.createElement("img");

    image.src = song.thumbnail ||
      `https://i.ytimg.com/vi/${encodeURIComponent(song.videoId)}/mqdefault.jpg`;

    image.alt = song.title || "Song";
    image.loading = "lazy";

    const info = document.createElement("div");
    info.className = "info";

    const heading = document.createElement("h3");
    heading.textContent = song.title || "Unknown Song";

    const channel = document.createElement("p");
    channel.textContent = song.channel || "";

    const buttons = document.createElement("div");
    buttons.className = "card-buttons";

    buttons.appendChild(
      makeButton("▶", "Play", () => {
        playSong(song, queue || [song], index);
      })
    );

    buttons.appendChild(
      makeButton("⏭", "Add to queue", () => {
        addToQueue(song);
      })
    );

    if (type === "search") {
      buttons.appendChild(
        makeButton("📂", "Add to playlist", () => {
          addToPlaylist(song);
        })
      );

      const saved = loadData(STORAGE.favorites).some(item =>
        item.videoId === song.videoId
      );

      buttons.appendChild(
        makeButton(
          saved ? "♥" : "♡",
          "Favorite",
          () => toggleFavorite(song)
        )
      );
    }

    if (type === "playlist" || type === "favorites") {
      const storageKey = type === "playlist"
        ? STORAGE.playlist
        : STORAGE.favorites;

      buttons.appendChild(
        makeButton("🗑", "Remove", () => {
          removeSong(storageKey, song.videoId);
        })
      );
    }

    buttons.appendChild(
      makeButton("🔗", "Share", () => {
        shareSong(song);
      })
    );

    info.append(heading, channel, buttons);
    card.append(image, info);

    return card;
  }

  function renderSearchResults(songs) {
    results.replaceChildren();

    if (!songs.length) {
      results.textContent = "Koi result nahi mila.";
      return;
    }

    songs.forEach((song, index) => {
      results.appendChild(
        createCard(song, "search", songs, index)
      );
    });
  }

  function renderLibrary(container, songs, type, message) {
    if (!container) return;

    container.replaceChildren();

    if (!songs.length) {
      const empty = document.createElement("p");

      empty.className = "empty-library";
      empty.textContent = message;

      container.appendChild(empty);
      return;
    }

    songs.forEach((song, index) => {
      container.appendChild(
        createCard(song, type, songs, index)
      );
    });
  }

  function renderTopTen() {
    const container = $("topTenResults");
    if (!container) return;

    const counts = loadData(STORAGE.plays)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    container.replaceChildren();

    if (!counts.length) {
      container.textContent = "Abhi koi gaana play nahi hua.";
      return;
    }

    counts.forEach((item, index) => {
      const card = createCard(
        item.song,
        "history",
        [item.song],
        0
      );

      const rank = document.createElement("p");

      rank.className = "eyebrow";
      rank.textContent =
        `#${index + 1} • ${item.count} plays`;

      card.prepend(rank);
      container.appendChild(card);
    });
  }

  function renderLibraries() {
    const playlist = loadData(STORAGE.playlist);
    const favorites = loadData(STORAGE.favorites);
    const history = loadData(STORAGE.history);

    renderLibrary(
      playlistResults,
      playlist,
      "playlist",
      "📂 Playlist khaali hai."
    );

    renderLibrary(
      favoriteResults,
      favorites,
      "favorites",
      "♡ Favorite khaali hai."
    );

    renderLibrary(
      historyResults,
      history,
      "history",
      "🕘 History khaali hai."
    );

    renderTopTen();
  }

  // ==========================================
  // YOUTUBE SEARCH
  // ==========================================

  function getDurationSeconds(duration) {
    const match = duration.match(
      /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/
    );

    if (!match) return 0;

    return (
      Number(match[1] || 0) * 3600 +
      Number(match[2] || 0) * 60 +
      Number(match[3] || 0)
    );
  }

  async function searchSongs(query) {
    query = String(query || "").trim();

    if (!query) {
      setStatus("Pehle gaane ka naam likhein.");
      return;
    }

    if (!key || key === "PASTE_YOUR_NEW_API_KEY_HERE") {
      setStatus("config.js mein YouTube API key check karein.");
      return;
    }

    setStatus("🔍 Gaane search ho rahe hain...");
    results.replaceChildren();

    try {
      const url = new URL(
        "https://www.googleapis.com/youtube/v3/search"
      );

      url.search = new URLSearchParams({
        part: "snippet",
        type: "video",
        videoCategoryId: "10",
        maxResults: "24",
        safeSearch: "strict",
        q: query,
        key
      });

      const response = await fetch(url);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error?.message || "Search failed"
        );
      }

      const videoIds = (data.items || [])
        .map(item => item.id?.videoId)
        .filter(Boolean);

      if (!videoIds.length) {
        currentResults = [];
        renderSearchResults([]);
        setStatus("Koi result nahi mila.");
        return;
      }

      const detailsUrl = new URL(
        "https://www.googleapis.com/youtube/v3/videos"
      );

      detailsUrl.search = new URLSearchParams({
        part: "contentDetails",
        id: videoIds.join(","),
        key
      });

      const detailsResponse = await fetch(detailsUrl);
      const detailsData = await detailsResponse.json();

      if (!detailsResponse.ok) {
        throw new Error(
          detailsData.error?.message ||
          "Duration check failed"
        );
      }

      const durationMap = new Map(
        (detailsData.items || []).map(item => [
          item.id,
          getDurationSeconds(item.contentDetails.duration)
        ])
      );

      currentResults = (data.items || [])
        .filter(item =>
          item.id?.videoId &&
          (durationMap.get(item.id.videoId) || 0) >= 120
        )
        .map(item => ({
          videoId: item.id.videoId,
          title: item.snippet.title,
          channel: item.snippet.channelTitle,
          thumbnail:
            item.snippet.thumbnails.medium?.url ||
            item.snippet.thumbnails.default?.url ||
            ""
        }));

      applySearchFilter();

      setStatus(
        currentResults.length
          ? `${currentResults.length} gaane mile.`
          : "Koi result nahi mila."
      );

    } catch (error) {
      console.error(error);
      setStatus("Search error: " + error.message);
    }
  }

  // ==========================================
  // SEARCH FILTERS
  // ==========================================

  function applySearchFilter() {
    let songs = [...currentResults];

    if (searchFilter === "favorites") {
      const ids = new Set(
        loadData(STORAGE.favorites).map(song => song.videoId)
      );

      songs = songs.filter(song =>
        ids.has(song.videoId)
      );
    }

    if (searchFilter === "new") {
      songs.reverse();
    }

    renderSearchResults(songs);
  }

  // ==========================================
  // MOOD BASED MUSIC
  // ==========================================

  const MOODS = {
    happy: "happy upbeat Hindi songs",
    sad: "sad emotional Hindi songs",
    romantic: "romantic Hindi love songs",
    party: "Hindi party dance songs",
    workout: "energetic workout songs",
    devotional: "Hindi devotional bhajan songs",
    relax: "relaxing peaceful music",
    travel: "road trip Hindi songs",
    old: "old classic Hindi songs",
    motivation: "motivational Hindi songs"
  };

  function searchMood(mood) {
    const query = MOODS[mood];

    if (!query) return;

    input.value = query;
    searchSongs(query);
  }

  // ==========================================
  // SMART RECOMMENDATIONS
  // ==========================================

  function showRecommendations() {
    const combined = uniqueSongs([
      ...loadData(STORAGE.history),
      ...loadData(STORAGE.favorites),
      ...loadData(STORAGE.playlist)
    ]);

    if (!combined.length) {
      setStatus(
        "Recommendations ke liye pehle gaane play karein."
      );
      return;
    }

    const current = getCurrentSong();

    const recommended = combined
      .filter(song =>
        song.videoId !== current?.videoId
      )
      .slice(0, 20);

    const box = $("smartPlaylistResults");

    renderLibrary(
      box,
      recommended,
      "history",
      "Recommendations nahi mile."
    );

    setStatus(
      `✨ ${recommended.length} recommendations ready.`
    );
  }

  // ==========================================
  // DAILY / WEEKLY STATS
  // ==========================================

  function showStatistics() {
    const stats = getStatistics();
    const box = $("statisticsResults");

    if (!box) return;

    box.replaceChildren();

    const lines = [
      ["📅 Today", stats.today],
      ["📆 Last 7 Days", stats.week],
      ["🎵 Total Plays", stats.total],
      ["🎧 Unique Songs", stats.unique]
    ];

    lines.forEach(([label, value]) => {
      const item = document.createElement("p");

      item.textContent = `${label}: ${value}`;
      box.appendChild(item);
    });

    setStatus(
      "📊 Listening statistics update ho gayi."
    );
  }

  // ==========================================
  // BACKUP AND RESTORE
  // ==========================================

  function createBackup() {
    const backup = {
      app: "PRAFUL MUSIC WEB",
      version: 2,
      createdAt: new Date().toISOString(),
      data: {}
    };

    Object.values(STORAGE).forEach(storageKey => {
      try {
        backup.data[storageKey] =
          JSON.parse(localStorage.getItem(storageKey)) ?? [];
      } catch {
        backup.data[storageKey] = [];
      }
    });

    const blob = new Blob(
      [JSON.stringify(backup, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "praful-music-backup.json";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    setStatus("💾 Backup download ho gaya.");
  }

  function restoreBackup(file) {
    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
      try {
        const backup = JSON.parse(reader.result);

        if (
          !backup.data ||
          typeof backup.data !== "object"
        ) {
          throw new Error("Invalid backup");
        }

        const approved = confirm(
          "Backup restore karne se current music data replace ho sakta hai. Continue?"
        );

        if (!approved) return;

        Object.values(STORAGE).forEach(storageKey => {
          if (
            Object.prototype.hasOwnProperty.call(
              backup.data,
              storageKey
            )
          ) {
            localStorage.setItem(
              storageKey,
              JSON.stringify(backup.data[storageKey])
            );
          }
        });

        renderLibraries();
        refreshNamedPlaylistSelect();
        showStatistics();

        setStatus("✅ Backup restore ho gaya.");

      } catch (error) {
        setStatus("Backup file sahi nahi hai.");
        console.error(error);
      }
    };

    reader.readAsText(file);
  }

  // ==========================================
  // MULTIPLE PLAYLISTS
  // ==========================================

  function refreshNamedPlaylistSelect() {
    const select = $("namedPlaylistSelect");
    if (!select) return;

    const oldValue = select.value;
    const playlists = getNamedPlaylists();

    select.replaceChildren();

    const first = document.createElement("option");

    first.value = "";
    first.textContent = "📂 Select Playlist";

    select.appendChild(first);

    Object.keys(playlists).forEach(name => {
      const option = document.createElement("option");

      option.value = name;
      option.textContent = name;

      select.appendChild(option);
    });

    if (playlists[oldValue]) {
      select.value = oldValue;
    }

    renderSelectedPlaylist();
  }

  function renderSelectedPlaylist() {
    const select = $("namedPlaylistSelect");
    const box = $("namedPlaylistResults");

    if (!select || !box) return;

    const songs =
      getNamedPlaylists()[select.value] || [];

    renderLibrary(
      box,
      songs,
      "history",
      "Is playlist mein gaane nahi hain."
    );
  }

  function createNamedPlaylist() {
    const nameInput = $("newPlaylistName");
    const name = nameInput?.value.trim();

    if (!name) {
      setStatus("Playlist ka naam likhein.");
      return;
    }

    const playlists = getNamedPlaylists();

    if (playlists[name]) {
      setStatus("Yeh playlist pehle se hai.");
      return;
    }

    playlists[name] = [];

    saveNamedPlaylists(playlists);

    if (nameInput) {
      nameInput.value = "";
    }

    refreshNamedPlaylistSelect();

    const select = $("namedPlaylistSelect");

    if (select) {
      select.value = name;
    }

    renderSelectedPlaylist();

    setStatus("📂 Nayi playlist ban gayi.");
  }

  function addCurrentSongToNamedPlaylist() {
    const name = $("namedPlaylistSelect")?.value;
    const song = getCurrentSong();

    if (!name) {
      setStatus("Pehle playlist select karein.");
      return;
    }

    if (!song) {
      setStatus("Pehle koi gaana play karein.");
      return;
    }

    const playlists = getNamedPlaylists();

    if (!playlists[name]) return;

    if (
      playlists[name].some(item =>
        item.videoId === song.videoId
      )
    ) {
      setStatus("Gaana pehle se playlist mein hai.");
      return;
    }

    playlists[name].unshift(song);

    saveNamedPlaylists(playlists);
    renderSelectedPlaylist();

    setStatus("➕ Playlist mein add ho gaya.");
  }

  function renameNamedPlaylist() {
    const select = $("namedPlaylistSelect");
    const oldName = select?.value;

    if (!oldName) {
      setStatus("Playlist select karein.");
      return;
    }

    const newName = prompt(
      "Naya playlist naam:",
      oldName
    );

    if (!newName?.trim()) return;

    const playlists = getNamedPlaylists();
    const cleanName = newName.trim();

    if (playlists[cleanName]) {
      setStatus("Yeh naam pehle se use ho raha hai.");
      return;
    }

    playlists[cleanName] = playlists[oldName];

    delete playlists[oldName];

    saveNamedPlaylists(playlists);
    refreshNamedPlaylistSelect();

    select.value = cleanName;

    setStatus("✏ Playlist rename ho gayi.");
  }

  function deleteNamedPlaylist() {
    const select = $("namedPlaylistSelect");
    const name = select?.value;

    if (!name) {
      setStatus("Playlist select karein.");
      return;
    }

    if (!confirm(`"${name}" delete karni hai?`)) {
      return;
    }

    const playlists = getNamedPlaylists();

    delete playlists[name];

    saveNamedPlaylists(playlists);
    refreshNamedPlaylistSelect();

    setStatus("🗑 Playlist delete ho gayi.");
  }

  function downloadNamedPlaylist() {
    const name = $("namedPlaylistSelect")?.value;

    if (!name) {
      setStatus("Playlist select karein.");
      return;
    }

    const songs =
      getNamedPlaylists()[name] || [];

    if (!songs.length) {
      setStatus("Playlist khaali hai.");
      return;
    }

    downloadJSON(
      songs.map(song => ({
        title: song.title,
        channel: song.channel,
        videoId: song.videoId,
        youtubeLink:
          `https://www.youtube.com/watch?v=${song.videoId}`
      })),
      name.replace(/[^a-z0-9_-]/gi, "_") + ".json"
    );

    setStatus("⬇ Playlist download ho gayi.");
  }

  function downloadJSON(data, filename) {
    const blob = new Blob(
      [JSON.stringify(data, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ==========================================
  // SHARE SONG
  // ==========================================

  async function shareSong(song) {
    if (!song?.videoId) return;

    const url =
      "https://www.youtube.com/watch?v=" +
      encodeURIComponent(song.videoId);

    try {
      if (navigator.share) {
        await navigator.share({
          title: song.title,
          text: "Listen on PRAFUL MUSIC WEB",
          url
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setStatus("🔗 Link copy ho gaya.");
      } else {
        prompt("Song link copy karein:", url);
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        setStatus("Share nahi ho saka.");
      }
    }
  }

  // ==========================================
  // LYRICS
  // ==========================================

  function findLyrics() {
    const song = getCurrentSong() ||
      currentResults[0];

    if (!song) {
      setStatus("Pehle gaana play ya search karein.");
      return;
    }

    const query = encodeURIComponent(
      `${song.title} ${song.channel || ""} lyrics`
    );

    window.open(
      `https://www.google.com/search?q=${query}`,
      "_blank",
      "noopener"
    );

    setStatus("🎤 Lyrics search khol diya.");
  }

  // ==========================================
  // VOICE SEARCH
  // ==========================================

  function startVoiceSearch() {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setStatus(
        "Voice Search browser mein supported nahi hai."
      );
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = "hi-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setStatus("🎙 Bolna shuru karein...");
    };

    recognition.onresult = event => {
      const text = event.results[0][0].transcript;

      input.value = text;
      searchSongs(text);
    };

    recognition.onerror = () => {
      setStatus("Microphone permission check karein.");
    };

    try {
      recognition.start();
    } catch {
      setStatus("Voice Search dobara try karein.");
    }
  }

  // ==========================================
  // RADIO MODE
  // ==========================================

  async function loadRadioSongs() {
    if (radioLoading) return;

    if (!key) {
      setStatus("config.js API key check karein.");
      return;
    }

    radioLoading = true;

    setStatus(
      "📻 Radio naye gaane search kar raha hai..."
    );

    try {
      const query =
        input.value.trim() || "Hindi hit songs";

      const url = new URL(
        "https://www.googleapis.com/youtube/v3/search"
      );

      url.search = new URLSearchParams({
        part: "snippet",
        type: "video",
        videoCategoryId: "10",
        maxResults: "20",
        q: query + " songs",
        key
      });

      const response = await fetch(url);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error?.message || "Radio search failed"
        );
      }

      const songs = (data.items || [])
        .filter(item => item.id?.videoId)
        .map(item => ({
          videoId: item.id.videoId,
          title: item.snippet.title,
          channel: item.snippet.channelTitle,
          thumbnail:
            item.snippet.thumbnails.medium?.url ||
            item.snippet.thumbnails.default?.url ||
            ""
        }));

      if (!songs.length) {
        radioMode = false;
        updateMusicButtons();

        setStatus("Radio ke liye gaane nahi mile.");
        return;
      }

      playbackQueue = songs;
      currentIndex = 0;

      playSong(songs[0], songs, 0);

      setStatus("📻 Radio Mode ON.");

    } catch (error) {
      radioMode = false;
      updateMusicButtons();

      setStatus("Radio error: " + error.message);

    } finally {
      radioLoading = false;
    }
  }

  // ==========================================
  // MUSIC BUTTON STATES
  // ==========================================

  function updateMusicButtons() {
    const states = [
      ["shuffleBtn", shuffleMode, "🔀", "Shuffle"],
      ["repeatBtn", repeatMode, "🔁", "Repeat"],
      ["radioBtn", radioMode, "📻", "Radio"]
    ];

    states.forEach(([id, active, symbol, name]) => {
      const button = $(id);
      if (!button) return;

      button.textContent = active
        ? `${symbol} ON`
        : `${symbol} OFF`;

      button.title =
        `${name}: ${active ? "ON" : "OFF"}`;
    });
  }

  // ==========================================
  // SLEEP TIMER
  // ==========================================

  function setSleepTimer() {
    if (sleepTimerId) {
      clearTimeout(sleepTimerId);
      sleepTimerId = null;
    }

    const minutes = Number(
      $("sleepTimerSelect")?.value || 0
    );

    const timerStatus = $("sleepTimerStatus");

    if (!minutes) {
      if (timerStatus) {
        timerStatus.textContent = "⏱ OFF";
      }

      setStatus("Sleep Timer OFF.");
      return;
    }

    if (timerStatus) {
      timerStatus.textContent = `⏱ ${minutes} min`;
    }

    sleepTimerId = setTimeout(() => {
      if (ytPlayer?.stopVideo) {
        ytPlayer.stopVideo();
      } else {
        player.src = "";
      }

      player.hidden = true;
      player.style.display = "none";

      if (placeholder) {
        placeholder.hidden = false;
        placeholder.style.display = "";
      }

      if (timerStatus) {
        timerStatus.textContent = "⏱ STOPPED";
      }

      setStatus(
        "Sleep Timer ne music band kar diya."
      );

      sleepTimerId = null;

    }, minutes * 60 * 1000);

    setStatus(
      `⏱ Music ${minutes} minute baad band hoga.`
    );
  }

  // ==========================================
  // MUSIC CONTROL PANEL
  // ==========================================

  function addFeatureControls() {
    const playerSection =
      document.querySelector(".player-section");

    if (!playerSection || $("extraMusicFeatures")) {
      return;
    }

    const panel = document.createElement("section");

    panel.id = "extraMusicFeatures";
    panel.className = "library-section";

    panel.innerHTML = `
      <div class="section-heading">
        <div>
          <p class="eyebrow">PRAFUL MUSIC PLAYER</p>
          <h2>🎵 MUSIC CONTROL</h2>
        </div>
      </div>

      <div class="card-buttons feature-buttons">
        <button type="button" id="radioBtn" title="Radio">📻</button>
        <button type="button" id="previousBtn" title="Previous">⏮</button>
        <button type="button" id="nextBtn" title="Next">⏭</button>
      </div>

      <h3>🔀 QUEUE</h3>
      <div id="queueResults" class="results"></div>

      <h3>✨ SMART RECOMMENDATIONS</h3>
      <button type="button" id="smartPlaylistBtn" title="Recommendations">✨</button>
      <div id="smartPlaylistResults" class="results"></div>

      <h3>⏱ SLEEP TIMER</h3>
      <select id="sleepTimerSelect">
        <option value="0">OFF</option>
        <option value="5">5 MIN</option>
        <option value="10">10 MIN</option>
        <option value="15">15 MIN</option>
        <option value="30">30 MIN</option>
        <option value="60">60 MIN</option>
      </select>

      <button type="button" id="setSleepTimerBtn" title="Set Timer">⏱</button>
      <p id="sleepTimerStatus">⏱ OFF</p>

      <h3>🎛 MUSIC TOOLS</h3>
      <div class="card-buttons feature-buttons">
        <button type="button" id="trendingBtn" title="Trending">🔥</button>
        <button type="button" id="lyricsBtn" title="Lyrics">🎤</button>
        <button type="button" id="shuffleBtn" title="Shuffle">🔀</button>
        <button type="button" id="repeatBtn" title="Repeat">🔁</button>
      </div>
    `;

    playerSection.insertAdjacentElement(
      "afterend",
      panel
    );

    $("trendingBtn").addEventListener("click", () => {
      input.value = "trending Hindi songs";
      searchSongs(input.value);
    });

    $("smartPlaylistBtn").addEventListener(
      "click",
      showRecommendations
    );

    $("lyricsBtn").addEventListener(
      "click",
      findLyrics
    );

    $("shuffleBtn").addEventListener("click", () => {
      shuffleMode = !shuffleMode;

      updateMusicButtons();

      setStatus(
        shuffleMode ? "Shuffle ON." : "Shuffle OFF."
      );
    });

    $("repeatBtn").addEventListener("click", () => {
      repeatMode = !repeatMode;

      updateMusicButtons();

      setStatus(
        repeatMode ? "Repeat ON." : "Repeat OFF."
      );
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

    $("nextBtn").addEventListener(
      "click",
      playNextSong
    );

    $("previousBtn").addEventListener(
      "click",
      playPreviousSong
    );

    $("setSleepTimerBtn").addEventListener(
      "click",
      setSleepTimer
    );
  }

  // ==========================================
  // PRAFUL MUSIC TOOLS - END OF WEBSITE
  // ==========================================

  function addNewFeatures() {
    if ($("prafulNewFeatures")) return;

    const panel = document.createElement("section");

    panel.id = "prafulNewFeatures";
    panel.className = "library-section";

    panel.innerHTML = `
      <div class="section-heading">
        <div>
          <p class="eyebrow">PRAFUL MUSIC TOOLS</p>
          <h2>🚀 NEW FEATURES</h2>
        </div>
      </div>

      <h3>😊 MOOD MUSIC</h3>

      <div class="card-buttons feature-buttons">
        <button type="button" data-mood="happy" title="Happy">😊</button>
        <button type="button" data-mood="sad" title="Sad">😢</button>
        <button type="button" data-mood="romantic" title="Romantic">❤️</button>
        <button type="button" data-mood="party" title="Party">🥳</button>
        <button type="button" data-mood="workout" title="Workout">💪</button>
        <button type="button" data-mood="devotional" title="Devotional">🙏</button>
        <button type="button" data-mood="relax" title="Relax">🌿</button>
        <button type="button" data-mood="travel" title="Travel">🚗</button>
        <button type="button" data-mood="old" title="Old Songs">📻</button>
        <button type="button" data-mood="motivation" title="Motivation">⚡</button>
      </div>

      <h3>📂 MULTIPLE PLAYLISTS</h3>

      <input
        id="newPlaylistName"
        type="text"
        maxlength="40"
        placeholder="Playlist name"
      >

      <div class="card-buttons feature-buttons">
        <button type="button" id="createPlaylistBtn" title="Create">➕</button>
        <button type="button" id="renamePlaylistBtn" title="Rename">✏</button>
        <button type="button" id="deletePlaylistBtn" title="Delete">🗑</button>
      </div>

      <select id="namedPlaylistSelect">
        <option value="">📂 Select Playlist</option>
      </select>

      <div class="card-buttons feature-buttons">
        <button type="button" id="addCurrentSongBtn" title="Add Current Song">➕</button>
        <button type="button" id="downloadPlaylistBtn" title="Download">⬇</button>
      </div>

      <div id="namedPlaylistResults" class="results"></div>

      <h3>📊 LISTENING STATISTICS</h3>

      <button type="button" id="statsBtn" title="Statistics">📊</button>

      <div id="statisticsResults" class="results"></div>

      <h3>💾 BACKUP AND RESTORE</h3>

      <div class="card-buttons feature-buttons">
        <button type="button" id="backupBtn" title="Backup">💾</button>
        <button type="button" id="restoreBtn" title="Restore">📥</button>
        <input
          type="file"
          id="restoreFile"
          accept=".json,application/json"
          hidden
        >
      </div>

      <h3>🔗 SHARE / VOICE / APP</h3>

      <div class="card-buttons feature-buttons">
        <button type="button" id="shareSongBtn" title="Share">🔗</button>
        <button type="button" id="voiceSearchBtn" title="Voice Search">🎙</button>
        <button type="button" id="installAppBtn" title="Install App">📱</button>
      </div>

      <p class="feature-note">
        Backup mein aapki playlist, favorites, history aur settings save hoti hain.
      </p>
    `;

    // TOOLS PANEL ALWAYS AT THE END
    document.body.appendChild(panel);

    panel.querySelectorAll("[data-mood]").forEach(button => {
      button.addEventListener("click", () => {
        searchMood(button.dataset.mood);
      });
    });

    $("createPlaylistBtn").addEventListener(
      "click",
      createNamedPlaylist
    );

    $("renamePlaylistBtn").addEventListener(
      "click",
      renameNamedPlaylist
    );

    $("deletePlaylistBtn").addEventListener(
      "click",
      deleteNamedPlaylist
    );

    $("namedPlaylistSelect").addEventListener(
      "change",
      renderSelectedPlaylist
    );

    $("addCurrentSongBtn").addEventListener(
      "click",
      addCurrentSongToNamedPlaylist
    );

    $("downloadPlaylistBtn").addEventListener(
      "click",
      downloadNamedPlaylist
    );

    $("statsBtn").addEventListener(
      "click",
      showStatistics
    );

    $("backupBtn").addEventListener(
      "click",
      createBackup
    );

    $("restoreBtn").addEventListener("click", () => {
      $("restoreFile").click();
    });

    $("restoreFile").addEventListener("change", event => {
      restoreBackup(event.target.files?.[0]);
      event.target.value = "";
    });

    $("shareSongBtn").addEventListener("click", () => {
      const song = getCurrentSong();

      if (!song) {
        setStatus("Pehle gaana play karein.");
        return;
      }

      shareSong(song);
    });

    $("voiceSearchBtn").addEventListener(
      "click",
      startVoiceSearch
    );

    $("installAppBtn").addEventListener(
      "click",
      async () => {
        if (!deferredInstallPrompt) {
          setStatus(
            "Chrome menu se Install App chunein."
          );
          return;
        }

        deferredInstallPrompt.prompt();

        try {
          await deferredInstallPrompt.userChoice;
        } catch (error) {
          console.error(error);
        }

        deferredInstallPrompt = null;
      }
    );

    refreshNamedPlaylistSelect();
  }

  // ==========================================
  // TOP 10
  // ==========================================

  function addTopTenSection() {
    if ($("topTenSection")) return;

    const section = document.createElement("section");

    section.id = "topTenSection";
    section.className = "library-section";

    section.innerHTML = `
      <div class="section-heading">
        <div>
          <p class="eyebrow">YOUR MUSIC CHART</p>
          <h2>🏆 TOP 10 MOST PLAYED</h2>
        </div>
      </div>

      <div id="topTenResults" class="results"></div>
    `;

    const features = $("extraMusicFeatures");

    if (features) {
      features.insertAdjacentElement(
        "afterend",
        section
      );
    }
  }

  // ==========================================
  // PWA INSTALL
  // ==========================================

  window.addEventListener(
    "beforeinstallprompt",
    event => {
      event.preventDefault();
      deferredInstallPrompt = event;
    }
  );

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;

    setStatus(
      "📱 PRAFUL MUSIC WEB install ho gaya."
    );
  });

  // ==========================================
  // SEARCH FORM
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
  // SEARCH FILTER UI
  // ==========================================

  function addSearchFilters() {
    if ($("prafulSearchFilters")) return;

    const wrapper = document.createElement("div");

    wrapper.id = "prafulSearchFilters";
    wrapper.className = "card-buttons feature-buttons";

    wrapper.innerHTML = `
      <button type="button" data-filter="all" title="All Results">☰</button>
      <button type="button" data-filter="new" title="Reverse Order">🆕</button>
      <button type="button" data-filter="favorites" title="Favorites Only">♥</button>
    `;

    results.parentElement?.insertBefore(
      wrapper,
      results
    );

    wrapper.querySelectorAll("[data-filter]").forEach(button => {
      button.addEventListener("click", () => {
        searchFilter = button.dataset.filter;
        applySearchFilter();
      });
    });
  }

  // ==========================================
  // EXISTING SEARCH CHIP ICONS
  // ==========================================

  function decorateSearchChips() {
    document.querySelectorAll("[data-query]").forEach(button => {
      const label = button.textContent.trim();

      button.title = label || "Search";
      button.setAttribute(
        "aria-label",
        label || "Search"
      );

      button.textContent = "🔍";
    });
  }

  // ==========================================
  // CLEANUP HISTORY
  // ==========================================

  function cleanupHistory() {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;

    const history = loadData(STORAGE.history).filter(song =>
      song.playedAt &&
      now - song.playedAt < day
    );

    saveData(STORAGE.history, history);
    renderLibraries();
  }

  // ==========================================
  // START WEBSITE
  // ==========================================

  player.hidden = true;

  addFeatureControls();
  addTopTenSection();
  addNewFeatures();
  addSearchFilters();
  decorateSearchChips();

  renderLibraries();
  renderQueue();
  updateMusicButtons();

  loadYouTubeAPI();
  cleanupHistory();

  setInterval(cleanupHistory, 60 * 1000);

  setStatus(
    "🔍 Gaana search karne ke liye upar likhein."
  );

})();
