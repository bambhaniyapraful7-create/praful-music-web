
/* =========================================================
   PRAFUL BAMBHANIYA KI MUSIC WEB
   COMPLETE FULL APP.JS
   SEARCH • PLAYER • QUEUE • RADIO • MOODS
   PLAYLISTS • FAVORITES • HISTORY • STATS
   BACKUP • TOP 10 • RECOMMENDATIONS • SLEEP TIMER
   SHARE • VOICE • PWA INSTALL
========================================================= */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  // ---------------------------------------------------------
  // HTML ELEMENTS
  // ---------------------------------------------------------

  const form = $("searchForm");
  const input = $("searchInput");
  const results = $("results");
  const statusBox = $("status");
  const playerFrame = $("player");
  const placeholder = $("playerPlaceholder");

  const playlistResults = $("playlistResults");
  const favoriteResults = $("favoriteResults");
  const historyResults = $("historyResults");

  const API_KEY = window.PRAFUL_CONFIG?.YOUTUBE_API_KEY;

  if (!form || !input || !results || !statusBox || !playerFrame) {
    console.error("PRAFUL MUSIC: Required HTML elements missing.");
    return;
  }

  // ---------------------------------------------------------
  // STORAGE
  // ---------------------------------------------------------

  const STORAGE = {
    playlist: "praful_music_playlist",
    favorites: "praful_music_favorites",
    history: "praful_music_history",
    plays: "praful_music_play_counts",
    namedPlaylists: "praful_music_named_playlists",
    playLog: "praful_music_play_log",
    settings: "praful_music_settings"
  };

  // ---------------------------------------------------------
  // APP STATE
  // ---------------------------------------------------------

  let currentResults = [];
  let playbackQueue = [];
  let currentIndex = 0;

  let shuffleMode = false;
  let repeatMode = false;
  let radioMode = false;
  let radioLoading = false;

  let ytPlayer = null;
  let pendingVideoId = null;

  let sleepTimerId = null;
  let searchFilter = "all";
  let voiceRecognition = null;
  let searchRequestNumber = 0;
  let deferredInstallPrompt = null;

  // ---------------------------------------------------------
  // BASIC HELPERS
  // ---------------------------------------------------------

  function setStatus(message) {
    if (statusBox) statusBox.textContent = message;
  }

  function loadData(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.error("Storage read error:", error);
      return [];
    }
  }

  function saveData(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error(error);
      setStatus("Storage full ho sakta hai. Backup download karein.");
    }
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

  function uniqueSongs(songs) {
    const seen = new Set();

    return songs.filter(song => {
      if (!song?.videoId || seen.has(song.videoId)) return false;
      seen.add(song.videoId);
      return true;
    });
  }

  function getCurrentSong() {
    return playbackQueue[currentIndex] || null;
  }

  function getThumbnail(song) {
    return song.thumbnail ||
      `https://i.ytimg.com/vi/${encodeURIComponent(song.videoId)}/mqdefault.jpg`;
  }

  function getNamedPlaylists() {
    try {
      const value = JSON.parse(
        localStorage.getItem(STORAGE.namedPlaylists)
      );

      return value && typeof value === "object" && !Array.isArray(value)
        ? value
        : {};
    } catch {
      return {};
    }
  }

  function saveNamedPlaylists(data) {
    try {
      localStorage.setItem(
        STORAGE.namedPlaylists,
        JSON.stringify(data)
      );
    } catch (error) {
      console.error(error);
      setStatus("Playlist save nahi ho saki.");
    }
  }

  // ---------------------------------------------------------
  // YOUTUBE PLAYER API
  // ---------------------------------------------------------

  function loadYouTubeAPI() {
    if (window.YT?.Player) {
      createYouTubePlayer();
      return;
    }

    if (!$("youtubeIframeAPI")) {
      const script = document.createElement("script");
      script.id = "youtubeIframeAPI";
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.appendChild(script);
    }

    const previousCallback = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = function () {
      if (typeof previousCallback === "function") {
        previousCallback();
      }

      createYouTubePlayer();
    };
  }

  function createYouTubePlayer() {
    if (ytPlayer || !window.YT?.Player) return;

    try {
      ytPlayer = new YT.Player("player", {
        playerVars: {
          autoplay: 1,
          playsinline: 1,
          rel: 0
        },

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

          onError: event => {
            console.error("YouTube Player Error:", event.data);
            setStatus("Video play nahi hua. Agla gaana try karein.");

            if (playbackQueue.length > 1 || radioMode) {
              playNextSong();
            }
          }
        }
      });
    } catch (error) {
      console.error("Player create error:", error);
      setStatus("YouTube Player load nahi ho saka.");
    }
  }

  // ---------------------------------------------------------
  // HISTORY AND STATISTICS
  // ---------------------------------------------------------

  function updatePlayCount(song) {
    const counts = loadData(STORAGE.plays);
    let item = counts.find(x => x.videoId === song.videoId);

    if (item) {
      item.count = (item.count || 0) + 1;
      item.song = song;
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
      .filter(x => x.videoId !== song.videoId);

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
    const day = 86400000;

    return {
      today: log.filter(x =>
        x.playedAt && now - x.playedAt < day
      ).length,

      week: log.filter(x =>
        x.playedAt && now - x.playedAt < 7 * day
      ).length,

      total: log.length,
      unique: new Set(log.map(x => x.videoId)).size
    };
  }

  // ---------------------------------------------------------
  // PLAY SONG
  // ---------------------------------------------------------

  function playSong(song, queue = null, index = 0) {
    if (!song?.videoId) return;

    if (queue?.length) {
      playbackQueue = [...queue];
      currentIndex = Math.max(
        0,
        Math.min(index, playbackQueue.length - 1)
      );
    } else {
      playbackQueue = [song];
      currentIndex = 0;
    }

    pendingVideoId = song.videoId;

    playerFrame.hidden = false;
    playerFrame.style.display = "block";

    if (placeholder) {
      placeholder.hidden = true;
      placeholder.style.display = "none";
    }

    loadYouTubeAPI();

    if (ytPlayer?.loadVideoById) {
      ytPlayer.loadVideoById(song.videoId);
    }

    recordPlay(song);
    renderLibraries();
    renderQueue();
    updateNowPlaying();

    setStatus("▶ " + song.title);

    const playerSection = document.querySelector(".player-section");

    if (playerSection) {
      playerSection.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }
  }

  function updateNowPlaying() {
    const song = getCurrentSong();
    const box = $("nowPlayingTitle");

    if (box) {
      box.textContent = song
        ? "♫ " + song.title
        : "♫ Nothing playing";
    }
  }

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
    if (!playbackQueue.length) {
      setStatus("Queue khaali hai.");
      return;
    }

    if (
      ytPlayer?.getCurrentTime &&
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
      ytPlayer?.seekTo(0, true);
      ytPlayer?.playVideo();
      return;
    }

    if (playbackQueue.length > 1 || radioMode) {
      playNextSong();
    } else {
      setStatus("Gaana khatam ho gaya.");
    }
  }

  // ---------------------------------------------------------
  // QUEUE
  // ---------------------------------------------------------

  function addToQueue(song) {
    if (!song?.videoId) return;

    if (playbackQueue.some(x => x.videoId === song.videoId)) {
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

    if (index < currentIndex) {
      currentIndex--;
    }

    renderQueue();
    updateNowPlaying();
    setStatus("Queue update ho gayi.");
  }

  function renderQueue() {
    const box = $("queueResults");
    if (!box) return;

    box.replaceChildren();

    if (!playbackQueue.length) {
      box.textContent = "♫ Queue khaali hai. Gaane add karein.";
      return;
    }

    playbackQueue.forEach((song, index) => {
      const row = document.createElement("div");
      row.className = "queue-item";

      const image = document.createElement("img");
      image.src = getThumbnail(song);
      image.alt = song.title || "Song thumbnail";
      image.loading = "lazy";

      image.onerror = () => {
        image.onerror = null;
        image.src =
          `https://i.ytimg.com/vi/${encodeURIComponent(song.videoId)}/default.jpg`;
      };

      const title = document.createElement("span");
      title.textContent =
        (index === currentIndex ? "▶ " : "") +
        (song.title || "Unknown Song");

      const play = makeButton("▶", "Play", () => {
        playSong(song, playbackQueue, index);
      });

      const remove = makeButton("✕", "Remove", () => {
        removeFromQueue(index);
      });

      row.append(image, title, play, remove);
      box.appendChild(row);
    });
  }

  // ---------------------------------------------------------
  // SONG CARDS
  // ---------------------------------------------------------

  function createCard(song, type = "search", queue = null, index = 0) {
    const card = document.createElement("article");
    card.className = "video-card";

    const image = document.createElement("img");
    image.src = getThumbnail(song);
    image.alt = song.title || "Song";
    image.loading = "lazy";

    image.onerror = () => {
      image.onerror = null;
      image.src =
        `https://i.ytimg.com/vi/${encodeURIComponent(song.videoId)}/default.jpg`;
    };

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
      makeButton("⏭", "Add to Queue", () => {
        addToQueue(song);
      })
    );

    if (type === "search") {
      buttons.appendChild(
        makeButton("📂", "Add to Playlist", () => {
          addToPlaylist(song);
        })
      );

      const isFavorite = loadData(STORAGE.favorites)
        .some(x => x.videoId === song.videoId);

      buttons.appendChild(
        makeButton(
          isFavorite ? "♥" : "♡",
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

  // ---------------------------------------------------------
  // PLAYLIST AND FAVORITES
  // ---------------------------------------------------------

  function addToPlaylist(song) {
    const list = loadData(STORAGE.playlist);

    if (list.some(x => x.videoId === song.videoId)) {
      setStatus("Gaana pehle se playlist mein hai.");
      return;
    }

    list.unshift(song);
    saveData(STORAGE.playlist, list);
    renderLibraries();

    setStatus("📂 Playlist mein add ho gaya.");
  }

  function toggleFavorite(song) {
    let list = loadData(STORAGE.favorites);

    if (list.some(x => x.videoId === song.videoId)) {
      list = list.filter(x => x.videoId !== song.videoId);
      setStatus("♡ Favorite se hata diya.");
    } else {
      list.unshift(song);
      setStatus("♥ Favorite mein save ho gaya.");
    }

    saveData(STORAGE.favorites, list);
    renderLibraries();
    applySearchFilter();
  }

  function removeSong(storageKey, videoId) {
    const list = loadData(storageKey)
      .filter(x => x.videoId !== videoId);

    saveData(storageKey, list);
    renderLibraries();
    applySearchFilter();
  }

  function renderLibraries() {
    renderLibrary(
      playlistResults,
      loadData(STORAGE.playlist),
      "playlist",
      "📂 Playlist khaali hai."
    );

    renderLibrary(
      favoriteResults,
      loadData(STORAGE.favorites),
      "favorites",
      "♡ Favorite khaali hai."
    );

    renderLibrary(
      historyResults,
      loadData(STORAGE.history),
      "history",
      "🕘 History khaali hai."
    );

    renderTopTen();
  }

  // ---------------------------------------------------------
  // YOUTUBE SEARCH
  // ---------------------------------------------------------

  function durationSeconds(duration) {
    if (typeof duration !== "string") return 0;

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
      setStatus("Gaane ka naam likhein.");
      return;
    }

    if (!API_KEY || API_KEY === "PASTE_YOUR_NEW_API_KEY_HERE") {
      setStatus("❌ config.js mein YouTube API key check karein.");
      return;
    }

    const requestNumber = ++searchRequestNumber;

    setStatus("🔍 Gaane search ho rahe hain...");
    results.replaceChildren();

    try {
      const searchURL = new URL(
        "https://www.googleapis.com/youtube/v3/search"
      );

      searchURL.search = new URLSearchParams({
        part: "snippet",
        type: "video",
        maxResults: "25",
        safeSearch: "strict",
        regionCode: "IN",
        relevanceLanguage: "hi",
        q: query,
        key: API_KEY
      }).toString();

      const response = await fetch(searchURL);
      const data = await response.json();

      if (!response.ok) {
        const reason = data.error?.errors?.[0]?.reason || "";
        const message = data.error?.message || "YouTube Search failed.";

        if (reason === "quotaExceeded") {
          throw new Error("YouTube API quota khatam ho gayi.");
        }

        if (reason === "keyInvalid") {
          throw new Error("YouTube API key invalid hai.");
        }

        if (reason === "accessNotConfigured") {
          throw new Error("YouTube Data API v3 enable nahi hai.");
        }

        throw new Error(message);
      }

      const items = data.items || [];
      const ids = items
        .map(item => item.id?.videoId)
        .filter(Boolean);

      if (!ids.length) {
        if (requestNumber !== searchRequestNumber) return;

        currentResults = [];
        renderSearchResults([]);
        setStatus("Koi result nahi mila.");
        return;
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
          details.error?.message || "Duration check failed."
        );
      }

      if (requestNumber !== searchRequestNumber) return;

      const durations = new Map(
        (details.items || []).map(video => [
          video.id,
          durationSeconds(video.contentDetails?.duration)
        ])
      );

      currentResults = items
        .filter(item => {
          const id = item.id?.videoId;
          return id && (durations.get(id) || 0) >= 120;
        })
        .map(item => ({
          videoId: item.id.videoId,
          title: item.snippet?.title || "Unknown Song",
          channel: item.snippet?.channelTitle || "",
          thumbnail:
            item.snippet?.thumbnails?.medium?.url ||
            item.snippet?.thumbnails?.default?.url ||
            ""
        }));

      applySearchFilter();

      setStatus(
        currentResults.length
          ? `✅ ${currentResults.length} gaane mile.`
          : "2 minute se bade gaane nahi mile."
      );

    } catch (error) {
      if (requestNumber !== searchRequestNumber) return;

      console.error("PRAFUL MUSIC SEARCH ERROR:", error);
      currentResults = [];
      results.replaceChildren();
      setStatus("❌ Search error: " + error.message);
    }
  }

  // ---------------------------------------------------------
  // SEARCH FILTERS
  // ---------------------------------------------------------

  function applySearchFilter() {
    let songs = [...currentResults];

    if (searchFilter === "favorites") {
      const ids = new Set(
        loadData(STORAGE.favorites).map(x => x.videoId)
      );

      songs = songs.filter(song => ids.has(song.videoId));
    }

    if (searchFilter === "new") {
      songs.reverse();
    }

    renderSearchResults(songs);
  }

  // ---------------------------------------------------------
  // MOOD MUSIC
  // ---------------------------------------------------------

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

  // ---------------------------------------------------------
  // MULTIPLE PLAYLISTS
  // ---------------------------------------------------------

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

    renderLibrary(
      box,
      getNamedPlaylists()[select.value] || [],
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

    if (nameInput) nameInput.value = "";

    refreshNamedPlaylistSelect();

    if ($("namedPlaylistSelect")) {
      $("namedPlaylistSelect").value = name;
    }

    renderSelectedPlaylist();
    setStatus("📂 Nayi playlist ban gayi.");
  }

  function addCurrentSongToNamedPlaylist() {
    const name = $("namedPlaylistSelect")?.value;
    const song = getCurrentSong();

    if (!name || !song) {
      setStatus("Playlist select karein aur gaana play karein.");
      return;
    }

    const playlists = getNamedPlaylists();

    if (!playlists[name]) return;

    if (playlists[name].some(x => x.videoId === song.videoId)) {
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

    const newName = prompt("Naya playlist naam:", oldName);

    if (!newName?.trim()) return;

    const cleanName = newName.trim();
    const playlists = getNamedPlaylists();

    if (playlists[cleanName]) {
      setStatus("Yeh naam pehle se use ho raha hai.");
      return;
    }

    playlists[cleanName] = playlists[oldName];
    delete playlists[oldName];

    saveNamedPlaylists(playlists);
    refreshNamedPlaylistSelect();

    select.value = cleanName;
    renderSelectedPlaylist();

    setStatus("✏ Playlist rename ho gayi.");
  }

  function deleteNamedPlaylist() {
    const select = $("namedPlaylistSelect");
    const name = select?.value;

    if (!name) {
      setStatus("Playlist select karein.");
      return;
    }

    if (!confirm(`"${name}" delete karni hai?`)) return;

    const playlists = getNamedPlaylists();
    delete playlists[name];

    saveNamedPlaylists(playlists);
    refreshNamedPlaylistSelect();

    setStatus("🗑 Playlist delete ho gayi.");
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

  function downloadNamedPlaylist() {
    const name = $("namedPlaylistSelect")?.value;

    if (!name) {
      setStatus("Playlist select karein.");
      return;
    }

    const songs = getNamedPlaylists()[name] || [];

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

  // ---------------------------------------------------------
  // SMART RECOMMENDATIONS
  // ---------------------------------------------------------

  function showRecommendations() {
    const songs = uniqueSongs([
      ...loadData(STORAGE.history),
      ...loadData(STORAGE.favorites),
      ...loadData(STORAGE.playlist)
    ]);

    const current = getCurrentSong();

    const recommended = songs
      .filter(song => song.videoId !== current?.videoId)
      .slice(0, 20);

    renderLibrary(
      $("smartPlaylistResults"),
      recommended,
      "history",
      "Pehle kuch gaane play karein."
    );

    setStatus(`✨ ${recommended.length} recommendations ready.`);
  }

  // ---------------------------------------------------------
  // LISTENING STATISTICS
  // ---------------------------------------------------------

  function showStatistics() {
    const stats = getStatistics();
    const box = $("statisticsResults");

    if (!box) {
      setStatus("Statistics section nahi mila.");
      return;
    }

    box.replaceChildren();

    [
      ["📅 Today", stats.today],
      ["📆 Last 7 Days", stats.week],
      ["🎵 Total Plays", stats.total],
      ["🎧 Unique Songs", stats.unique]
    ].forEach(([label, value]) => {
      const item = document.createElement("p");
      item.textContent = `${label}: ${value}`;
      box.appendChild(item);
    });

    setStatus("📊 Statistics update ho gayi.");
  }

  function renderTopTen() {
    const box = $("topTenResults");
    if (!box) return;

    box.replaceChildren();

    const counts = loadData(STORAGE.plays)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    if (!counts.length) {
      box.textContent = "Abhi koi gaana play nahi hua.";
      return;
    }

    counts.forEach((item, index) => {
      if (!item.song) return;

      const card = createCard(
        item.song,
        "history",
        [item.song],
        0
      );

      const rank = document.createElement("p");
      rank.className = "eyebrow";
      rank.textContent = `#${index + 1} • ${item.count} plays`;

      card.prepend(rank);
      box.appendChild(card);
    });
  }

  // ---------------------------------------------------------
  // BACKUP AND RESTORE
  // ---------------------------------------------------------

  function createBackup() {
    const backup = {
      app: "PRAFUL MUSIC WEB",
      version: 4,
      createdAt: new Date().toISOString(),
      data: {}
    };

    Object.values(STORAGE).forEach(key => {
      try {
        backup.data[key] =
          JSON.parse(localStorage.getItem(key)) ?? [];
      } catch {
        backup.data[key] = [];
      }
    });

    downloadJSON(backup, "praful-music-backup.json");
    setStatus("💾 Backup download ho gaya.");
  }

  function restoreBackup(file) {
    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
      try {
        const backup = JSON.parse(reader.result);

        if (!backup.data || typeof backup.data !== "object") {
          throw new Error("Invalid backup");
        }

        if (!confirm("Current music data replace ho sakta hai. Continue?")) {
          return;
        }

        Object.values(STORAGE).forEach(key => {
          if (
            Object.prototype.hasOwnProperty.call(backup.data, key)
          ) {
            localStorage.setItem(
              key,
              JSON.stringify(backup.data[key])
            );
          }
        });

        renderLibraries();
        refreshNamedPlaylistSelect();
        showStatistics();

        setStatus("✅ Backup restore ho gaya.");

      } catch (error) {
        console.error(error);
        setStatus("Backup file sahi nahi hai.");
      }
    };

    reader.readAsText(file);
  }

  // ---------------------------------------------------------
  // RADIO
  // ---------------------------------------------------------

  async function loadRadioSongs() {
    if (radioLoading || !API_KEY) return;

    radioLoading = true;
    setStatus("📻 Radio naye gaane search kar raha hai...");

    try {
      const query = input.value.trim() || "Hindi hit songs";

      const url = new URL(
        "https://www.googleapis.com/youtube/v3/search"
      );

      url.search = new URLSearchParams({
        part: "snippet",
        type: "video",
        maxResults: "20",
        safeSearch: "strict",
        regionCode: "IN",
        q: query + " songs",
        key: API_KEY
      }).toString();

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
          title: item.snippet?.title || "Unknown Song",
          channel: item.snippet?.channelTitle || "",
          thumbnail:
            item.snippet?.thumbnails?.medium?.url ||
            item.snippet?.thumbnails?.default?.url ||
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
      console.error(error);
      radioMode = false;
      updateMusicButtons();
      setStatus("Radio error: " + error.message);

    } finally {
      radioLoading = false;
    }
  }

  // ---------------------------------------------------------
  // MUSIC BUTTONS
  // ---------------------------------------------------------

  function updateMusicButtons() {
    const states = [
      ["shuffleBtn", shuffleMode, "🔀"],
      ["repeatBtn", repeatMode, "🔁"],
      ["radioBtn", radioMode, "📻"]
    ];

    states.forEach(([id, active, symbol]) => {
      const button = $(id);
      if (!button) return;

      button.textContent = active
        ? symbol + " ON"
        : symbol + " OFF";

      button.classList.toggle("active", active);
    });
  }

  // ---------------------------------------------------------
  // LYRICS
  // ---------------------------------------------------------

  function findLyrics() {
    const song = getCurrentSong() || currentResults[0];

    if (!song) {
      setStatus("Pehle gaana search karein.");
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
  }

  // ---------------------------------------------------------
  // SLEEP TIMER
  // ---------------------------------------------------------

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
      if (timerStatus) timerStatus.textContent = "⏱ OFF";
      setStatus("Sleep Timer OFF.");
      return;
    }

    if (timerStatus) {
      timerStatus.textContent = `⏱ ${minutes} min`;
    }

    sleepTimerId = setTimeout(() => {
      if (ytPlayer?.stopVideo) {
        ytPlayer.stopVideo();
      }

      playerFrame.hidden = true;
      playerFrame.style.display = "none";

      if (placeholder) {
        placeholder.hidden = false;
        placeholder.style.display = "";
      }

      if (timerStatus) {
        timerStatus.textContent = "⏱ STOPPED";
      }

      setStatus("Sleep Timer ne music band kar diya.");
      sleepTimerId = null;
    }, minutes * 60000);

    setStatus(`⏱ ${minutes} minute baad music band hoga.`);
  }

  // ---------------------------------------------------------
  // VOICE SEARCH
  // ---------------------------------------------------------

  function startVoiceSearch() {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setStatus("Is browser mein Voice Search support nahi hai.");
      return;
    }

    if (voiceRecognition) {
      voiceRecognition.stop();
      voiceRecognition = null;
    }

    voiceRecognition = new SpeechRecognition();
    voiceRecognition.lang = "hi-IN";
    voiceRecognition.interimResults = false;

    voiceRecognition.onstart = () => {
      setStatus("🎙 Bolna shuru karein...");
    };

    voiceRecognition.onresult = event => {
      const spokenText = event.results[0][0].transcript;
      input.value = spokenText;
      searchSongs(spokenText);
    };

    voiceRecognition.onerror = () => {
      setStatus("Voice Search error. Microphone permission check karein.");
    };

    voiceRecognition.onend = () => {
      voiceRecognition = null;
    };

    try {
      voiceRecognition.start();
    } catch (error) {
      console.error(error);
      setStatus("Voice Search start nahi ho saka.");
    }
  }

  // ---------------------------------------------------------
  // SHARE SONG
  // ---------------------------------------------------------

  async function shareSong() {
    const song = getCurrentSong();

    if (!song) {
      setStatus("Pehle gaana play karein.");
      return;
    }

    const url =
      `https://www.youtube.com/watch?v=${song.videoId}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: song.title,
          text: "Listen to this song",
          url
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setStatus("🔗 Song link copy ho gaya.");
      } else {
        setStatus("Share is browser mein available nahi hai.");
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        setStatus("Share nahi ho saka.");
      }
    }
  }

  // ---------------------------------------------------------
  // PWA INSTALL
  // ---------------------------------------------------------

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstallPrompt = event;

    const button = $("installAppBtn");
    if (button) button.hidden = false;
  });

  async function installApp() {
    if (!deferredInstallPrompt) {
      setStatus("Chrome menu ⋮ se Install app try karein.");
      return;
    }

    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
  }

  // ---------------------------------------------------------
  // ADD MUSIC CONTROL AND FEATURES
  // ---------------------------------------------------------

  function addFeatureControls() {
    if ($("extraMusicFeatures")) return;

    const panel = document.createElement("section");
    panel.id = "extraMusicFeatures";
    panel.className = "library-section";

    panel.innerHTML = `
      <div class="section-heading">
        <div>
          <p class="eyebrow">PRAFUL MUSIC PLAYER</p>
          <h2>🎛 MUSIC CONTROL</h2>
        </div>
      </div>

      <p id="nowPlayingTitle">♫ Nothing playing</p>

      <div class="card-buttons feature-buttons">
        <button id="radioBtn" title="Radio">📻 OFF</button>
        <button id="previousBtn" title="Previous">⏮</button>
        <button id="nextBtn" title="Next">⏭</button>
        <button id="shuffleBtn" title="Shuffle">🔀 OFF</button>
        <button id="repeatBtn" title="Repeat">🔁 OFF</button>
      </div>

      <div class="feature-block">
        <h3>😊 MOOD MUSIC</h3>
        <div class="card-buttons feature-buttons">
          <button data-mood="happy" title="Happy">😊</button>
          <button data-mood="sad" title="Sad">😢</button>
          <button data-mood="romantic" title="Romantic">❤️</button>
          <button data-mood="party" title="Party">🥳</button>
          <button data-mood="workout" title="Workout">💪</button>
          <button data-mood="devotional" title="Devotional">🙏</button>
          <button data-mood="relax" title="Relax">🌿</button>
          <button data-mood="travel" title="Travel">🚗</button>
          <button data-mood="old" title="Old Classics">📻</button>
          <button data-mood="motivation" title="Motivation">⚡</button>
        </div>
      </div>

      <div class="feature-block">
        <h3>✨ SMART RECOMMENDATIONS</h3>
        <button id="smartPlaylistBtn" title="Recommendations">✨</button>
        <div id="smartPlaylistResults" class="results"></div>
      </div>

      <div class="feature-block">
        <h3>⏱ SLEEP TIMER</h3>
        <select id="sleepTimerSelect">
          <option value="0">OFF</option>
          <option value="5">5 MIN</option>
          <option value="10">10 MIN</option>
          <option value="15">15 MIN</option>
          <option value="30">30 MIN</option>
          <option value="60">60 MIN</option>
        </select>
        <button id="setSleepTimerBtn" title="Set Timer">⏱</button>
        <p id="sleepTimerStatus">⏱ OFF</p>
      </div>

      <div class="feature-block">
        <h3>🎵 MUSIC TOOLS</h3>
        <div class="card-buttons feature-buttons">
          <button id="trendingBtn" title="Trending">🔥</button>
          <button id="lyricsBtn" title="Lyrics">🎤</button>
        </div>
      </div>

      <div class="feature-block">
        <h3>📂 MULTIPLE PLAYLISTS</h3>
        <input id="newPlaylistName" type="text" placeholder="Playlist name">

        <div class="card-buttons feature-buttons">
          <button id="createPlaylistBtn" title="Create">➕</button>
          <button id="renamePlaylistBtn" title="Rename">✏️</button>
          <button id="deletePlaylistBtn" title="Delete">🗑️</button>
        </div>

        <select id="namedPlaylistSelect">
          <option value="">📂 Select Playlist</option>
        </select>

        <div class="card-buttons feature-buttons">
          <button id="addCurrentSongBtn" title="Add Current Song">➕</button>
          <button id="downloadPlaylistBtn" title="Download Playlist">⬇️</button>
        </div>

        <div id="namedPlaylistResults" class="results"></div>
      </div>

      <div class="feature-block">
        <h3>📊 LISTENING STATISTICS</h3>
        <button id="statsBtn" title="Statistics">📊</button>
        <div id="statisticsResults"></div>
      </div>

      <div class="feature-block">
        <h3>💾 BACKUP AND RESTORE</h3>
        <div class="card-buttons feature-buttons">
          <button id="backupBtn" title="Backup">💾</button>
          <button id="restoreBtn" title="Restore">📥</button>
          <input id="restoreFile" type="file"
            accept=".json,application/json" hidden>
        </div>
      </div>
    `;

    const playerSection = document.querySelector(".player-section");

    if (playerSection) {
      playerSection.insertAdjacentElement("afterend", panel);
    }

    // Queue after Discover Music.
    const queue = document.createElement("section");
    queue.id = "queueSection";
    queue.className = "library-section";

    queue.innerHTML = `
      <div class="section-heading">
        <div>
          <p class="eyebrow">UP NEXT</p>
          <h2>📂 QUEUE</h2>
        </div>
      </div>
      <div id="queueResults" class="results"></div>
    `;

    const discover = $("discoverMusicSection");

    if (discover) {
      discover.insertAdjacentElement("afterend", queue);
    } else {
      panel.insertAdjacentElement("afterend", queue);
    }

    addQueueStyles();
    addTopTenSection();
    addShareVoiceAppSection();
    addSearchFilters();
  }

  // ---------------------------------------------------------
  // QUEUE STYLES
  // ---------------------------------------------------------

  function addQueueStyles() {
    if ($("prafulQueueStyles")) return;

    const style = document.createElement("style");
    style.id = "prafulQueueStyles";

    style.textContent = `
      #queueResults .queue-item {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px;
        margin: 10px 0;
        border-radius: 14px;
        background: rgba(255,255,255,.08);
        min-width: 0;
      }

      #queueResults .queue-item img {
        width: 84px;
        height: 58px;
        object-fit: cover;
        border-radius: 9px;
        flex-shrink: 0;
      }

      #queueResults .queue-item span {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
      }

      #queueResults .queue-item button {
        flex-shrink: 0;
      }

      .feature-block {
        margin-top: 22px;
      }

      .feature-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 9px;
      }

      .feature-buttons button {
        min-width: 42px;
      }

      @media (max-width: 480px) {
        #queueResults .queue-item {
          gap: 7px;
          padding: 8px;
        }

        #queueResults .queue-item img {
          width: 68px;
          height: 50px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // ---------------------------------------------------------
  // TOP 10 SECTION
  // ---------------------------------------------------------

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

    const queue = $("queueSection");
    const features = $("extraMusicFeatures");

    if (queue) {
      queue.insertAdjacentElement("afterend", section);
    } else if (features) {
      features.insertAdjacentElement("afterend", section);
    }
  }

  // ---------------------------------------------------------
  // SHARE / VOICE / APP AT END
  // ---------------------------------------------------------

  function addShareVoiceAppSection() {
    if ($("shareVoiceAppSection")) return;

    const section = document.createElement("section");
    section.id = "shareVoiceAppSection";
    section.className = "library-section";

    section.innerHTML = `
      <div class="section-heading">
        <div>
          <p class="eyebrow">PRAFUL MUSIC</p>
          <h2>🔗 SHARE / VOICE / APP</h2>
        </div>
      </div>

      <div class="card-buttons feature-buttons">
        <button id="shareSongBtn" title="Share Song">🔗</button>
        <button id="voiceSearchBtn" title="Voice Search">🎙</button>
        <button id="installAppBtn" title="Install App" hidden>📱</button>
      </div>
    `;

    const footer = document.querySelector("footer");

    if (footer) {
      footer.insertAdjacentElement("beforebegin", section);
    } else {
      document.querySelector("main")?.appendChild(section);
    }

    $("shareSongBtn")?.addEventListener("click", shareSong);
    $("voiceSearchBtn")?.addEventListener("click", startVoiceSearch);
    $("installAppBtn")?.addEventListener("click", installApp);
  }

  // ---------------------------------------------------------
  // SEARCH FILTERS
  // ---------------------------------------------------------

  function addSearchFilters() {
    if ($("prafulSearchFilters")) return;

    const wrapper = document.createElement("div");
    wrapper.id = "prafulSearchFilters";
    wrapper.className = "card-buttons feature-buttons";

    wrapper.innerHTML = `
      <button type="button" data-filter="all" title="All">☰</button>
      <button type="button" data-filter="new" title="Reverse Order">🆕</button>
      <button type="button" data-filter="favorites" title="Favorites Only">♥</button>
    `;

    results.parentElement?.insertBefore(wrapper, results);

    wrapper.querySelectorAll("[data-filter]").forEach(button => {
      button.addEventListener("click", () => {
        searchFilter = button.dataset.filter;
        applySearchFilter();
      });
    });
  }

  // ---------------------------------------------------------
  // HISTORY CLEANUP - 24 HOURS
  // ---------------------------------------------------------

  function cleanupHistory() {
    const now = Date.now();
    const day = 86400000;

    const history = loadData(STORAGE.history).filter(song =>
      song.playedAt && now - song.playedAt < day
    );

    saveData(STORAGE.history, history);

    renderLibrary(
      historyResults,
      history,
      "history",
      "🕘 History khaali hai."
    );
  }

  // ---------------------------------------------------------
  // EVENT LISTENERS
  // ---------------------------------------------------------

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

  // ---------------------------------------------------------
  // INITIALIZE
  // ---------------------------------------------------------

  function initialize() {
    playerFrame.hidden = true;
    playerFrame.style.display = "none";

    addFeatureControls();

    $("trendingBtn")?.addEventListener("click", () => {
      input.value = "trending Hindi songs";
      searchSongs(input.value);
    });

    $("smartPlaylistBtn")?.addEventListener(
      "click",
      showRecommendations
    );

    $("lyricsBtn")?.addEventListener("click", findLyrics);

    $("shuffleBtn")?.addEventListener("click", () => {
      shuffleMode = !shuffleMode;
      updateMusicButtons();
      setStatus(shuffleMode ? "Shuffle ON." : "Shuffle OFF.");
    });

    $("repeatBtn")?.addEventListener("click", () => {
      repeatMode = !repeatMode;
      updateMusicButtons();
      setStatus(repeatMode ? "Repeat ON." : "Repeat OFF.");
    });

    $("radioBtn")?.addEventListener("click", () => {
      radioMode = !radioMode;
      updateMusicButtons();

      if (radioMode) {
        loadRadioSongs();
      } else {
        setStatus("Radio OFF.");
      }
    });

    $("nextBtn")?.addEventListener("click", playNextSong);
    $("previousBtn")?.addEventListener("click", playPreviousSong);

    $("setSleepTimerBtn")?.addEventListener(
      "click",
      setSleepTimer
    );

    $("createPlaylistBtn")?.addEventListener(
      "click",
      createNamedPlaylist
    );

    $("renamePlaylistBtn")?.addEventListener(
      "click",
      renameNamedPlaylist
    );

    $("deletePlaylistBtn")?.addEventListener(
      "click",
      deleteNamedPlaylist
    );

    $("namedPlaylistSelect")?.addEventListener(
      "change",
      renderSelectedPlaylist
    );

    $("addCurrentSongBtn")?.addEventListener(
      "click",
      addCurrentSongToNamedPlaylist
    );

    $("downloadPlaylistBtn")?.addEventListener(
      "click",
      downloadNamedPlaylist
    );

    $("statsBtn")?.addEventListener(
      "click",
      showStatistics
    );

    $("backupBtn")?.addEventListener(
      "click",
      createBackup
    );

    $("restoreBtn")?.addEventListener("click", () => {
      $("restoreFile")?.click();
    });

    $("restoreFile")?.addEventListener("change", event => {
      restoreBackup(event.target.files?.[0]);
      event.target.value = "";
    });

    document.querySelectorAll("[data-mood]").forEach(button => {
      button.addEventListener("click", () => {
        searchMood(button.dataset.mood);
      });
    });

    refreshNamedPlaylistSelect();

    renderLibraries();
    renderQueue();
    updateMusicButtons();
    updateNowPlaying();

    loadYouTubeAPI();
    cleanupHistory();

    setInterval(cleanupHistory, 60000);

    setStatus("🔍 Gaana search karne ke liye upar likhein.");
  }

  initialize();

})();
